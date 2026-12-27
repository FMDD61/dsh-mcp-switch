#!/usr/bin/env node
/**
 * Host matrix facts guard.
 *
 *   node lab/hosts-smoke.mjs
 *
 * Pins the published-version snapshot to the claim: SUPPORTED must cover every published
 * 0.2.2/0.3.0/0.4.0 rc version, must not name unpublished versions, and must stay rc-only.
 * This is a structural guard: it fails when the lists drift, not when a behaviour changes.
 */
import { PUBLISHED, PUBLISHED_AS_OF, PUBLISHED_SOURCE, REFUSED, SUPPORTED, UNPUBLISHED } from '../scripts/hosts.mjs'
import { loadHostSemver } from '../scripts/host-tree.mjs'

let failures = 0
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures += 1
  console.log((ok ? '  ok   ' : '  FAIL ') + label + (ok ? '' : ' -> got ' + JSON.stringify(actual) + ', want ' + JSON.stringify(expected)))
}

const semver = loadHostSemver()

check('PUBLISHED_AS_OF is an ISO date', /^20\d\d-\d\d-\d\d$/.test(PUBLISHED_AS_OF), true)
check('PUBLISHED_SOURCE names the registry', PUBLISHED_SOURCE.indexOf('registry.npmjs.org') >= 0, true)
for (const version of PUBLISHED) check('published version is semver: ' + version, semver.valid(version) !== null, true)
for (const version of SUPPORTED) check('supported version is semver: ' + version, semver.valid(version) !== null, true)

const published022rc = PUBLISHED.filter((version) => /^0\.2\.2-rc\.\d+$/.test(version))
check('published 0.2.2 rc versions present', published022rc.length >= 5, true)
for (const version of published022rc) check('SUPPORTED covers published ' + version, SUPPORTED.includes(version), true)
const published030rc = PUBLISHED.filter((version) => /^0\.3\.0-rc\.\d+$/.test(version))
check('published 0.3.0 rc versions present', published030rc.length >= 4, true)
for (const version of published030rc) check('SUPPORTED covers published ' + version, SUPPORTED.includes(version), true)
check('SUPPORTED covers every published 0.3.0 rc', published030rc.filter((version) => !SUPPORTED.includes(version)), [])
check('every published 0.3.x host is classified', PUBLISHED.filter((version) => /^0\.3\./.test(version) && !SUPPORTED.includes(version) && !REFUSED.includes(version)), [])
const published040rc = PUBLISHED.filter((version) => /^0\.4\.0-rc\.\d+$/.test(version))
check('published 0.4.0 rc versions present', published040rc.length >= 1, true)
for (const version of published040rc) check('SUPPORTED covers published ' + version, SUPPORTED.includes(version), true)
check('SUPPORTED covers every published 0.4.0 rc', published040rc.filter((version) => !SUPPORTED.includes(version)), [])
check('every published 0.4.x host is classified', PUBLISHED.filter((version) => /^0\.4\./.test(version) && !SUPPORTED.includes(version) && !REFUSED.includes(version)), [])
for (const version of UNPUBLISHED) check('SUPPORTED excludes unpublished ' + version, SUPPORTED.includes(version), false)
check('SUPPORTED has no duplicates', new Set(SUPPORTED).size, SUPPORTED.length)
check('SUPPORTED is rc-only', SUPPORTED.every((version) => version.indexOf('-rc.') >= 0), true)
const supported = new Set(SUPPORTED)
const missingPublishedRc = (list) => published022rc.filter((version) => !list.includes(version))
check('self-check: dropping rc.5 is detected', missingPublishedRc(SUPPORTED.filter((version) => version !== '0.2.2-rc.5')), ['0.2.2-rc.5'])
check('SUPPORTED covers every published 0.2.2 rc', missingPublishedRc(SUPPORTED), [])
const missingPublished040Rc = (list) => published040rc.filter((version) => !list.includes(version))
check('self-check: dropping 0.4.0-rc.1 is detected', missingPublished040Rc(SUPPORTED.filter((version) => version !== '0.4.0-rc.1')), ['0.4.0-rc.1'])
check('SUPPORTED covers every published 0.4.0 rc', missingPublished040Rc(SUPPORTED), [])
check('SUPPORTED entries are published', SUPPORTED.filter((version) => !PUBLISHED.includes(version)), [])
check('every published 0.2.x host is classified', PUBLISHED.filter((version) => !SUPPORTED.includes(version) && !REFUSED.includes(version)), [])
check('SUPPORTED and REFUSED do not overlap', REFUSED.filter((version) => supported.has(version)), [])
for (const version of REFUSED) check('refused version is semver: ' + version, semver.valid(version) !== null, true)

console.log(failures === 0 ? 'ALL PASS' : failures + ' FAILED')
process.exit(failures === 0 ? 0 : 1)
