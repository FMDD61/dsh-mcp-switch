#!/usr/bin/env node
/**
 * Tool-name rename guard.
 *
 *   node lab/rename-smoke.mjs
 *
 * Two independent checks:
 *  1. Text: the current-facing files contain none of the old names. CHANGELOG.md and
 *     docs/measurements.md are historical records and are intentionally not scanned;
 *     this suite is not scanned either (it owns the old-name list).
 *  2. Semantics: a fake context mounts the plugin and the registered tool names are exactly
 *     the three new names.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const HOME = mkdtempSync(join(tmpdir(), 'mcp-switch-rename-'))
process.env.DSH_HOME = HOME

const OLD = ['mcp_servers', 'mcp_detail', 'mcp_call']
const NEW = ['mcp_switch_call', 'mcp_switch_detail', 'mcp_switch_servers']

const FILES = [
  'lib/index.js',
  'lib/connection.js',
  'lib/registry.js',
  'lib/measure.js',
  'lib/client.js',
  'lib/channel.js',
  'lib/projection.js',
  'lib/store.js',
  'lab/call-smoke.mjs',
  'lab/catalog-smoke.mjs',
  'lab/channel-smoke.mjs',
  'lab/client-static-smoke.mjs',
  'lab/connection-smoke.mjs',
  'lab/credential-template-smoke.mjs',
  'lab/default-smoke.mjs',
  'lab/defaults-config-smoke.mjs',
  'lab/hosts-smoke.mjs',
  'lab/inherit-smoke.mjs',
  'lab/invariant-smoke.mjs',
  'lab/lock-smoke.mjs',
  'lab/manager-overlap-smoke.mjs',
  'lab/measure-tools.mjs',
  'lab/preset-scope-smoke.mjs',
  'lab/readiness-wait-smoke.mjs',
  'lab/retry-smoke.mjs',
  'lab/review-fixes-smoke.mjs',
  'lab/state-smoke.mjs',
  'lab/calibrate-bytes.mjs',
  'lab/fake-mcp-server.mjs',
  'lab/lock-child.mjs',
  'lab/preset-patch.yml',
  'lab/store-smoke.mjs',
  'README.md',
  'README_zh.md',
  'AGENTS.md',
  'docs/design.md',
  'docs/testing.md',
]

let failures = 0
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log((ok ? '  ok   ' : '  FAIL ') + label + (ok ? '' : ' -> got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected)))
}

let oldTotal = 0
for (const file of FILES) {
  const url = new URL('../' + file, import.meta.url)
  if (file === 'docs/testing.md' && !existsSync(url)) {
    console.log('  skip  docs/testing.md（gitignored；本 checkout 不存在，存在时检查）')
    continue
  }
  const text = readFileSync(url, 'utf8')
  const hits = OLD.filter((name) => text.includes(name))
  oldTotal += hits.length
  check('no old tool name in ' + file + (hits.length > 0 ? ' (' + hits.join(', ') + ')' : ''), hits, [])
}

const { apply } = await import('../lib/index.js')
const registered = new Map()
const ctx = {
  logger: { info: () => {}, warn: () => {}, error: () => {} },
  effect: (fn) => { const d = fn(); return typeof d === 'function' ? d : undefined },
  on: () => () => {},
  inject: () => () => {},
  emit: () => {},
  get: () => undefined,
  tools: { register: (def) => { registered.set(def.name, def); return () => registered.delete(def.name) } },
}
apply(ctx, { servers: [] })
const names = [...registered.keys()].sort()
check('registered tool names are exactly the new trio', names, NEW)
check('no old name registered', names.filter((name) => OLD.includes(name)), [])
check('old-name text total is zero across current-facing files', oldTotal, 0)

rmSync(HOME, { recursive: true, force: true })
console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILED')
process.exit(failures === 0 ? 0 : 1)
