#!/usr/bin/env node
/**
 * Tool-name contract guard.
 *
 *   node lab/tool-name-smoke.mjs
 *
 * Two independent checks:
 *  1. Text: the current-facing files contain none of the abandoned `mcp_switch_*` names.
 *     CHANGELOG.md and docs/measurements.md are historical records and are intentionally not
 *     scanned; this suite is not scanned either (it owns the abandoned-name list).
 *  2. Semantics: a fake context mounts the plugin and the registered tool names are exactly
 *     `mcp_servers` / `mcp_detail` / `mcp_call`.
 *
 * Why the trio is guarded in this direction: 0.9.0 briefly carried `mcp_switch_servers` /
 * `mcp_switch_detail` / `mcp_switch_call`. The stated reason (another plugin already registering
 * `mcp_servers`) did not survive verification — that name belongs to a durable domain in dsh-mcp,
 * not to a tool — and the longer names cost 63 B on every request, so the rename was withdrawn
 * before it ever shipped. This guard keeps a half-migration from landing again.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const HOME = mkdtempSync(join(tmpdir(), 'mcp-switch-tool-name-'))
process.env.DSH_HOME = HOME

const ABANDONED = ['mcp_switch_servers', 'mcp_switch_detail', 'mcp_switch_call']
const REGISTERED = ['mcp_call', 'mcp_detail', 'mcp_servers']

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

let abandonedTotal = 0
for (const file of FILES) {
  const url = new URL('../' + file, import.meta.url)
  if (file === 'docs/testing.md' && !existsSync(url)) {
    console.log('  skip  docs/testing.md（gitignored；本 checkout 不存在，存在时检查）')
    continue
  }
  const text = readFileSync(url, 'utf8')
  const hits = ABANDONED.filter((name) => text.includes(name))
  abandonedTotal += hits.length
  check('no abandoned tool name in ' + file + (hits.length > 0 ? ' (' + hits.join(', ') + ')' : ''), hits, [])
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
check('registered tool names are exactly the 0.8.2 trio', names, REGISTERED)
check('no abandoned name registered', names.filter((name) => ABANDONED.includes(name)), [])
check('abandoned-name text total is zero across current-facing files', abandonedTotal, 0)

rmSync(HOME, { recursive: true, force: true })
console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILED')
process.exit(failures === 0 ? 0 : 1)
