/**
 * Which server the two live suites drive.
 *
 * Default: the real context7 MCP server through npx (opt-in network path).
 * DSH_MCP_TEST_TARGET=mock: local lab/fake-context7-server.mjs (hermetic mock live).
 * Any other value fails loudly; the suites print the chosen target so raw logs prove it.
 */
import { fileURLToPath } from 'node:url'

const target = process.env.DSH_MCP_TEST_TARGET ?? 'real'
if (target !== 'real' && target !== 'mock') {
  throw new Error('DSH_MCP_TEST_TARGET must be "real" or "mock" (got ' + JSON.stringify(target) + ')')
}

export function context7TargetName() {
  return target
}

export function context7Target() {
  if (target === 'mock') {
    return {
      name: 'context7',
      transport: 'stdio',
      command: process.execPath,
      args: [fileURLToPath(new URL('./fake-context7-server.mjs', import.meta.url))],
    }
  }
  return {
    name: 'context7',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@upstash/context7-mcp@latest'],
  }
}
