#!/usr/bin/env node
/**
 * Credential-template fail-loud guard.
 *
 *   node lab/credential-template-smoke.mjs
 *
 * config.servers is not an expansion surface. Any transport field (command, args[i], env
 * values, cwd, url, header values) that contains the official credential-template prefix
 * must reject that one entry at mount time; the rest of the plugin keeps working. The note
 * and the env/header keys are not credential surfaces and stay literal. Dollar-brace
 * variables that are not the credential prefix stay literal.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOME = mkdtempSync(join(tmpdir(), 'mcp-switch-credential-'))
process.env.DSH_HOME = HOME

const { normalizeServer } = await import('../lib/connection.js')
const { apply } = await import('../lib/index.js')

const SERVER = fileURLToPath(new URL('./fake-mcp-server.mjs', import.meta.url))
const prefix = '$' + '{credential:'
const template = (ref) => prefix + ref + '}'
const variable = (name) => '$' + '{' + name + '}'

let failures = 0
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log((ok ? '  ok   ' : '  FAIL ') + label + (ok ? '' : ' -> got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected)))
}
const truthy = (label, value) => check(label, Boolean(value), true)

const stdio = (extra) => ({ name: 's', transport: 'stdio', command: process.execPath, ...extra })
const expectReject = (label, entry, field, needle = template('X')) => {
  let error
  try { normalizeServer(entry) } catch (caught) { error = caught }
  if (!(error instanceof Error)) {
    failures += 1
    console.log('  FAIL ' + label + ' -> expected a rejection, got a normalized server')
    return
  }
  check(label + ' message mentions credential template', error.message.includes('credential template'), true)
  check(label + ' message names ' + field, error.message.includes(field), true)
  check(label + ' message does not echo the reference', error.message.includes(needle), false)
}

console.log('1. every transport field is scanned')
expectReject('command', stdio({ command: template('X') }), 'command')
expectReject('args element', stdio({ args: ['node', template('X')] }), 'args[1]')
expectReject('env value', stdio({ env: { API_TOKEN: template('X') } }), 'env.API_TOKEN')
expectReject('cwd', stdio({ cwd: template('X') }), 'cwd')
expectReject('url', { name: 's', transport: 'streamable-http', url: 'https://example.com/' + template('X') }, 'url')
expectReject('header value', { name: 's', transport: 'streamable-http', url: 'https://example.com', headers: { Authorization: 'Bearer ' + template('X') } }, 'headers.Authorization')

console.log(String.fromCharCode(10) + '2. cross-transport fields are scanned too')
expectReject('stdio entry with headers template', stdio({ headers: { 'X-Token': template('X') } }), 'headers.X-Token')
expectReject('http entry with command template', { name: 's', transport: 'streamable-http', url: 'https://example.com', command: template('X') }, 'command')
expectReject('http entry with env template', { name: 's', transport: 'streamable-http', url: 'https://example.com', env: { API_TOKEN: template('X') } }, 'env.API_TOKEN')

console.log(String.fromCharCode(10) + '3. url template reports the credential error, not a URL parse error')
{
  let error
  try { normalizeServer({ name: 's', transport: 'streamable-http', url: template('X') }) } catch (caught) { error = caught }
  truthy('credential message first', error instanceof Error && error.message.includes('credential template'))
  truthy('not a URL parse error', error instanceof Error && !error.message.includes('valid absolute URL'))
}

console.log(String.fromCharCode(10) + '4. malformed and containing templates are rejected')
for (const [label, value] of [
  ['empty ref', template('')],
  ['bad-name', template('bad-name')],
  ['two tokens', template('A') + ' ' + template('B')],
  ['unclosed', '$' + '{credential:A'],
  ['containing', '$' + '{x' + template('A') + '}'],
  ['mid-string', 'Bearer ' + template('TOKEN')],
]) {
  expectReject(label, stdio({ env: { TOKEN: value } }), 'env.TOKEN', value)
}

console.log(String.fromCharCode(10) + '5. non-credential braces and plain strings stay literal')
for (const value of [variable('VAR'), '$' + '{Credential:X}', '$' + '{ credential:X}', 'plain']) {
  let error
  try { normalizeServer(stdio({ args: [value] })) } catch (caught) { error = caught }
  check('allowed: ' + value, error, undefined)
}
{
  let error
  try { normalizeServer(stdio({ env: { COUNT: 1 }, headers: { 'X-Count': 2 } })) } catch (caught) { error = caught }
  check('non-string env/header values unchanged', error, undefined)
}

console.log(String.fromCharCode(10) + '6. apply keeps the bad row red and the good row working')
{
  const registered = new Map()
  const errors = []
  const ctx = {
    logger: { info: () => {}, warn: () => {}, error: (message) => errors.push(String(message)) },
    effect: (fn) => { const d = fn(); return typeof d === 'function' ? d : undefined },
    on: () => () => {},
    inject: () => () => {},
    emit: () => {},
    get: () => undefined,
    tools: { register: (def) => { registered.set(def.name, def); return () => registered.delete(def.name) } },
  }
  apply(ctx, {
    servers: [
      { name: 'bad', transport: 'stdio', command: process.execPath, args: [SERVER], env: { API_TOKEN: template('TOKEN') } },
      { name: 'good', transport: 'stdio', command: process.execPath, args: [SERVER] },
    ],
  })
  const serversTool = registered.get('mcp_switch_servers')
  truthy('three tools registered', serversTool !== undefined && registered.size === 3)
  const exec = { agent: { session: { header: { id: 'credential-S1' } } }, signal: new AbortController().signal }
  const listed = async () => (await serversTool.execute({ includeTools: true }, exec)).servers
  let rows = []
  for (let i = 0; i < 60; i += 1) {
    rows = await listed()
    const good = rows.find((row) => row.name === 'good')
    if (good?.phase === 'ready') break
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  const bad = rows.find((row) => row.name === 'bad')
  const good = rows.find((row) => row.name === 'good')
  check('bad phase', bad?.phase, 'failed')
  check('bad source', bad?.errorSource, 'config')
  truthy('bad message mentions credential template', bad?.error?.includes('credential template'))
  truthy('bad message names env.API_TOKEN', bad?.error?.includes('env.API_TOKEN'))
  check('good phase', good?.phase, 'ready')
  truthy('logger.error called', errors.some((message) => message.includes('credential template')))
}

rmSync(HOME, { recursive: true, force: true })
console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILED')
process.exit(failures === 0 ? 0 : 1)
