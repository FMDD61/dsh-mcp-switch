# Changelog

Versions before 0.5.0 were development iterations without a published changelog; the measurements and
the reasoning behind them are in [`docs/measurements.md`](docs/measurements.md).

## 0.10.2 — 2026-12-27

dsh **0.4.0-rc.1** compatibility (the 0.4.0 host line, tested on rc.1); `0.3.0-rc.5` is also
covered. The three tool names, their JSON surface, and the on-disk state format are unchanged from
0.10.1.

- **Host support now includes the 0.4.0 rc line (`0.4.0-rc.*`, rc.1 and later).** The three gated
  peer ranges gained **`|| >=0.4.0-rc.1 <0.5.0-0`**. The rc floor excludes `0.4.0-rc.0` and
  `0.4.0-alpha.1`–`alpha.3`; the `<0.5.0-0` cap excludes the 0.5.0 line; the 0.2.3 line stays
  refused. `scripts/hosts.mjs` is now a 2026-12-27 snapshot: it adds `0.3.0-rc.5` (published
  2026-12-23 inside the already-admitted 0.3.0 window), `0.4.0-alpha.1`–`alpha.3`, and
  `0.4.0-rc.1`; `SUPPORTED` gains `0.3.0-rc.5` and `0.4.0-rc.1`. `verify:gate` and `hosts-smoke`
  now cover published 0.4.0 rc versions too. The B2 boundary test pins future `0.4.0-rc.2`
  acceptance and `0.4.0-rc.0` refusal.
- **Preset lookup uses the owning service when available.** `lib/index.js` now reads `agentPreset`
  through `agentPresets.presetForSession(session)` where that function exists (0.2.2-rc.1 onward,
  including 0.3.0 and 0.4.0). The legacy `sessionProjections.stateOf(session, 'agentPreset')`
  read is deprecated; its lib logs a warning from 0.2.2-rc.1 onward (not new in 0.4.0-rc.1) and
  remains only as the fallback for 0.2.0/0.2.1, whose `agentPresets` service lacks that method.
  If `presetForSession` is usable but returns null/undefined/empty or throws, the plugin falls back
  to the session header without calling the deprecated projection read.
  `lab/preset-scope-smoke.mjs` now covers the preferred/fallback services, both inject callback
  orders, and zero legacy reads.
- **0.4.0-rc.1 host seams re-verified.** `dsh-tools` 0.4.0-rc.1 keeps the `restrict`/`names`
  contract the preset isolation relies on (its `lib` differs from 0.3.0-rc.5 only by internal
  `registered` → `getRegistration` renames, JSDoc wording, and a shared chunk hash). The S8 canary now uses
  `includePrerelease` when classifying 0.3.x+ hosts; the prior plain-semver check misclassified
  0.4.0-rc.1 as 0.2.x. Client slots, `dsh.client` parsing, route auth, and the remaining host seams
  were re-checked and need no code change.
- **Mock verification covers the real-call paths.** Real-model and live verification use the mock
  live suites and mock-model e2e. `npm run test:mock-live` runs `connection-smoke` and
  `state-smoke` against a local context7-shaped MCP mock (plus the 18 hermetic suites; 20 total)
  on all six host rows; `npm run test:mock-model` drives the real SDK agent loop with a scripted
  `LlmAdapter` on 0.4.0-rc.1. No real model or external context7 server was called. The
  per-row matrix records `mock_live_exit`, `mock_live_target=mock`, and each live suite's
  chosen target.
- **Test harness hardening.** `lab/lock-smoke.mjs` now lets its non-asserting naive control report
  a torn final counter instead of crashing the suite, while still cleaning its temp home and keeping
  `locked` strict on valid JSON and the exact expected count.
