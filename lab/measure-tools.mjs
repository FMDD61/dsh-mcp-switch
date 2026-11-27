#!/usr/bin/env node
/**
 * Measure the three tool declarations with the same ruler the settings page uses.
 *
 *   node lab/measure-tools.mjs
 *
 * lib/measure.js is the only definition of declaration bytes: it serializes
 * [{name, description, parameters}] as one JSON array. The per-tool figure is the same
 * serialization for a single-tool array minus its two brackets, so both numbers come from
 * declarationBytes() rather than a second ruler.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { declarationBytes } from '../lib/measure.js'

const HOME = mkdtempSync(join(tmpdir(), 'mcp-switch-bytes-'))
process.env.DSH_HOME = HOME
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

const shaped = [...registered.values()]
  .map((def) => ({ name: def.name, description: def.description, inputSchema: def.parameters }))
  .sort((a, b) => (a.name < b.name ? -1 : 1))

const perTool = shaped.map((tool) => ({ name: tool.name, bytes: declarationBytes([tool]) - 2 }))
const sum = perTool.reduce((total, tool) => total + tool.bytes, 0)
const arrayBytes = declarationBytes(shaped)
console.log(JSON.stringify({ names: shaped.map((tool) => tool.name), perTool, sum, arrayBytes }, null, 2))
rmSync(HOME, { recursive: true, force: true })
