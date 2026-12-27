# dsh-mcp-switch

> Per-session MCP server switching with a constant tool surface — for DeepSeek Harness.

**English** | [中文文档](README_zh.md)

> **Compatibility (0.10.2):** adds **dsh 0.3.0-rc.5** and `0.4.0-rc.*` support; the three peer
> windows now admit the 0.4.0 rc line. Includes the 0.10.1 security refresh
> (`@modelcontextprotocol/client` **2.3.1**).

## For agents

If you are an agent asked to install this plugin, see `AGENTS.md` — exact steps and pitfalls.

## The problem

dsh's built-in MCP client registers every tool of every server into the model's tool table, so
every schema rides along on every request. The cost is per-tool and permanent, and most of those
tools are never called in a given session.

## What this plugin changes

It replaces "register every MCP tool" with three constant tools that fetch what they need on
demand. MCP tools are never registered.

| Tool | Bytes | Purpose |
|---|---:|---|
| `mcp_servers` | 543 | Which servers exist, their connection phase, and whether this session has them switched on |
| `mcp_detail` | 448 | One server's tool names, or one tool's full argument schema |
| `mcp_call` | 646 | Call a remote tool |
| total | 1,637 | |

| | Tool-table bytes |
|---|---|
| dsh native | grows with every tool you add — the server's description length dominates, so the spread is wide |
| this plugin | 1,637, constant — the same whether you configure one MCP server or twenty |

The three declarations contain no server names, so the tool table does not change when you add or
remove an MCP server. That buys two things: the tool-table bytes stay flat, and the provider's
prompt-prefix cache is never invalidated. The trade is that argument schemas are fetched on demand
instead of being pre-loaded.

## Install

```sh
npm pack
dsh plugin --profile <profile> add ./dsh-mcp-switch-<version>.tgz
# or, straight from npm:
dsh plugin --profile <profile> add dsh-mcp-switch
```

Installing does not enable it: the plugin declares its row with `disabled: true`, so it stays
unmounted until you switch it on.

## Enable

In the profile's `cordis.patch.yml`, enable it at the profile level:

```yaml
- id: dsh-mcp-switch
  name: 'dsh-mcp-switch'
  disabled: false
  config:
    servers:
      - name: context7
        transport: stdio
        command: npx
        args: ['-y', '@upstash/context7-mcp@latest']
      - name: remote-docs
        transport: streamable-http
        url: https://example.com/mcp
        headers:
          Authorization: Bearer <token>        # literal; dsh does not expand ${VAR} here
    # Which presets should not see this plugin's tools. Defaults to ['minimal'].
    excludePresets: ['minimal']
```

An id-targeted patch replaces the whole entry, so `name` and `disabled` must be restated.

> ⚠️ Do not put this row inside a `preset-*` entry's `plugins` list. Rows inside a preset are
> instantiated once per preset: N presets means N sets of MCP child processes, N registrations of
> the same browser route, and N mutually invisible switch caches. Preset isolation is handled by
> the plugin itself via `excludePresets` (see below).

## Two switch entry points

| Where | What it controls |
|---|---|
| Settings → General → "MCP server defaults" | Which servers new sessions attach by default |
| Session header → the `MCP n/m` dropdown | Whether this session attaches each server |

Switching a session freezes the choice into that session's own state file; changing the defaults
afterwards no longer affects it.

When the defaults are non-empty, the settings section shows, in bytes, how many tool declarations
that default adds to every new session.

## Headless and other UI-less surfaces

`dsh headless` has no web server and no settings page. The only writer of the new-session default
is the web settings page. Declare it in the profile patch instead:

```yaml
- id: dsh-mcp-switch
  config:
    defaults: [context7]      # what a new session attaches
    servers: [ ... ]          # what exists
```

- `config.defaults` wins over the default file the settings page writes. When both exist the
  plugin warns once at mount, and `mcp_servers` reports `defaultsSource` (`config` / `store` /
  `none`) plus `defaultsOverridden`, so a model can tell where the default came from.
- A single run needs nothing extra: `dsh --profile headless --patch ./once.yml "task"`.
- `config.readyWaitMs` (default 30 s, `0` disables) makes `mcp_call` and `mcp_detail` wait out a
  server that is still `connecting` instead of answering "no tools known" — a one-shot run has no
  second chance. The wait is cancelled by the tool's signal, returns the moment the server settles,
  never applies to a server the session has not enabled, and never applies to `mcp_servers`.

## Preset visibility

dsh composes a session's tools from its agent preset. Tools registered at the profile (global)
level are inherited by every preset, including `minimal` — so a globally mounted plugin would
leak its tools into minimal sessions.

This plugin stays mounted once, globally (so its MCP connections are shared, as designed) and
hides its three tools from excluded presets using `ctx.tools.restrict` inside that agent's scope.
Because visibility is resolved before presentation, those tools' bytes do not enter those presets'
requests at all.

Set `config.excludePresets` to change which presets are excluded (`[]` excludes none). It reads
the `agentPreset` session projection, not the session header — the header is not updated when a
preset is changed after session creation.

## Worth knowing

- Switches are per session and persisted. State lives at
  `<DSH_HOME>/dsh-mcp-switch/sessions/<sessionId>.json` (0600, atomic writes); the new-session
  default lives at `<DSH_HOME>/dsh-mcp-switch/defaults.json`.
