# dsh-mcp-switch

> 按会话开闭 MCP 服务器，工具面恒定 —— 用于 DeepSeek Harness。

**中文文档** | [English](README.md)

> **兼容性更新（0.10.2）**：支持 **dsh 0.3.0-rc.5** 与 `0.4.0-rc.*`；三个 peer 窗口现在接纳 0.4.0 rc 线。并包含 0.10.1 的安全更新（`@modelcontextprotocol/client` **2.3.1**）。

## 给 agent

如果你是被告知安装本插件的 agent，见 `AGENTS.md` —— 有明确步骤与常见问题。

## 解决问题

dsh 原生的 MCP 客户端把每台服务器的每个工具逐个注册进模型的工具表，于是所有 schema 都跟着每一次请求走。这笔开销按工具计、且是永久的，但绝大多数工具在一次会话中根本不会被调用。

## 本插件改动内容

把「逐个注册 MCP 工具」换成三个常量工具，按需取回所需信息。MCP 工具从不注册。

| 工具            |  字节 | 用途                                                |
| --------------- | ----: | --------------------------------------------------- |
| `mcp_servers` |   543 | 有哪些服务器、各自连接相位、本会话是否已接入        |
| `mcp_detail`  |   448 | 某台服务器的工具名列表，或某个工具的完整参数 schema |
| `mcp_call`    |   646 | 调用远端工具                                        |
| 合计            | 1,637 |                                                     |

|          | 工具表字节                                                 |
| -------- | ---------------------------------------------------------- |
| dsh 原生 | 每加一个工具就涨 —— 服务器描述的长短占大头，所以浮动很大 |
| 本插件   | 1,637，恒定 —— 配一台 MCP 服务器和配二十台，是同一个数   |

三个工具的声明里不含任何服务器名，所以增删 MCP 服务器不会改变工具表。这有两点好处：工具表字节不涨，且 provider 的前缀缓存永远不会失效。代价是参数 schema 改为按需取回，而非预载。

## 安装

```sh
npm pack
dsh plugin --profile <profile> add ./dsh-mcp-switch-<version>.tgz
# 或直接从 npm 安装：
dsh plugin --profile <profile> add dsh-mcp-switch
```

装上后默认不启用：插件把自己的行声明为 `disabled: true`，所以在显式打开之前都不会挂载。

## 启用

在 profile 的 `cordis.patch.yml` 里，在 profile 层启用它：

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
          Authorization: Bearer <token>        # 字面值，dsh 不在此展开 ${VAR}
    # 哪些预设不该看到本插件的工具。默认 ['minimal']。
    excludePresets: ['minimal']
```

按 id 定位的补丁会整段替换条目，所以 `name` 与 `disabled` 都要重述。

> ⚠️ 不要把这一行放进 `preset-*` 的 `plugins` 列表里。预设里的行是每个预设各起一份实例：N 个预设就是 N 套 MCP 子进程、N 次注册同一个浏览器路由、N 份互不可见的开关缓存。预设隔离由插件自己按 `excludePresets` 完成（见下）。

## 两个开关入口

| 位置                                       | 控制什么                 |
| ------------------------------------------ | ------------------------ |
| 设置 → 通用 → 「MCP 服务器默认连接状态」 | 新会话默认接入哪些服务器 |
| 会话头部 → `MCP n/m` 下拉               | 本会话是否接入各服务器   |

在某个会话里动过开关，就把选择固化进那个会话自己的状态文件；此后改默认不再影响它。

默认非空时，设置页按字节显示这份默认给每个新会话加了多少工具声明。

## Headless 与其他无界面形态

`dsh headless` 没有 web 服务器，也没有设置页。能写“新会话默认”的入口只有 web 设置页。请在 profile patch 里声明：

```yaml
- id: dsh-mcp-switch
  config:
    defaults: [context7]      # 新会话默认接入哪些
    servers: [ ... ]          # 存在哪些服务器
