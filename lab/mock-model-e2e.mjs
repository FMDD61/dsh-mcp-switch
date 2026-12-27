#!/usr/bin/env node
/**
 * mock-model E2E: real SDK profile + real agent loop + scripted mock LlmAdapter.
 *
 * Uses the linked host tree (repo node_modules; must match DSH_HOST_TREE if set) to start
 * `dsh --profile sdk-preset` with a local mock provider and this plugin. No network, no
 * model credentials, no telemetry. The adapter emits three real tool calls in order and the
 * test verifies request header, tool calls/results, final assistant text and turn completion.
 *
 *   node lab/mock-model-e2e.mjs
 *   # with a staged row: DSH_HOST_TREE=<tree> npm run test:mock-model
 */
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scrubbedParentEnv } from '@deepseek-ai/dsh-subprocess'
import { resolveHostTree } from '../scripts/host-tree.mjs'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const MCP_TOOLS = ['mcp_servers', 'mcp_detail', 'mcp_call']
const INITIALIZE_TIMEOUT_MS = 30000
const QUERY_TIMEOUT_MS = 30000
const WAIT_TIMEOUT_MS = 60000
const EVENT_SETTLE_MS = 5000

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log((ok ? '  ok   ' : '  FAIL ') + label + (ok ? '' : ' -> got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected)))
}
const truthy = (label, value) => check(label, Boolean(value), true)

function eventText(event) {
  return (event?.data?.message?.content ?? [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
}

function hostFacts() {
  const linkedTree = realpathSync(join(repoRoot, 'node_modules'))
  const hostTree = realpathSync(resolveHostTree())
  if (hostTree !== linkedTree) {
    throw new Error('host tree mismatch: DSH_HOST_TREE resolves to ' + hostTree + ' but repo node_modules resolves to ' + linkedTree)
  }
  const dshDir = dirname(hostTree)
  const dshPkgPath = join(dshDir, 'package.json')
  const dshPkg = existsSync(dshPkgPath) ? JSON.parse(readFileSync(dshPkgPath, 'utf8')) : null
  if (!dshPkg || dshPkg.name !== '@deepseek-ai/dsh' || !existsSync(join(dshDir, 'lib', 'bin.js'))) {
    throw new Error('repo node_modules does not resolve to a dsh package containing @deepseek-ai/dsh/lib/bin.js')
  }
  const pluginPkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'))
  const pluginIndexSha = createHash('sha256').update(readFileSync(join(repoRoot, 'lib', 'index.js'))).digest('hex')
  return { hostTree, dshDir, dshPkg, pluginPkg, pluginIndexSha, dshBin: join(dshDir, 'lib', 'bin.js') }
}

function writeProfile(home, hostTree) {
  const profile = join(home, 'profiles', 'sdk-preset')
  const work = join(home, 'work')
  mkdirSync(profile, { recursive: true })
  mkdirSync(work, { recursive: true })
  mkdirSync(join(home, 'storages'), { recursive: true })
  writeFileSync(join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-sdk-preset', private: true, dependencies: {},
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-sdk-app', '@deepseek-ai/dsh-sdk-preset'] } },
    type: 'module',
  }, null, 2))
  writeFileSync(join(profile, 'cordis.yml'), '[]\n')
  symlinkSync(hostTree, join(home, 'profiles', 'node_modules'), 'dir')
  const patchPath = join(home, 'mock-model.patch.yml')
  const q = (value) => JSON.stringify(value)
  writeFileSync(patchPath, [
    '- insert:',
    '    - id: mock-llm-provider',
    '      name: ' + q(join(repoRoot, 'lab', 'mock-llm-provider.mjs')),
    '    - id: dsh-mcp-switch',
    '      name: ' + q(join(repoRoot, 'lib', 'index.js')),
    '      config:',
    '        defaults: [fake]',
    '        servers:',
    '          - name: fake',
    '            transport: stdio',
    '            command: ' + q(process.execPath),
    '            args:',
    '              - ' + q(join(repoRoot, 'lab', 'fake-mcp-server.mjs')),
    '',
  ].join('\n'))
  return { profile, work, patchPath }
}

function startSdk(dshBin, cwd, env) {
  const child = spawn(process.execPath, [dshBin, '--profile', 'sdk-preset', '--patch', env.MOCK_MODEL_PATCH], {
    cwd,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  })
  let stderr = ''
  child.stderr.on('data', (chunk) => { stderr += String(chunk) })
  const pending = new Map()
  const events = []
  let nextId = 1
  let exited = null
  const exitPromise = new Promise((resolve) => child.on('exit', (code, signal) => {
    exited = { code, signal }
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer)
      entry.resolve({ error: { code: -32000, message: 'SDK process exited before response (' + String(code) + ')' } })
    }
    pending.clear()
    resolve()
  }))
  const rl = createInterface({ input: child.stdout })
  rl.on('line', (line) => {
    if (!line.trim()) return
    let message
    try { message = JSON.parse(line) } catch { console.log('  [stdout] ' + line.slice(0, 300)); return }
    if (message.id !== undefined && message.method === undefined && pending.has(message.id)) {
      const entry = pending.get(message.id)
      pending.delete(message.id)
      clearTimeout(entry.timer)
      entry.resolve(message)
      return
    }
    if (message.method === 'session.event') { events.push(message.params?.event); return }
    if (message.method && message.id !== undefined) {
      // No server-to-client requests are expected; answer harmlessly if one appears.
      try { child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: {} }) + '\n') } catch { /* process exiting */ }
    }
  })
  function killGroup(signal) {
    if (!child.pid) return
    try { process.kill(-child.pid, signal) } catch { try { child.kill(signal) } catch { /* gone */ } }
  }
  function req(method, params, timeoutMs) {
    if (exited) return Promise.resolve({ error: { code: -32000, message: 'SDK process already exited' } })
    const id = nextId++
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        resolve({ error: { code: -32001, message: 'TIMEOUT waiting for ' + method + ' (stderr tail: ' + stderr.slice(-300) + ')' } })
      }, timeoutMs)
      pending.set(id, { resolve, timer })
      try { child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n') } catch (error) {
        clearTimeout(timer)
        pending.delete(id)
        resolve({ error: { code: -32002, message: 'write failed: ' + String(error) } })
      }
    })
  }
  async function close() {
    if (!exited) {
      try { await req('shutdown', {}, 5000) } catch { /* already gone */ }
      try { child.stdin.end() } catch { /* already gone */ }
      await Promise.race([exitPromise, sleep(3000)])
    }
    if (!exited) {
      killGroup('SIGTERM')
      await Promise.race([exitPromise, sleep(2000)])
    }
    if (!exited) {
      killGroup('SIGKILL')
      await Promise.race([exitPromise, sleep(1000)])
    }
    try { rl.close() } catch { /* already closed */ }
    return stderr
  }
  return { child, req, close, events, getStderr: () => stderr }
}

