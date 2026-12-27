# AGENTS.md — installing dsh-mcp-switch

Instructions for an AI agent asked to install or enable this plugin in a DeepSeek Harness (dsh) deployment.
Written to be followed mechanically. If a step fails, stop and report — do not improvise around it.

## 0. Preconditions

```sh
dsh --version      # expect one of: 0.2.0-rc.2, 0.2.1-rc.1..rc.5, 0.2.2-rc.1..rc.5, 0.3.0-rc.1..rc.5, 0.4.0-rc.*;
                   # alpha lines, 0.2.3, and 0.5.0+ are refused
                   # (the README's Compatibility section states which rows were actually exercised)
node --version     # expect >= 20; use Node 24.22.3+ (or >=26.13.1) for the 0.3.0 and 0.4.0 lines;
                   # 0.2.2 needs Node 24.9+
```

Then find the target profile. Profiles live at `<DSH_HOME>/profiles/<name>/` (usually `~/.dsh/profiles/`).
Ask the user which profile if it is not obvious; do not guess between several.

## 1. Install the package

```sh
dsh plugin --profile <profile> add dsh-mcp-switch          # from npm
# or, from a local tarball:
dsh plugin --profile <profile> add ./dsh-mcp-switch-<version>.tgz
```

**This does not enable the plugin.** Its row is declared `disabled: true` on purpose.

Verify the install landed:

```sh
cat <DSH_HOME>/profiles/<profile>/package.json
```

Expect `dsh-mcp-switch` in both `dependencies` and `dsh.profile.bundles`. If it is in `dependencies` but **not** in `bundles`, the install half-failed — remove and add it again.

Confirm the **version**, not just the presence. pnpm will not resolve a release that is less than
**24 hours** old (its default `minimumReleaseAge` supply-chain gate), so a bare `add` silently
installs an older release than the one on the registry:

```sh
npm view dsh-mcp-switch version
node -p "require('<DSH_HOME>/profiles/<profile>/node_modules/dsh-mcp-switch/package.json').version"
```

Name the version to install the newest release (or to pin one):
`dsh plugin --profile <profile> add dsh-mcp-switch@<version>`. A version added to the profile's
`minimumReleaseAgeExclude` is exempt as well. `pnpm up` — with or without `--latest` — reports
"Already up to date" and changes nothing.

## 2. Enable it

Append this entry to `<DSH_HOME>/profiles/<profile>/cordis.patch.yml` (a top-level YAML array):

```yaml
- id: dsh-mcp-switch
  name: 'dsh-mcp-switch'
  disabled: false
  config:
    servers:
      - name: <server-name>
        transport: stdio
        command: npx
        args: ['-y', '<mcp-package>@latest']
```

Rules that are easy to get wrong:

- An id-targeted patch **replaces the whole entry**, so `name` and `disabled` must be restated.
- One entry per plugin id. If a `dsh-mcp-switch` entry already exists, edit it instead of appending a second one.
- `config.servers` is this plugin's own list. It is **independent** of any ```deepseek-ai/dsh-mcp-client` rows in the same file; both may exist and both will run.
- `config.servers` is **not a template surface**. Any transport field (`command`, `args[i]`, `env` values, `cwd`, `url`, `headers` values) containing the official credential-template prefix (for example, ${credential:NAME}) rejects that server at mount; the `note` and the `env`/`headers` keys are not credential surfaces and stay literal. Put the concrete value in that entry's `env`/`headers`, or use a plugin that resolves credentials from a store. Inherited environment variables whose names match `KEY`/`PASSWORD`/`SECRET`/`TOKEN` are filtered; explicit `env` entries still apply.

## 3. Verify it mounted

Restart dsh, then check:

```sh
# 1. the composition resolves (no YAML/patch errors)
dsh --profile <profile> --dump-config | grep -A3 'id: dsh-mcp-switch'

# 2. the plugin actually imported (look for this exact failure marker)
grep -c 'failed to import' <dsh web log>
```

If dsh has a web UI, the plugin adds a section named **"MCP server defaults"** under Settings → General.

## 4. What "working" looks like

- The three tools `mcp_servers`, `mcp_detail`, `mcp_call` are in the model's tool table.
- In a **minimal** preset session they are **absent**. That is correct, not a bug — see below.

## 5. Headless and CI (no web UI)

`dsh headless "task"` has no web server and no settings page, so nothing can write the new-session
default: every run ends at `MCP server "x" is not enabled in this session`. Declare it in the
profile patch instead:

```yaml
- id: dsh-mcp-switch
  name: 'dsh-mcp-switch'
  disabled: false
  config:
    defaults: [context7]      # what a new session attaches; wins over defaults.json
    servers: [ ... ]
```

For one run only, keep the profile clean and use the launcher's own overlay:
`dsh --profile headless --patch ./once.yml "run the tests"`.

Check `mcp_servers` for `defaultsSource` (`config` / `store` / `none`) before concluding that a
server is "not configured"; when a default file is also present the plugin says so at mount.
`config.readyWaitMs` (default 30000, `0` disables) waits out a server that is still `connecting`
on the first call, which is the normal case in a one-shot run.
## Pitfalls — verified the hard way

**Do NOT put the plugin row inside a `preset-*` entry's `plugins` list.**
Rows inside a preset are instantiated **once per preset**. With N presets you get N sets of MCP child
processes, N attempts to register the same browser route (all but one silently dropped), and N mutually
invisible switch caches. Measured: putting it in two presets turned one MCP server into two child processes.

**Preset isolation is the plugin's job, not the patch's.** It keeps a single global mount and hides its
tools per agent scope. Configure which presets are excluded via `config.excludePresets` (default
`['minimal']`). Do not try to achieve this by moving the row.

**Minimal-preset sessions legitimately do not see the tools.** If the user reports "the MCP tools are
missing in minimal mode", that is the designed behaviour. Confirm `excludePresets` does not list the
preset they actually care about.

**mcpManager overlap is a warning, not a merge.** If `mcpManager` lists a server with the same name as `config.servers`, the plugin warns once; it keeps its own connections and the tools output is unchanged.

**Enabling it globally is the intended configuration.** `disabled: false` at profile level is correct.

## Uninstall

```sh
dsh plugin --profile <profile> remove dsh-mcp-switch
```

Also delete the `dsh-mcp-switch` entry from `cordis.patch.yml`. Session state files under
`<DSH_HOME>/dsh-mcp-switch/` are left behind on purpose; delete them manually if you want a clean slate.