- **Verification for this release** — packed release artifact `dsh-mcp-switch-0.10.2.tgz` on
  **dsh 0.4.0-rc.1** (Node 24.24.0):
  - fresh minimal web profile (dsh-base + dsh-web-app + this tarball): pnpm install, standalone
    import, `--dump-config` exit 0 with clean stderr; web instance started; `POST /mcp-switch/state`
    returned 401 without a browser session and 200 `ok:true` with the token-minted cookie
    (`defaults:["fake"]`, `defaultSource:"config"`, `defaultBytes:418`, server `ready`, 3 tools);
    client graph release 0.4.0-rc.1, 97 client plugin modules, plugin present, all 97 served;
    mount-time web log had no warnings or activation failures. The packed profile resolves this
    plugin's declared `@modelcontextprotocol/client` 2.3.1 (host farm 2.2.0).
  - 18 hermetic suites + `verify:gate` from the release commit tree on six rows: 0.4.0-rc.1,
    0.3.0-rc.5, 0.3.0-rc.4, 0.2.2-rc.1, 0.2.1-rc.2, 0.2.0-rc.2 (Node 24.24.0). Effective
    `@modelcontextprotocol/client` per row: 2.0.0 on 0.2.0-rc.2; 2.2.0 on the other five. The
    canary logged `0.3.x+ tool registry` for the three 0.3.0/0.4.0 rows and `0.2.x` for the three
    0.2.x rows.
  - not done: individual re-runs on the 0.10.2 artifact for 0.3.0-rc.1–rc.3, 0.2.1-rc.1/rc.3–rc.5,
    0.2.2-rc.2–rc.4 and 0.2.2-rc.5 (0.2.2-rc.5 was the 0.9.0 packed release), later
    `0.4.0-rc.*` versions beyond rc.1 (admitted by the peer window; only rc.1 was published at
    the snapshot), and a real external context7 server run or real-model API call (the mock live
    suites and mock-model e2e cover the paths instead).

## 0.10.1 — 2026-12-26

Security dependency refresh: `@modelcontextprotocol/client` 2.0.0 → 2.3.1.

- **CVE-2026-111769 / GHSA-6prh-2h8m-c8cw** (<2.3.0): HTTP client transports and OAuth requests
  followed cross-origin redirects and re-sent custom headers/request bodies. Fixed by 2.3.0+.
- **CVE-2026-104850 / GHSA-6qxp-vccf-f47h** (<2.2.0): OAuth client could send credentials to an
  authorization server chosen by the MCP server. Fixed by 2.2.0+.
- 18/18 lab suites pass with 2.3.1 (isolated dependency overlay); 2.3.1 also brings its
  `cross-spawn` ^7.0.5 and `zod` ^4.2.0 resolutions into a fresh install.
- 本版已发布到 npm（0.10.1，2026-12-26T16:13Z）；profile 更新与 dsh 重启由用户执行。

## 0.10.0 — 2026-12-17

dsh **0.3.0-rc.4** compatibility (the 0.3.0 host line). The three tool names and their JSON surface
are unchanged from 0.9.0; the breaking change is the host window (the 0.3.0 line is now admitted).

- **Host support now includes the 0.3.0 rc line.** The three gated peer ranges gained
  **`|| >=0.3.0-rc.1 <0.4.0-0`**. The rc floor excludes `0.3.0-alpha.1`; the `<0.4.0-0` cap
  excludes the whole 0.4.0 prerelease line; the 0.2.3 line stays refused. `scripts/hosts.mjs` is now
  a 2026-12-17 snapshot (0.2.3-alpha.3/alpha.4, 0.3.0-alpha.1, 0.3.0-rc.1..rc.4);
  `verify:gate` asserts every published 0.2.2 and 0.3.0 rc under both matchers, and
  `hosts-smoke` pins the classification.
- **The 0.3.0 tool-registry rewrite (Native/PTC composable roots) keeps the preset-isolation
  contract, with a changed implementation.** `tools.restrict()` still requires a scoped context
  (`agent.ctx`), still rejects the reserved `run_code`, and `restrictable` now comes from
  `names(scope)` over the global + ancestor layers; `allow` is validated against inherited names
  while `deny` accepts any name (a scope can deny before a tool is offered). This plugin uses
  `deny` only, so preset hiding works unchanged; the canary in `lab/review-fixes-smoke.mjs` is now
  host-version aware (0.2.x source facts on 0.2.x, the 0.3.x contract on 0.3.x).
- **Channel route auth for the 0.2.3+ admission model.** Since 0.2.3-alpha.1 the host no longer has
  `connection.requestRejection`; the route's own `auth` (default `required`, through
  `webserver/authorize`) carries the browser fence. `lib/channel.js` keeps the manual fence on
  hosts that still have `requestRejection` (0.2.0–0.2.2) and declares `auth: 'required'` on hosts
  without it (0.2.3+); the 0.3.0 probe below exercises that path.
- **Header menu portal.** The session-header dropdown now renders through `react-dom`'s
  `createPortal` into `document.body` with fixed positioning, viewport clamping and window
  scroll/resize tracking. The host header is `overflow: clip`, which clipped the inline menu (0.2.2
  rc line and 0.3.0 alike). The dismiss listener and Escape now live on `document` because the
  menu is no longer inside the trigger root.