async function main() {
  const facts = hostFacts()
  console.log('MOCK-MODEL-E2E (mock-model e2e; no real model, no network, no credentials)')
  console.log('host_tree=' + facts.hostTree)
  console.log('host_version=' + facts.dshPkg.version + ' node=' + process.version)
  console.log('plugin_version=' + facts.pluginPkg.version + ' lib/index.js_sha256=' + facts.pluginIndexSha)
  console.log('provider=mock model=mock-1')

  const home = mkdtempSync(join(tmpdir(), 'dsh-mock-model-e2e-'))
  const tracePath = join(home, 'mock-model-trace.jsonl')
  const profile = writeProfile(home, facts.hostTree)
  const env = {
    ...scrubbedParentEnv(),
    DSH_HOME: home,
    DSH_TELEMETRY_DISABLED: '1',
    DSH_TELEMETRY_MODE: 'DISABLED',
    MOCK_MODEL_TRACE: tracePath,
    MOCK_MODEL_PATCH: profile.patchPath,
  }

  let sdk = null
  let sessionId = ''
  try {
    sdk = startSdk(facts.dshBin, profile.work, env)
    const init = await sdk.req('initialize', { cwd: profile.work, provider: 'mock', model: 'mock-1' }, INITIALIZE_TIMEOUT_MS)
    if (init.error) throw new Error('initialize: ' + JSON.stringify(init.error))
    sessionId = 'session-' + randomUUID()
    const query = await sdk.req('session/query', {
      sessionId,
      contentBlocks: [{ type: 'text', text: 'Use the MCP tools to inspect and call the fake server, then answer.' }],
    }, QUERY_TIMEOUT_MS)
    if (query.error) throw new Error('session/query: ' + JSON.stringify(query.error))
    const wait = await sdk.req('session/wait', { sessionId }, WAIT_TIMEOUT_MS)
    if (wait.error) throw new Error('session/wait: ' + JSON.stringify(wait.error))

    const deadline = Date.now() + EVENT_SETTLE_MS
    while (!sdk.events.some((event) => event?.type === 'turn/end') && Date.now() < deadline) await sleep(50)

    const events = sdk.events
    const header = events.find((event) => event?.type === 'request/header')?.data?.header
    const tools = (header?.tools ?? []).map((tool) => tool.name)
    check('request provider=model', [header?.config?.provider, header?.config?.model], ['mock', 'mock-1'])
    for (const name of MCP_TOOLS) truthy('request header exposes ' + name, tools.includes(name))
    const toolNames = tools.filter((name) => MCP_TOOLS.includes(name)).sort()
    check('request header exposes exactly three MCP tools', toolNames, [...MCP_TOOLS].sort())

    const calls = events.filter((event) => event?.type === 'tool/call')
    check('tool/call order', calls.map((event) => event.data?.name), MCP_TOOLS)
    const results = events.filter((event) => event?.type === 'tool/result')
    check('tool/result count', results.length, MCP_TOOLS.length)
    for (const result of results) check('tool result succeeded: ' + result.data?.message?.toolCallId, result.data?.message?.isError, false)

    let serversResult = null
    let detailResult = null
    let callResult = null
    for (const result of results) {
      const name = calls.find((call) => call.data?.callId === result.data?.message?.toolCallId)?.data?.name
      if (name === 'mcp_servers') serversResult = JSON.parse(eventText(result))
      if (name === 'mcp_detail') detailResult = JSON.parse(eventText(result))
      if (name === 'mcp_call') callResult = eventText(result)
    }
    check('mcp_servers sees fake ready with 3 tools', [serversResult?.servers?.[0]?.name, serversResult?.servers?.[0]?.phase, serversResult?.servers?.[0]?.toolCount], ['fake', 'ready', 3])
    check('mcp_servers defaults source', serversResult?.defaultsSource, 'config')
    check('mcp_detail returns echo schema', [detailResult?.found, detailResult?.server, detailResult?.tool, Boolean(detailResult?.inputSchema?.properties?.text)], [true, 'fake', 'echo', true])
    check('mcp_call result', callResult, 'echo: mock-model-e2e')

    const assistant = events.filter((event) => event?.type === 'assistant/message')
    const finalText = eventText(assistant.at(-1))
    check('final assistant text', finalText, 'MOCK-MODEL-E2E OK')
    const turnEnd = events.filter((event) => event?.type === 'turn/end').at(-1)
    check('turn completed', turnEnd?.data?.reason?.kind, 'completed')

    const trace = existsSync(tracePath)
      ? readFileSync(tracePath, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
      : []
    const agentCalls = trace.filter((entry) => MCP_TOOLS.every((name) => (entry.mcpTools ?? []).includes(name)))
    truthy('mock adapter saw all MCP tools', agentCalls.length >= 4)

    console.log('session_id=' + sessionId)
    console.log('tool_calls=' + JSON.stringify(calls.map((event) => event.data?.name)))
    console.log('final_text=' + JSON.stringify(finalText))
    console.log(failures === 0 ? 'MOCK-MODEL-E2E ALL PASS' : 'MOCK-MODEL-E2E ' + failures + ' FAILURE(S)')
  } catch (error) {
    failures += 1
    console.error('MOCK-MODEL-E2E ERROR: ' + (error instanceof Error ? error.message : String(error)))
    if (sdk?.getStderr()) console.error('stderr_tail=' + sdk.getStderr().slice(-2000))
    console.log('MOCK-MODEL-E2E ' + failures + ' FAILURE(S)')
  } finally {
    try { if (sdk) await sdk.close() } catch { /* best effort */ }
    try { rmSync(home, { recursive: true, force: true }) } catch { /* best effort */ }
  }
  process.exitCode = failures === 0 ? 0 : 1
}

await main()
