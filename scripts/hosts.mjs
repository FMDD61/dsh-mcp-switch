/**
 * Single source of truth for the dsh host versions this package knows about.
 *
 * PUBLISHED is a 0.2.x window snapshot of registry.npmjs.org (0.0.x/0.1.x are out of scope).
 * Update the date and the list together.
 * SUPPORTED is the policy: rc lines only (never alpha), every entry must pass both
 * semver matchers against the peer ranges. REFUSED is the target classification.
 * verify:gate switches to REFUSED together with the strict-rc range (T2); until then it keeps
 * its legacy refused list, so REFUSED here is data, not yet enforced.
 * lab/hosts-smoke.mjs guards the facts and the classification.
 *
 * As of 2026-11-26 the npm registry published no stable 0.2.0/0.2.1/0.2.2/0.2.3; they are
 * listed under UNPUBLISHED so a stale claim cannot creep back in.
 */
export const PUBLISHED_AS_OF = '2026-11-26'
export const PUBLISHED_SOURCE = 'registry.npmjs.org (@deepseek-ai/dsh)'

export const PUBLISHED = [
  '0.2.0-rc.1',
  '0.2.0-rc.2',
  '0.2.1-alpha.1',
  '0.2.1-alpha.2',
  '0.2.1-alpha.3',
  '0.2.1-alpha.4',
  '0.2.1-alpha.5',
  '0.2.1-rc.1',
  '0.2.1-rc.2',
  '0.2.1-rc.3',
  '0.2.1-rc.4',
  '0.2.1-rc.5',
  '0.2.2-alpha.2',
  '0.2.2-alpha.3',
  '0.2.2-rc.1',
  '0.2.2-rc.2',
  '0.2.2-rc.3',
  '0.2.2-rc.4',
  '0.2.2-rc.5',
  '0.2.3-alpha.1',
  '0.2.3-alpha.2',
]

export const UNPUBLISHED = ['0.2.0', '0.2.1', '0.2.2', '0.2.3']

/** Host lines this package claims to support: rc lines only, every entry passes both matchers. */
export const SUPPORTED = [
  '0.2.0-rc.2',
  '0.2.1-rc.1',
  '0.2.1-rc.2',
  '0.2.1-rc.3',
  '0.2.1-rc.4',
  '0.2.1-rc.5',
  '0.2.2-rc.1',
  '0.2.2-rc.2',
  '0.2.2-rc.3',
  '0.2.2-rc.4',
  '0.2.2-rc.5',
]

/** Host lines the gate must refuse: alpha lines, the next unadapted line, and the 0.3.0 line. */
export const REFUSED = [
  '0.1.7-rc.2',
  '0.2.0-rc.1',
  '0.2.1-alpha.1',
  '0.2.1-alpha.2',
  '0.2.1-alpha.3',
  '0.2.1-alpha.4',
  '0.2.1-alpha.5',
  '0.2.2-alpha.2',
  '0.2.2-alpha.3',
  '0.2.3-alpha.1',
  '0.2.3-alpha.2',
  '0.2.3-rc.1',
  '0.2.3',
  '0.2.4',
  '0.2.9',
  '0.3.0-0',
  '0.3.0-rc.1',
  '0.3.0',
]