- **dsh 0.3.0's own MCP work is independent of this plugin.** The host's `mcpManager`, official
  connectors, Codex / Claude Code import, and the `cua-mcp` profile keep their own server lists and
  tool surfaces; they do not replace `config.servers`, and same-name servers only produce the
  existing one-time `mcpManager` warning. The `mcpManager` service, `sessionProjections`,
  `sessions`, `agent/created`, `agent-preset/selected` and `agent/disposed` all still exist on
  0.3.0; `list()` still returns an array of entries with a `name`.
- **The MCP SDK stays pinned.** `@modelcontextprotocol/client` remains at `2.0.0`. The 0.3.0-rc.4
  host tree ships `2.2.0`; as before that is what the lab suites resolve, not this plugin's
  dependency form (the packaged profile carries its own `2.0.0`).
- **Verification for this release** — dsh **0.3.0-rc.4** (Node 24.22.3; pi-ai 1.9.0, cordis 4.2.1,
  host MCP SDK 2.2.0):

  - the 18 hermetic suites pass from the release commit's source tree; the same 18 pass on
    **0.2.2-rc.1** (Node 24.22.3); `verify:gate` passes every supported host under both matchers
    and refuses `0.3.0-alpha.1`, `0.2.3-rc.1`, `0.4.0-0`, `0.4.0-rc.1`, `0.4.0`.
  - a minimal web profile (dsh-base + dsh-web-app + this tarball + dsh-oauth-copilot 0.4.0, fresh
    DSH_HOME, no credentials): `--dump-config` exit 0 / clean stderr; the web instance started on
    0.3.0-rc.4; `POST /mcp-switch/state` returned 401 without a browser session and 200 `ok:true`
    with the token-minted cookie (servers `[]`, `defaultSource: "config"`); the client graph had
    94 entries, all served 200, this plugin present; the web log had no `did not activate` /
    warning lines.
  - not done: a real-model tool call on 0.3.0 (no key in this session); 0.3.0-rc.1–rc.3 were not
    individually run on the tarball (same rc window). The remote lab is offline.

## 0.9.0 — 2026-11-28

One breaking change: host support is now an explicit list of rc windows. The three tool names are
unchanged from 0.8.2.

- **Host support is rc windows only, and earlier promises are withdrawn.** The three gated peer
  ranges now read
  `>=0.2.0-rc.2 <0.2.1-0 || >=0.2.1-rc.1 <0.2.2-0 || >=0.2.2-rc.1 <0.2.3-0`. The previous ranges
  (`>=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.3.0-0`) admitted `0.2.0-rc.1`,
  every published alpha line, and the whole `0.2.3` line through the host gate — which evaluates
  with `includePrerelease: true`, so `<0.3.0-0` never excluded `0.2.3`. Two of those were even
  advertised: 0.8.2's README described `0.2.1-alpha.5` as covered, and its changelog added
  `0.2.2-alpha.2`/`alpha.3` to the supported list. **All of it is withdrawn**: `0.2.0-rc.1`, the
  alpha lines, `0.2.3` and later, and the `0.3.0` line are refused under both matchers. A refused
  host skips the plugin (fail-closed) instead of mounting it partially. `dsh plugin allow-version`
  exemptions are **not supported** for the same reason: they would re-admit exactly those untested
  combinations, and the `0.2.3` alpha line also changed the connection admission contract.
- **`config.servers` rejects credential templates loudly.** The list is not a template surface: any
  **transport field** — `command`, `args[i]`, `env` values, `cwd`, `url`, `headers` values, on both
  transports — that contains the official `${credential:NAME}` prefix rejects **that one entry** at
  mount through the existing config-error path, and the rest of the plugin keeps running. The check
  runs before URL parsing, so a templated URL reports the credential problem; the message names the
  field and never echoes the template. `note` and the `env`/`headers` **keys** are not credential
  surfaces and stay literal. Put the concrete value in the entry's `env`/`headers`, or use a plugin
  that resolves credentials from a store. Inherited environment variables whose names match
  `KEY`/`PASSWORD`/`SECRET`/`TOKEN` are still filtered; explicit `env` entries still apply.
- **`mcpManager` name overlap warns once.** dsh 0.2.2-rc.2's `mcpManager` is a separate fleet whose
  server names can collide with `config.servers`. On overlap the plugin logs one factual warning at
  mount and changes nothing else: no configuration change, no new field in the tools output, no
  block. A missing service, a missing/throwing/non-array `list()`, and different names are no-ops.