- Subagents inherit from their parent session (walking `parentSession` up the chain). A subagent
  with its own state file wins over inheritance.
- A server that fails does not break anything. Its switch is locked and a Retry button appears
  next to it — the way back for a remote MCP server whose network dropped.
- `connecting` does not lock the switch. You can set intent before a server is up.
- MCP `isError` is raised as a tool error, with the server's text passed through verbatim, so the
  model gets exactly what it needs to correct itself.
- Credential templates are not expanded. `config.servers` is not a template surface: any
  transport field (`command`, `args[i]`, `env` values, `cwd`, `url`, `headers` values) containing
  the official credential-template prefix (for example, ${credential:NAME}) rejects that server at
  mount, and the rest of the plugin keeps running. The `note` and the `env`/`headers` keys are not
  credential surfaces and stay literal. Put the concrete value in that entry's env/headers, or use
  a plugin that resolves credentials from a store. Inherited environment variables whose names
  match KEY/PASSWORD/SECRET/TOKEN are filtered; explicit env entries still apply.
- mcpManager overlap warns once. If dsh's mcpManager lists a server with the same name as
  `config.servers`, the plugin logs one warning; it does not change the configuration or the tools
  output.
- dsh 0.3.0's own MCP work is separate. The host's `mcpManager`, the official connectors (Linear,
  Notion, Tencent Docs, Feishu, WeCom, Tencent Meeting, DingTalk), Codex / Claude Code import, and
  the `cua-mcp` profile keep their own server lists and tool surfaces; they do not replace
  `config.servers`, and only same-name servers trigger the warning above.
- A failing MCP server never prevents dsh from starting.
- The three tool names are global: a plugin that registers the same global tool name cannot
  coexist — the host rejects the duplicate registration, so one of the two fails to activate.

## User interface

The UI (Settings → General → "MCP server defaults", and the `MCP n/m` dropdown in the session
header) is bilingual, following the host's locale.

## Compatibility

The packed **0.10.2** release is verified against **dsh 0.4.0-rc.1** (Node 24.24.0): install from
the tarball in a fresh profile, import, a `--dump-config` composition check (exit 0, clean
stderr), a live `/mcp-switch/state` probe against a running web instance (401 without a browser
session, 200 `ok:true` with the token-minted cookie), and the browser client graph (97 client
plugin modules in a minimal web profile, this plugin included, all served 200). The 18 hermetic
suites and `verify:gate` pass from the release commit's source tree (its `lib/**` is byte-identical
to the tarball's) on six host rows — **0.4.0-rc.1**, **0.3.0-rc.5**, **0.3.0-rc.4**,
**0.2.2-rc.1**, **0.2.1-rc.2**, **0.2.0-rc.2** — each on Node 24.24.0. The packed profile
carries this plugin's declared `@modelcontextprotocol/client` 2.3.1; the lab rows resolve the host
tree's copy: 2.0.0 on 0.2.0-rc.2 and 2.2.0 on the other five.

Supported hosts are the rc windows only: **0.2.0-rc.2**, **0.2.1-rc.1–rc.5**, **0.2.2-rc.1–rc.5**,
**0.3.0-rc.1–rc.5**, `0.4.0-rc.*` (rc.1 and later). Alpha lines (including `0.3.0-alpha.1` and
`0.4.0-alpha.1–alpha.3`), the unadapted `0.2.3` line, and the `0.5.0` line and later are refused —
a refused host skips the plugin rather than mounting it partially. `dsh plugin allow-version`
exemptions are not supported: they would mount an untested combination.

Row by row:

- **0.4.0-rc.1** — the packed 0.10.2 release; all of the checks above, including mock live and the
  mock-model e2e.
- Later `0.4.0-rc.*` versions — admitted by the same peer window; not individually run.
- **0.3.0-rc.5** — gate + the 18 suites + mock live; not separately installed from the packed tarball.
- **0.3.0-rc.4** — gate + the 18 suites + mock live (the 0.10.0 packed release was fully verified here); not
  separately installed from the 0.10.2 tarball.
- **0.3.0-rc.1–rc.3** — admitted by the gate (same rc window); not individually run.
- **0.2.2-rc.5** — the 0.9.0 packed release was fully verified here; the 0.10.2 suites ran on rc.1.
- **0.2.2-rc.1–rc.4** — rc.1 passed the 0.10.2 gate + 18 suites + mock live; rc.2–rc.4 were exercised on an
  earlier artifact (its suite set was 16 then).
- **0.2.1-rc.2** — gate + the 18 suites + mock live (0.9.0 and 0.10.2); rc.1 and rc.3–rc.5 are admitted by the
  gate but were not individually run.
- **0.2.0-rc.2** — gate + the 18 suites + mock live (0.9.0 and 0.10.2); it represents the 0.2.0 line.

Real-model and live verification use the mock live suites and mock-model e2e: `npm run test:mock-live`
passes on all six host rows (18 hermetic suites + the two live suites against a local
context7-shaped MCP mock), and `npm run test:mock-model` passes on 0.4.0-rc.1 (the real SDK agent
loop with a scripted mock LLM adapter). No real model or external context7 server was called.

## Documentation

| File | Contents |
|---|---|
| `docs/design.md` | Design and rationale: tool-surface shape, state model, error contract, prefix-stability argument |
| `docs/measurements.md` | Supporting numbers — raw measurements, including disproven ideas and their evidence |

## License

MIT
