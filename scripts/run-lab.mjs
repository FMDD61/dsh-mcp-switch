#!/usr/bin/env node
/**
 * Run the lab smoke suites.
 *
 *   node scripts/run-lab.mjs              # hermetic suites only (no network, 18)
 *   node scripts/run-lab.mjs --mock-live  # also run the live suites against the local mock (20)
 *   node scripts/run-lab.mjs --live       # also run the live suites against real context7 (20)
 *
 * The hermetic suites each drive the in-repo fake MCP server (lab/fake-mcp-server.mjs) or pure
 * units, so they run anywhere. The two networked suites reach a real server through `npx` by
 * default and are therefore opt-in: they are slow, and they fail for reasons that have nothing to
 * do with this plugin (a cold npx cache, a registry outage). --mock-live runs the same suites
 * against lab/fake-context7-server.mjs instead, with no network, and is what the host matrix uses.
 *
 * Exit code is 0 only when every selected suite reported ALL PASS and exited 0.
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Hermetic suites: fake MCP server or pure units, no network. */
const OFFLINE = [
  'call-smoke',
  'catalog-smoke',
  'channel-smoke',
  'client-static-smoke',
  'credential-template-smoke',
  'default-smoke',
  'defaults-config-smoke',
  'hosts-smoke',
  'inherit-smoke',
  'invariant-smoke',
  'lock-smoke',
  'manager-overlap-smoke',
  'preset-scope-smoke',
  'readiness-wait-smoke',
  'retry-smoke',
  'review-fixes-smoke',
  'store-smoke',
  'tool-name-smoke',
]

/** Live suites: real context7 through npx by default; local mock with --mock-live. */
const NETWORKED = ['connection-smoke', 'state-smoke']

const live = process.argv.includes('--live')
const mockLive = process.argv.includes('--mock-live')
if (live && mockLive) {
  console.error('choose either --live or --mock-live, not both')
  process.exit(2)
}
const suites = live || mockLive ? [...OFFLINE, ...NETWORKED] : [...OFFLINE]
const childEnv = { ...process.env }
if (mockLive) childEnv.DSH_MCP_TEST_TARGET = 'mock'
else if (live) childEnv.DSH_MCP_TEST_TARGET = 'real'

console.log('dsh-mcp-switch — ' + suites.length + ' lab suite(s)' + (live ? ' (--live)' : mockLive ? ' (--mock-live, target=mock)' : ''))

const failed = []
for (const name of suites) {
  const file = join(root, 'lab', name + '.mjs')
  const run = spawnSync(process.execPath, [file], { cwd: root, encoding: 'utf8', env: childEnv })
  const out = (run.stdout ?? '') + (run.stderr ?? '')
  const passed = run.status === 0 && out.includes('ALL PASS')
  if (!passed) failed.push(name)
  console.log('  ' + (passed ? 'ok   ' : 'FAIL ') + name)
  if (passed && NETWORKED.includes(name)) {
    const targetLine = out.split('\n').find((line) => /target(?: ->|=)/.test(line))
    if (targetLine) console.log('    ' + targetLine.trim())
  }
  if (!passed) {
    const tail = out.trim().split('\n').slice(-6).join('\n    ')
    console.log('    ' + tail)
  }
}

console.log('')
if (failed.length > 0) {
  console.log(failed.length + ' suite(s) failed: ' + failed.join(', '))
  process.exit(1)
}
console.log('all ' + suites.length + ' suite(s) passed')