- **Test infrastructure**: `scripts/hosts.mjs` is the single source of truth for the known host
  versions and `npm run verify:gate` recomputes both matchers from it; `scripts/host-tree.mjs` fails
  loudly when no dsh host tree is found (a gated run could previously pass with the host canary
  skipped); four new hermetic suites — `hosts-smoke`, `tool-name-smoke`,
  `credential-template-smoke`, `manager-overlap-smoke` — bring the default set to 18.
- **The MCP SDK stays pinned.** `@modelcontextprotocol/client` remains at `2.0.0`: the packaged
  profile form carries its own copy, and that is the form the real-model calls and the client graph
  ran in. The host tree's `2.2.0` is only what the lab suites resolve; it is never this plugin's
  dependency form. Widening to `^2` would need every level re-run and would introduce untested
  transport behaviour, so it stays a separate, later decision.

**Verification for this release** — on **dsh 0.2.2-rc.5** (Node 24.22.2):

- The packed `0.9.0` tarball in a fresh profile: install, import, a `--dump-config` **composition
  check**, a live `/mcp-switch` channel probe against a running web instance (plugin mounted, server
  `ready`, three tools listed), and the browser client graph (76 client plugin modules, this plugin
  included, all served 200). `--dump-config` only composes and prints the configuration; it does
  not boot, import or mount the plugin — the probe is what proves the mount.
- The 18 hermetic suites and `verify:gate`, run from the release commit's source tree (its `lib/**`
  is byte-identical to the tarball's). The same suites pass on **0.2.0-rc.2** and **0.2.1-rc.2**
  (Node 22.23.4).

Those two low rows did not re-run install/import/probe/client graph. `0.2.2-rc.1`–`rc.4` were
exercised on an earlier artifact of this line (its suite set was 16 then) rather than on this
tarball. Within `0.2.1`, rc.2 is the exercised row (rc.1/rc.3–rc.5 are admitted by the gate but not
individually run), and `0.2.0` is represented by rc.2. The most recent real-model run remains the T4
artifact (0.2.2-rc.5); this tarball was not given a real-model call.

## 0.8.2 — 2026-11-08

dsh **0.2.2-alpha.2 / alpha.3 / 0.2.2-rc.1** compatibility. **No source change** — the three seams
this plugin calls (`scrubbedParentEnv`, `withFileLock`/`writeFileAtomic`, `resolveDshHome`) are
unchanged in 0.2.2; the work is the peer-range correction the 0.2.2 prereleases need.

- **Peer ranges now admit the 0.2.2 line under plain semver too.** The `|| >=0.2.1-0 <0.3.0-0`
  clause covers the host *gate* for 0.2.2 (it evaluates with `includePrerelease: true`), but a plain
  `semver.satisfies` — what npm and pnpm use for peer validation — matches a prerelease only when
  some comparator shares its tuple. No comparator had the `0.2.2` tuple, so every 0.2.2 prerelease
  (the entire published 0.2.2 line today) read as out of range. All three gated peers gained
  **`|| >=0.2.2-0 <0.3.0-0`**. The whole 0.3.0 line is still refused under both matchers.
- **Verified on dsh 0.2.2-rc.1**: all 14 hermetic lab suites pass unchanged with the repo's
  `node_modules` repointed at a 0.2.2-rc.1 host tree, and the plugin loads and connects in a real
  0.2.2-rc.1 profile — `mcp_servers` returned the expected server/phase/defaults payload over a
  live context7 stdio connection, and the client half rendered in the web profile (all 76 client
  plugin modules served 200).
- `verify:gate`'s supported list gained the full 0.2.2 line: `0.2.1-rc.3/rc.4/rc.5`,
  `0.2.2-alpha.2`, `0.2.2-alpha.3`, `0.2.2-rc.1`, `0.2.2`.
## 0.8.1 — 2026-10-18

dsh **0.2.1-rc.1 / 0.2.1-rc.2** compatibility. **No source change and no peer-range change** — the
ranges adopted in 0.7.1 already admit the 0.2.1 line under both matchers. This release records the
verification and fills in the missing npm entry points.

- **Verified on dsh 0.2.1-rc.2.** All 14 hermetic lab suites pass unchanged, plus the two that spawn
  a real server. The seams this plugin calls are additive-only in 0.2.1: `writeFileAtomic` widened its
  `content` parameter to `string | Uint8Array` and `withFileLock` gained an optional `signal`
  (`dsh-atomic-write`), `resolveDshHome` is unchanged while `dsh-home-paths` added
  `resolveAgentsHome`/`defaultAgentsHome`, and `scrubbedParentEnv` (`dsh-subprocess`) is unchanged.
