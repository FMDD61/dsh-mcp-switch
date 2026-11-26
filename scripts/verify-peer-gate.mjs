#!/usr/bin/env node
/**
 * Recompute the dsh plugin compatibility gate for this package — under BOTH matchers.
 *
 * The host skips a whole bundle when any peer named `@deepseek-ai/dsh` or prefixed
 * `@deepseek-ai/dsh-` falls outside its range, evaluated with
 * `semver.satisfies(host, range, { includePrerelease: true })` (see `evaluatePluginCompatibility` in
 * `@deepseek-ai/dsh-app-boot`). npm and pnpm, by contrast, validate peer ranges with a **plain**
 * `semver.satisfies` — no flag. The two disagree on prereleases, and every dsh release so far is a
 * prerelease, so a range can look correct to the host and read as "compatible with nothing" to npm.
 *
 * That disagreement is exactly why the peer ranges here carry a second clause
 * (`|| >=0.2.1-0 <0.3.0-0`): a plain matcher only admits a prerelease version when some comparator
 * shares its `major.minor.patch` tuple, and `>=0.2.1-0` supplies that tuple for the 0.2.1 line.
 *
 * This script asserts both views, in both directions, so neither can regress unnoticed:
 *   - supported hosts pass BOTH matchers;
 *   - the hosts below the supported line, and the whole 0.3.0 prerelease line, fail BOTH.
 *
 * Usage:
 *   node scripts/verify-peer-gate.mjs            # the known host lines
 *   node scripts/verify-peer-gate.mjs 0.2.1-rc.2 # explicit extra hosts (gate view only)
 *
 * Exits 1 when any assertion fails.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PUBLISHED, SUPPORTED, UNPUBLISHED } from './hosts.mjs'
import { loadHostSemver } from './host-tree.mjs'

const semver = loadHostSemver()
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

/** The gate's own name filter. */
function isGated(name) {
  return name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-')
}

const peers = Object.entries(manifest.peerDependencies ?? {}).filter(([name]) => isGated(name))

/** Peers of one host version that fail the given matcher. */
function blocked(host, includePrerelease) {
  return peers.filter(([, range]) => !semver.satisfies(host, range, { includePrerelease })).length
}

/** SUPPORTED comes from scripts/hosts.mjs (single source of truth). */

/** Host lines this plugin must refuse: below the supported floor, and the whole 0.3.0 prerelease line. */
const REFUSED = ['0.1.7-rc.2', '0.3.0-0', '0.3.0-rc.1', '0.3.0']

console.log(manifest.name + '@' + manifest.version + ' — ' + peers.length + ' gated peers')
for (const [name, range] of peers) console.log('    ' + name + '  ' + range)
console.log('')

let failures = 0

console.log('host matrix facts — SUPPORTED must cover every published 0.2.2 rc version')
for (const version of PUBLISHED.filter((entry) => /^0\.2\.2-rc\.\d+$/.test(entry))) {
  const covered = SUPPORTED.includes(version)
  if (!covered) failures += 1
  console.log('  ' + version.padEnd(14) + (covered ? 'covered' : 'MISSING <-- add to SUPPORTED'))
}
for (const version of UNPUBLISHED) {
  const claimed = SUPPORTED.includes(version)
  if (claimed) failures += 1
  console.log('  ' + version.padEnd(14) + (claimed ? 'CLAIMED <-- remove from SUPPORTED' : 'not claimed'))
}
console.log('')
console.log('supported hosts — must pass BOTH matchers')
for (const host of SUPPORTED) {
  const g = blocked(host, true)
  const p = blocked(host, false)
  const ok = g === 0 && p === 0
  if (!ok) failures += 1
  console.log(
    '  dsh ' + host.padEnd(14) + (ok ? 'PASS   ' : 'FAIL   ') +
    'gate=' + (g === 0 ? 'pass' : g + ' blocked') + '  plain=' + (p === 0 ? 'pass' : p + ' blocked'),
  )
}

console.log('')
console.log('refused hosts — every peer must be out of range under BOTH matchers')
for (const host of REFUSED) {
  const g = blocked(host, true)
  const p = blocked(host, false)
  const ok = g === peers.length && p === peers.length
  if (!ok) failures += 1
  console.log(
    '  dsh ' + host.padEnd(14) + (ok ? 'REFUSED' : 'ACCEPTED <-- must be refused') +
    '  gate=' + g + '/' + peers.length + '  plain=' + p + '/' + peers.length,
  )
}

for (const host of process.argv.slice(2)) {
  if (semver.valid(host) === null) {
    console.log('  dsh ' + host.padEnd(14) + 'SKIP   (not a semantic version)')
    continue
  }
  const g = blocked(host, true)
  console.log('  dsh ' + host.padEnd(14) + (g === 0 ? 'PASS   ' : 'BLOCKED') + '  (gate view, ad hoc)')
}

console.log('')
process.exit(failures === 0 ? 0 : 1)
