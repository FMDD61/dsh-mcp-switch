/**
 * Single source of truth for the dsh host versions this package knows about.
 *
 * PUBLISHED is a registry.npmjs.org window snapshot (0.0.x/0.1.x are out of scope).
 * Update the date and the list together.
 * SUPPORTED is the policy: rc lines only (never alpha), every entry must pass both
 * semver matchers against the peer ranges. REFUSED is the classification the gate must reject;
 * verify:gate and lab/hosts-smoke.mjs read these lists.
 *
 * As of 2026-12-27 the npm registry published no stable 0.2.0/0.2.1/0.2.2/0.2.3/0.3.0/0.4.0; they
 * are listed under UNPUBLISHED so a stale claim cannot creep back in.
 */
export const PUBLISHED_AS_OF = '2026-12-27'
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
  '0.2.3-alpha.3',
  '0.2.3-alpha.4',
  '0.3.0-alpha.1',
  '0.3.0-rc.1',
  '0.3.0-rc.2',
  '0.3.0-rc.3',
  '0.3.0-rc.4',
  '0.3.0-rc.5',
  '0.4.0-alpha.1',
  '0.4.0-alpha.2',
  '0.4.0-alpha.3',
  '0.4.0-rc.1',
]

export const UNPUBLISHED = ['0.2.0', '0.2.1', '0.2.2', '0.2.3', '0.3.0', '0.4.0']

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
  '0.3.0-rc.1',
  '0.3.0-rc.2',
  '0.3.0-rc.3',
  '0.3.0-rc.4',
  '0.3.0-rc.5',
  '0.4.0-rc.1',
]

/** Host lines the gate must refuse: alpha lines, unadapted lines, and the 0.5.0 line. */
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
  '0.2.3-alpha.3',
  '0.2.3-alpha.4',
  '0.2.3-rc.1',
  '0.2.3',
  '0.2.4',
  '0.2.9',
  '0.3.0-0',
  '0.3.0-alpha.1',
  '0.4.0-0',
  '0.4.0-alpha.1',
  '0.4.0-alpha.2',
  '0.4.0-alpha.3',
  '0.5.0-0',
  '0.5.0',
]
