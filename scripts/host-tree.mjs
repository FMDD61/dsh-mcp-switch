/**
 * Resolve the dsh host tree the lab suites and verify:gate run against.
 *
 * Order: DSH_HOST_TREE -> the repo's node_modules symlink -> the installed dsh tree.
 * Throwing is deliberate: a missing host tree must fail a gated run, not silently skip it.
 */
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

export function hostTreeCandidates() {
  const candidates = []
  if (process.env.DSH_HOST_TREE) candidates.push(process.env.DSH_HOST_TREE)
  candidates.push(join(repoRoot, 'node_modules'))
  candidates.push('/usr/lib/node_modules/@deepseek-ai/dsh/node_modules')
  return candidates
}

export function resolveHostTree() {
  const tried = []
  for (const tree of hostTreeCandidates()) {
    const tools = join(tree, '@deepseek-ai', 'dsh-tools', 'lib', 'index.js')
    const semverPackage = join(tree, 'semver', 'package.json')
    if (existsSync(tools) && existsSync(semverPackage)) return tree
    tried.push(tree)
  }
  throw new Error('dsh host tree not found; set DSH_HOST_TREE to a dsh node_modules directory. Tried: ' + tried.join(', '))
}

export function loadHostSemver(tree) {
  const resolved = tree ?? resolveHostTree()
  const probe = join(resolved, 'host-tree-probe.cjs')
  return createRequire(probe)('semver')
}

export function hostToolsSource(tree) {
  return join(tree ?? resolveHostTree(), '@deepseek-ai', 'dsh-tools', 'lib', 'index.js')
}