```

- `config.defaults` 优先于设置页写出的默认文件。两者同时存在时插件在挂载时告警一次，
  并且 `mcp_servers` 会报 `defaultsSource`（`config` / `store` / `none`）与
  `defaultsOverridden` —— 模型能直接看出默认配置来源。
- 单轮任务也无需额外操作：`dsh --profile headless --patch ./once.yml "任务"`。
- `config.readyWaitMs`（默认 30 秒，`0` 关闭）让 `mcp_call` / `mcp_detail` 在服务器还处于
  `connecting` 时等待，而非回复“不知道有哪些工具”—— 一次性 run 没有第二次机会。
  等待可被工具的 signal 中止、服务器一落定就返回、对未启用的服务器不等待，对 `mcp_servers` 也永不等待。

## 预设可见性

dsh 按 agent 预设组合一个会话的工具。注册在 profile（全局）层的工具会被每一个预设继承，包括 `minimal`，所以全局挂载的插件会把工具漏进极简会话。

本插件全局只挂一份（这样它的 MCP 连接是共享的，符合设计），再用 `ctx.tools.restrict` 在那个 agent 的 scope 里把三个工具从被排除的预设中摘掉。可见性解析发生在呈现之前，所以那些预设的请求里连这三个工具的字节都不带。

改 `config.excludePresets` 即可调整排除哪些预设（`[]` 表示一个都不排除）。它读的是 `agentPreset` 会话投影，不是会话 header。会话创建之后再改选预设时，header 不会更新。

## 注意事项

- 开关是会话级且持久化的。状态在 `<DSH_HOME>/dsh-mcp-switch/sessions/<sessionId>.json`（0600、原子写）；新会话默认在 `<DSH_HOME>/dsh-mcp-switch/defaults.json`。
- 子代理继承父会话（沿 `parentSession` 上溯）。子代理自己若有状态文件，则覆盖继承。
- 一台服务器失败不会拖垮任何东西。失败服务器的开关被锁定，旁边出现重试按钮，作为远程 MCP 网络恢复后的回路。
- `connecting` 不锁开关。服务器还没起来时也可以先预设意图。
- MCP 的 `isError` 抛成工具错误，服务器原文透传，保留模型据此纠正所需的全部信息。
- 不展开 credential 模板。config.servers 不是模板面：任何 transport 字段（`command`、`args[i]`、`env` 值、`cwd`、`url`、`headers` 值）出现官方 credential 模板前缀（例如 ${credential:NAME}），该服务器在挂载时被拒绝，插件其余部分照常运行。`note` 与 `env`/`headers` 的 key 不是 credential 使用面，按字面保留。请把具体值写进该条目的 env/headers，或改用从凭据存储解析的插件。名字含 KEY/PASSWORD/SECRET/TOKEN 的继承环境变量会被过滤；显式 env 条目仍然生效。
- mcpManager 同名只警告一次。如果 dsh 的 mcpManager 列出与 config.servers 同名的服务器，插件只记一条 warning；不改配置，也不改工具输出。
- dsh 0.3.0 自带的 MCP 能力与本插件分离。宿主的 `mcpManager`、官方连接器（Linear、Notion、腾讯文档、飞书、企业微信、腾讯会议、钉钉）、从 Codex / Claude Code 导入 MCP 服务器，以及 `cua-mcp` profile 各有自己的服务器清单与工具面；它们不替换 `config.servers`，同名服务器只会触发上面那条 warning。
- 任何一台 MCP 连不上，都不会妨碍 dsh 启动。
- 三个工具使用全局名：与注册同名全局工具的插件不共存——宿主拒绝重复注册，两者必有一方激活失败。

## 界面

界面（设置 → 通用 → 「MCP 服务器默认连接状态」，以及会话头部的 `MCP n/m` 下拉）中英双语，跟随宿主语言设置。

## 兼容性

**0.10.2** 出荷产物在 **dsh 0.4.0-rc.1**（Node 24.24.0）上做过完整验证：全新 profile 里从 tarball 安装、import、`--dump-config` 组合检查（exit 0、stderr 干净）、运行中 web 实例上的 `/mcp-switch/state` 探针（无浏览器会话 401，带 token 铸造的 cookie 200 `ok:true`）、浏览器客户端图（最小 web profile 97 个客户端插件模块，含本插件，全部 200）。18 个套件与 `verify:gate` 从发布提交的源码树跑过（其 `lib/**` 与 tarball 逐字节相同）；六行宿主均以 Node 24.24.0 通过：**0.4.0-rc.1**、**0.3.0-rc.5**、**0.3.0-rc.4**、**0.2.2-rc.1**、**0.2.1-rc.2**、**0.2.0-rc.2**。打包 profile 使用本插件声明的 `@modelcontextprotocol/client` 2.3.1；lab 行解析宿主树里的副本：0.2.0-rc.2 为 2.0.0，其余五行为 2.2.0。

支持范围只含 rc 窗口：**0.2.0-rc.2**、**0.2.1-rc.1–rc.5**、**0.2.2-rc.1–rc.5**、**0.3.0-rc.1–rc.5**、`0.4.0-rc.*`（rc.1 起）。alpha 线（含 `0.3.0-alpha.1`、`0.4.0-alpha.1–alpha.3`）、尚未适配的 `0.2.3` 线、`0.5.0` 及以后一律拒绝——被拒绝的宿主跳过本插件，而不是半挂载。`dsh plugin allow-version` 豁免不支持：它会挂载未验证的组合。

逐行口径：

- **0.4.0-rc.1** —— 0.10.2 发布物，上面的全部检查（含 mock live 与 mock-model e2e）。
- 后续 `0.4.0-rc.*` —— 同一 peer 窗口接纳；未逐版本实测。
- **0.3.0-rc.5** —— gate + 18 套件 + mock live；未单独从发布 tarball 安装。
- **0.3.0-rc.4** —— gate + 18 套件 + mock live（0.10.0 发布物在此做过完整验证）；未单独从 0.10.2 tarball 安装。
- **0.3.0-rc.1–rc.3** —— 门禁按同一 rc 窗口接受；未逐版本实测。
- **0.2.2-rc.5** —— 0.9.0 发布物在此做过完整验证；0.10.2 套件改在 rc.1 跑。
- **0.2.2-rc.1–rc.4** —— rc.1 通过 0.10.2 gate + 18 套件 + mock live；rc.2–rc.4 在该线更早的产物上实测过（当时套件集是 16 个）。
- **0.2.1-rc.2** —— gate + 18 套件 + mock live（0.9.0 与 0.10.2）；rc.1、rc.3–rc.5 被门禁接受，但未逐版本实测。
- **0.2.0-rc.2** —— gate + 18 套件 + mock live（0.9.0 与 0.10.2），代表 0.2.0 线。

真实模型与 live 验证使用 mock live 套件和 mock-model e2e：`npm run test:mock-live` 在六行宿主上通过（18 个 hermetic 套件 + 2 个 live 套件，驱动本地 context7 形状 MCP mock），`npm run test:mock-model` 在 0.4.0-rc.1 上通过（真实 SDK agent loop + scripted mock LLM adapter）；未调用真实模型或外部 context7 服务器。

## 文档

| 文件                     | 内容                                                       |
| ------------------------ | ---------------------------------------------------------- |
| `docs/design.md`       | 设计与取舍：工具面形态、状态模型、错误契约、前缀稳定性论证 |
| `docs/measurements.md` | 支撑数据：全部实测原始数字，含被证伪的建议及其证据         |

## 许可证

MIT
