#!/usr/bin/env node
/**
 * mcpManager name-overlap warning.
 *
 *   node lab/manager-overlap-smoke.mjs
 *
 * The plugin has its own connections; mcpManager is a separate fleet. When both list the
 * same server name, warn once at mount. No config change, no new output field, no block.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOME = mkdtempSync(join(tmpdir(), 'mcp-switch-manager-'))
process.env.DSH_HOME = HOME
const { apply } = await import('../lib/index.js')
const SERVER = fileURLToPath(new URL('./fake-mcp-server.mjs', import.meta.url))

let failures = 0
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log((ok ? '  ok   ' : '  FAIL ') + label + (ok ? '' : ' -> got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected)))
}
const truthy = (label, value) => check(label, Boolean(value), true)

const manager = (entries) => ({ list: () => entries })
const entry = (name, configured = true) => ({ name, configured, status: { state: 'disabled' } })
const servers = (names) => names.map((name) => ({ name, transport: 'stdio', command: process.execPath, args: [SERVER] }))

function makeCtx({ manager: managerService, sync = false, withInject = true }) {
  const warnings = []
  const registered = new Map()
  let callback
  const ctx = {
    logger: { info: () => {}, warn: (message) => warnings.push(String(message)), error: () => {} },
    effect: (fn) => { const d = fn(); return typeof d === 'function' ? d : undefined },
    on: () => () => {},
    inject: withInject
      ? (names, cb) => {
          if (Array.isArray(names) && names.includes('mcpManager')) {
            if (sync && managerService !== undefined) cb({ mcpManager: managerService });
            else callback = cb;
          }
          return () => {};
        }
      : () => () => {},
    emit: () => {},
    get: () => undefined,
    tools: { register: (def) => { registered.set(def.name, def); return () => registered.delete(def.name) } },
  }
  return {
    ctx,
    warnings,
    registered,
    fire: (service) => { if (callback !== undefined) callback({ mcpManager: service }) },
  }
}

console.log('1. manager already present (synchronous inject) warns once')
{
  const h = makeCtx({ manager: manager([entry('alpha'), entry('beta')]), sync: true })
  apply(h.ctx, { servers: servers(['alpha', 'beta']) })
  check('warning count', h.warnings.length, 1)
  truthy('mentions alpha', h.warnings[0]?.includes('alpha'))
  truthy('mentions beta', h.warnings[0]?.includes('beta'))
}

console.log(String.fromCharCode(10) + '2. manager arrives later warns once')
{
  const h = makeCtx({ manager: manager([entry('alpha')]) })
  apply(h.ctx, { servers: servers(['alpha']) })
  check('no warning before the service', h.warnings.length, 0)
  h.fire(manager([entry('alpha')]))
  check('warning count', h.warnings.length, 1)
  truthy('mentions alpha', h.warnings[0]?.includes('alpha'))
}

console.log(String.fromCharCode(10) + '3. repeated callbacks still warn once')
{
  const h = makeCtx({ manager: manager([entry('alpha')]), sync: true })
  apply(h.ctx, { servers: servers(['alpha']) })
  h.fire(manager([entry('alpha')]))
  h.fire(manager([entry('alpha')]))
  check('warning count', h.warnings.length, 1)
}

console.log(String.fromCharCode(10) + '4. no service means no warning and no throw')
{
  const h = makeCtx({ withInject: false })
  apply(h.ctx, { servers: servers(['alpha']) })
  check('warning count', h.warnings.length, 0)
}

console.log(String.fromCharCode(10) + '5. different names do not warn')
{
  const h = makeCtx({ manager: manager([entry('other')]), sync: true })
  apply(h.ctx, { servers: servers(['alpha', 'beta']) })
  check('warning count', h.warnings.length, 0)
}

console.log(String.fromCharCode(10) + '6. configured:false still counts as an overlap')
{
  const h = makeCtx({ manager: manager([entry('alpha', false)]), sync: true })
  apply(h.ctx, { servers: servers(['alpha']) })
  check('warning count', h.warnings.length, 1)
  truthy('mentions alpha', h.warnings[0]?.includes('alpha'))
}

console.log(String.fromCharCode(10) + '7. tools output gains no manager field')
{
  const h = makeCtx({ manager: manager([entry('alpha')]), sync: true })
  apply(h.ctx, { servers: servers(['alpha']) })
  check('three tools registered', h.registered.size, 3)
  const tool = h.registered.get('mcp_switch_servers')
  const exec = { agent: { session: { header: { id: 'manager-S1' } } }, signal: new AbortController().signal }
  const response = await tool.execute({}, exec)
  check('no manager key', Object.prototype.hasOwnProperty.call(response, 'manager'), false)
  check('servers still listed', Array.isArray(response.servers), true)
}

console.log(String.fromCharCode(10) + '8. a missing or throwing list() is ignored')
{
  const missing = makeCtx({ manager: {}, sync: true })
  apply(missing.ctx, { servers: servers(['alpha']) })
  check('missing list warning count', missing.warnings.length, 0)
  const throwing = makeCtx({ manager: { list: () => { throw new Error('boom') } }, sync: true })
  apply(throwing.ctx, { servers: servers(['alpha']) })
  check('throwing list warning count', throwing.warnings.length, 0)
}

console.log(String.fromCharCode(10) + '9. output shape is identical to the no-manager baseline')
{
  const exec = { agent: { session: { header: { id: 'manager-S2' } } }, signal: new AbortController().signal }
  const baseline = makeCtx({ withInject: false })
  apply(baseline.ctx, { servers: servers(['alpha', 'beta']) })
  const withManager = makeCtx({ manager: manager([entry('alpha')]), sync: true })
  apply(withManager.ctx, { servers: servers(['alpha', 'beta']) })
  const read = async (h) => h.registered.get('mcp_switch_servers').execute({}, exec)
  const a = await read(baseline)
  const b = await read(withManager)
  check('top-level keys', Object.keys(b).sort(), Object.keys(a).sort())
  check('server row keys', Object.keys(b.servers[0]).sort(), Object.keys(a.servers[0]).sort())
}

rmSync(HOME, { recursive: true, force: true })
console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILED')
process.exit(failures === 0 ? 0 : 1)