- **`dsh-client-ui-primitives` leaves the host's `node_modules` in 0.2.1 — this plugin is unaffected.**
  The web frontend's static module table still serves it, so the client half's
  `require('@deepseek-ai/dsh-client-ui-primitives')` keeps resolving; verified in a real browser
  against 0.2.1-rc.2 (the settings section renders its switches and state dots). **Do not "fix" this
  by inlining the primitives** — importing from the documented module is what keeps the UI consistent
  with the rest of the settings page.
- **New `npm test` / `npm run test:live`** (`scripts/run-lab.mjs`). The lab suites had no npm entry
  point at all. `test` runs the 14 hermetic suites (each drives the in-repo fake MCP server or pure
  units); `test:live` adds `connection-smoke` and `state-smoke`, which reach a real server through
  `npx` and therefore stay opt-in.
- **New `npm run verify:gate`** (`scripts/verify-peer-gate.mjs`). It recomputes the host gate for
  every known line **and** the plain-semver view npm/pnpm use, and asserts both directions: the
  supported lines pass both matchers, while `0.1.7-rc.2` and the whole `0.3.0` prerelease line fail
  both. The plain-semver half is the reason the `|| >=0.2.1-0 <0.3.0-0` clause exists — until now
  nothing checked it, so it could have been deleted without a single failure.
- **New `npm run pack:check`** for a tarball review before publishing.

## 0.8.0 — 2026-10-09

Headless — and any other surface with no web UI — can now declare which servers a new session
starts with, and the first tool call no longer races the MCP child processes.

- **`config.defaults`** is the new-session default as a *deployment declaration*. When it is set
  it takes precedence over the default file the Settings page writes (the plugin warns once at
  mount when both exist, because that page then writes a value that never takes effect), and
  `mcp_servers` reports where the default came from — `defaultsSource` (`config` / `store` /
  `none`) plus `defaultsOverridden`. `dsh --patch <file>` gives the same knob for a single run.
  Without it a headless or CI run had no way to enable a server at all: the only writer of the
  default file was the web Settings page.
- **Bounded readiness wait** (`config.readyWaitMs`, default 30 s) in `mcp_call` and `mcp_detail`:
  a server still in `connecting` is waited on instead of being answered with `NO_TOOLS_KNOWS`-
  style emptiness. The wait is cancelled by `exec.signal`, returns the moment the server settles
  (ready *or* failed), does not apply to a server this session has not enabled, and never applies
  to `mcp_servers` — an inventory call must stay instant.
- `DefaultsStore.load()` returns `exists` (same convention as the session store).
- **Rejected alternatives**, recorded so they are not re-litigated: an environment variable
  (`DSH_MCP_SWITCH`) — dsh-specific state leaking into the general environment, per-platform ways
  of setting it, and orphaned values after uninstall; and CLI flags through `cmdlineArgs` — the
  command line belongs to the app plugin, and a parse error there exits the host process.
- `AGENTS.md`: the install check now confirms the **version**, not just the presence — pnpm will
  not resolve a release younger than 24 hours (its default `minimumReleaseAge` gate), so a bare
  `add` silently installs an older release, while `pnpm up` (with or without `--latest`) reports
  "Already up to date" and changes nothing. Name the version to get the newest one.

## 0.7.3 — 2026-10-07

Peer upper bounds corrected. **No runtime behaviour change.**

- Every peer range ended in `<0.3.0`, which reads as "0.2.x only" but is not: dsh evaluates peers
  with `semver.satisfies(host, range, { includePrerelease: true })`, and under that flag
  `0.3.0-rc.1` is *less than* `0.3.0`. The whole 0.3.0 prerelease line was therefore admitted — a
  dsh this plugin has never been tested against. The ranges now end in `<0.3.0-0`.
- The regression test asserts **both** semantics — plain semver and the gate's `includePrerelease` —
  that 0.2.x passes and `0.3.0-0` / `0.3.0-rc.1` / `0.3.0` are excluded.

## 0.7.2 — 2026-10-07

Follow-ups from the pre-release review (the "N" items). **No behaviour change users should notice**
except where noted.

- `LICENSE` added (the field said MIT; the file was missing).
- The empty `client/` directory was removed.
- The experiment probes moved to `lab/probes/`; `lab/preset-patch.yml` now uses relative plugin paths
  and no longer carries machine-specific absolute paths.
- Polling is one shared tick across mount points instead of one timer per mount, and it **skips while
  the tab is hidden** (a visible tick is fired again on return). Request count is unchanged.
- `toggle` now refuses a session id that does not exist, instead of creating a state file for it.
- `retry` no longer bounces a server that is already `ready`; pass `force` to override.
- Session state and new-session defaults are written under a **cross-process file lock**
  (`withFileLock`), so two dsh processes sharing one `DSH_HOME` can no longer lose each other's
  writes. Verified by `lab/lock-smoke.mjs`, which runs two real child processes: without the lock
  80 read-modify-writes left 40; with it, 80/80.

## 0.7.1 — 2026-10-07

Pre-release review round (blockers B1–B3, must-fix S1–S9).

- **Documentation no longer contradicts the implementation.** Three places still taught "put the plugin
  row inside each preset"; doing that produces one plugin instance *per preset* — N sets of MCP child
  processes, N registrations of the same browser route, and N mutually invisible switch caches. They
  now state the mechanism actually in use (see 0.7.0) and are marked as superseded.
- **Peer ranges** gained the clause that lets `0.2.1-alpha` through under plain semver.
- **README rewritten**: English is now the default and a Chinese translation ships alongside it
  (`README_zh.md`); the stale "GUI not started" status is gone.
- New-session defaults and resolved switch sets are **copied on read** instead of handing out live
  arrays, so a concurrent write can no longer be frozen into another session's state file.
- Connection failures now carry the **cause chain** (`ECONNREFUSED`, `ENOTFOUND`, certificate
  errors…) instead of a bare `fetch failed`.
- Opening a server that is still `connecting` reports "try again in a moment" rather than
  "not enabled".
- An MCP server returning **empty content** yields an explicit placeholder instead of a blank result.
- `tools/list_changed` pins `autoRefresh`/`debounceMs` explicitly, and re-fetches (loudly) when the
  SDK hands back no list instead of doing nothing silently.
- Publication hygiene: `docs/implementation.md` and `docs/open-questions.md` are no longer shipped,
  and the two shipped docs were scrubbed of host names, user names and internal paths.
- `AGENTS.md` added.

## 0.7.0 — 2026-10-06

Preset visibility, and the enabling instructions that make it work.

- The plugin is mounted **once, globally** — its MCP connections are shared, as designed — and hides
  its three tools from excluded presets with `ctx.tools.restrict` **inside that agent's scope**.
  Configure with `config.excludePresets` (default `['minimal']`, `[]` excludes none).
- The preset is read from the `agentPreset` **session projection**, not the session header: the header
  is written at session creation and is not updated when the preset changes afterwards.
- `cordis.patch.yml` and the docs now say plainly: enable the row at the profile level, and do **not**
  put it in a preset's `plugins` list.

## 0.6.0 — 2026-10-06

New-session defaults.

- `<DSH_HOME>/dsh-mcp-switch/defaults.json` holds the set that sessions **without their own state**
  start from. Touching a session's switches freezes its choice, after which the defaults no longer
  affect it.
- The settings section shows the defaults' cost in **bytes**. Deliberately no token estimate: token
  counts vary too much across models and languages for a conversion factor to be honest.
- The byte figure is measured with the same shape as
  [`docs/measurements.md`](docs/measurements.md) — `{name, description, parameters}` — and was
  calibrated against a live context7 server (4,588 B measured vs 4,581 B recorded, the difference
  being upstream version drift).
- Servers whose size cannot be measured (not connected) are counted separately and reported as such.

## 0.5.0 — 2026-10-06

A per-session switch entry point in the session header.

- Registers in `conversation.session.header.actions` at order 30, next to the subagent, preset and
  background-job entries, opening a dropdown of this session's servers. That slot is
  `scope: 'session'`, so the component receives `sessionId` directly — the settings page, being a
  global slot, had to guess it from `sessions.list`.
- Styles are ported from the official `dsh-client-ui-jobs` module and injected as a `data-plugin-css`
  style tag, since this plugin has no build step.
- `lab/client-static-smoke.mjs` added: it evaluates the browser half and asserts the slot
  registrations, the CSS↔class-name mapping, and i18n key completeness.

## 0.4.1 — 2026-10-06

Manual reconnect for a server whose connection dropped — the one recovery path that a locked switch
would otherwise not have. Includes a 30 s cooldown and single-flight protection.
