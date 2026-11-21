# Magpie 接入 Open Science 调研报告

- 调研日期：2026-11-21
- 结论：**可以接入，推荐把 Magpie 当作 Open Science bundled OpenCode 的自定义 OpenAI-compatible provider；不需要修改 Open Science 的 agent/工具代码。** 需要在配置层增加一个 provider（base URL 指向 Magpie gateway），并处理 Magpie gateway key、模型清单映射和运行时生效时机。Open Science 自己的模型目录下载器不会自动发现 Magpie 私有模型；若要把 Magpie 的插件能力也纳入 Open Science，则还需要额外的 OpenCode/Magpie plugin host 适配，不能把它等同于 Open Science 的 MCP/Skill 扩展。

> 本报告只使用两个项目及其一手仓库/文档/源码；外部链接仅用于两个项目明确引用的协议或依赖。源码定位采用仓库路径、符号或文档锚点，分支以官方当前默认分支为准。

## 1. Magpie 的模型代理能力

### 1.1 暴露方式与协议

Magpie 在本机启动 gateway，默认地址 `http://127.0.0.1:3425`。README 的 “How it fits together” 明确说明 gateway 同时接受 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 和 Gemini，并负责翻译、流式输出、tool calls 和 reasoning；README 的 “Anything else that takes a base URL” 示例给出了：

```text
OPENAI_BASE_URL=http://127.0.0.1:3425/v1
ANTHROPIC_BASE_URL=http://127.0.0.1:3425
GOOGLE_GEMINI_BASE_URL=http://127.0.0.1:3425
```

来源：Magpie `README.md` 的 “Supported agents” 和 “How it fits together”；官方 URL：<https://github.com/yetone/magpie/blob/main/README.md#how-it-fits-together>。

Reference 进一步规定模型采用 `provider/model` 命名，所有 agent 通过 gateway 访问，供应商 key/URL 不需要写入 agent；自定义 provider 可提供 OpenAI-compatible `url=`、Anthropic-compatible `anthropic=`、独立 Responses endpoint `responses=`、`catalog=` 与 `models=`。来源：Magpie `docs/reference.md` “Providers and the gateway”（源码锚点 `## Providers and the gateway`，约第 355 行）；官方 URL：<https://github.com/yetone/magpie/blob/main/docs/reference.md#providers-and-the-gateway>。

因此 Open Science 最小连接形态是：

```text
Open Science UI/SDK
  -> bundled isolated OpenCode sidecar
  -> OpenAI-compatible provider
  -> http://127.0.0.1:3425/v1
  -> Magpie routing/provider/plugin
  -> upstream model
```

### 1.2 认证与网络边界

Magpie 的同机 gateway 示例使用 `Authorization: Bearer magpie`（例如插件文档中的 `GET /v1/magpie/accounts` 示例）；共享到其他机器时，官方 reference 要求使用 gateway key，并以 `Authorization: Bearer <key>` 访问。来源：Magpie plugin docs `#pin`（`X-Magpie-Account`）和 reference 的 Remote magpie 段落；官方 URL：<https://usemagpie.ai/docs/plugins#pin>、<https://github.com/yetone/magpie/blob/main/docs/reference.md#providers-and-the-gateway>。

认证注意事项：

- 同机接入可使用本机 Magpie gateway key（文档示例使用 `magpie`），但生产实现应从 Magpie 的实际 sharing/gateway 设置读取 key，而不是硬编码。
- 远程接入必须把 gateway key 放在 OpenCode provider 的 API key/header 中；该 key 是 Magpie gateway 的 key，不是上游供应商 key。
- Open Science README 的 headless 配置说明称 API key 保存在本机、不会通过其 remote gateway 传输；接入 Magpie 后，上游供应商 key 仍由 Magpie 持有，Open Science 只需要 Magpie gateway credential。来源：Open Science `README.md` “Headless & CLI (`osd`)”；<https://github.com/ai4s-research/open-science/blob/master/README.md#headless--cli-osd>。

### 1.3 Magpie 插件/扩展机制

Magpie 的插件包可以同时声明不同扩展面，不能把它们统称为 HTTP middleware：

1. **Provider/auth plugin**：npm 包、git 仓库或本地目录；由 Bun 在一个 plugin host 中加载。入口为 OpenCode v1 plugin shape 的异步函数，返回 `config`、`auth`、`provider`、`chat.headers` 等 hooks。`config` 声明 provider/models；`auth` 声明 API key/OAuth、`loader.fetch`；`provider.models` 可按账户动态列模型；Magpie 自有 `usage`、`refresh`、`checkin` 等 hooks。
2. **Agent plugin**：通过 `package.json` 的 `magpie.agent` 或 `*.agent.js/.mjs` 声明外部 Agent。descriptor 的 `config`、`model`、`format` 等字段描述目标应用配置，`connect(input)` 接收 Magpie 注入的 `gateway`、所选 `model`、`models`、`agent` 等字段，并返回要写入的字段值。其模型选择和恢复由 Magpie 的 Agent wiring 负责；这不是 provider plugin 的 hook。
3. **Gateway middleware/tools/pages**：分别运行在网关请求链、Magpie 工具 MCP 服务或插件页面中；它们不会自动成为 Open Science 的 MCP/Skill，也不能据此推导 Open Science 配置写入能力。

来源：Magpie 官方插件文档的 “Agent plugins”/“How magpie runs plugins”/“The function”/“What a plugin is given”/“Gateway request hooks”；官方 URL：<https://usemagpie.ai/docs/zh/plugins>。

插件协议关键细节：

- provider 模型最终以 `<provider-id>/<model>` 暴露；Magpie gateway 已将客户端请求翻译成模型实际使用的 API。provider plugin 的 `loader.fetch` 收到完整 URL、方法、headers、JSON body 和 abort signal，并返回原始 `Response`，流式响应逐 chunk 回传。
- Agent 的 `connect` 输入不是 provider plugin 的输入，也不是一个由本项目自定义的通用 `gateway/model/models` 接口；必须按目标 Magpie 版本的 Agent 文档、类型和 fixture 锁定。官方当前文档列出的输入包含 gateway、model、models、decisionModels 和 agent。
- provider plugin 的账号、quota、failover、routing 是 Magpie 责任；Open Science 看到的是 Agent adapter 写入的 provider/model 及 OpenCode 的调用结果。


## 2. Open Science 的 agent、模型与扩展点

### 2.1 Agent 架构

Open Science 是 Tauri 2 + React/TypeScript/Vite 桌面壳，runtime 是隔离、随应用启动的 bundled OpenCode sidecar。README 的 “Model-agnostic runtime” 明确说 UI 通过 `packages/sdk` 连接 pinned OpenCode sidecar；`osd-core::runtime` 明确把 sidecar 放在 app-private data directory 下的 `runtime` 子目录，并设置独立的 `xdg-config`/`xdg-data`。`osd server` 复用相同的 `Env`/runtime 逻辑，但可通过 `--state-dir` 或 `OSD_STATE_DIR` 改变 data directory；因此 Desktop 与 server 的根目录不能由适配器只凭平台路径猜测。来源：Open Science `README.md` “What it does”、`crates/osd-core/src/env.rs` 的 `Env::headless`/`IDENTIFIER`、`crates/osd-core/src/runtime.rs` 的 `runtime_root`/`xdg_config_home`；官方 URL：<https://github.com/ai4s-research/open-science/blob/master/crates/osd-core/src/env.rs>、<https://github.com/ai4s-research/open-science/blob/master/crates/osd-core/src/runtime.rs>。

`apps/desktop/src-tauri/src/runtime.rs` 是桌面对 `osd_core::runtime` 的壳，暴露 `start_runtime`、`restart_runtime`、`stop_runtime`、`read_opencode_config`、`patch_opencode_config`、`configure_opencode` 等命令。适配器只能把这些源码事实作为兼容性依据，不能假设 Magpie 可以调用 Tauri 命令或 Open Science 的私有 API。
`packages/sdk/src/OpenCodeClient.ts` 对 OpenCode 2 的 HTTP + SSE `/api/*` 做协议翻译；其中 `CustomProviderModel` 的字段是 UI/runtime 可表达的模型元数据，不是 Magpie `connect` 输入的标准定义。来源：<https://github.com/ai4s-research/open-science/blob/master/packages/sdk/src/OpenCodeClient.ts>。

### 2.2 模型调用抽象

Open Science 的模型调用不是自建 provider SDK，而是 OpenCode provider config/runtime：

- README 的 “Models” capability 写明支持 OpenCode provider catalog、OAuth/API-key flows、custom OpenAI-compatible endpoints 和 provider-specific options。
- `packages/sdk/src/OpenCodeClient.ts` 的 `CustomProviderModel` 定义自定义 endpoint 模型可表达的 `id`、`name`、`context`、cost、modalities、reasoning、variants；未知值应省略，不应伪造默认值。
- `crates/osd-core/src/opencode_config.rs` 的 `merge_config` 使用 `provider` 配置段、`options.apiKey`/`options.baseURL`，并在自定义 provider 有模型时写入 `models` 和 `npm`；当前默认兼容包是 `@ai-sdk/openai-compatible`。这比抽象地写“provider/model 字段”更接近目标 OpenCode 版本，但仍属于版本化实现细节。
- `crates/osd-core/src/model_catalog.rs` 的 `CATALOG_URL`、`refresh`、`apply` 下载/缓存 OpenCode 自己的模型目录，并在 sidecar 空闲时重启使其生效；它不是 Magpie `/v1/models` 的动态代理目录。

官方源码：<https://github.com/ai4s-research/open-science/blob/master/crates/osd-core/src/opencode_config.rs>、<https://github.com/ai4s-research/open-science/blob/master/crates/osd-core/src/model_catalog.rs>。

### 2.3 工具、插件和 agent 扩展点

Open Science 的扩展面主要是 **MCP servers + Skills**：

- `docs/CONNECT_YOUR_TOOLS.md` 规定任何工具均可作为 MCP server；local server 通过 stdio 命令启动，remote server 通过 HTTP/SSE URL 连接。配置入口是 Settings → MCP servers，并写入 bundled OpenCode config，支持 restart-free。
- Skill 是包含 `SKILL.md` 的目录，可从 Skills 页面通过 URL/Markdown 安装到 workspace `.opencode/skills/`；agent 遵循 skill instructions。
- README “Skills and connectors” 列出内置 AI4S skills、first-party core skills 和 one-click science MCP connectors。
- PRD 5.1.6 把 Skills page 定义为读取真实 OpenCode runtime 已加载的 skills/agents，而非硬编码目录；PRD 4.4 规定高风险操作经 approval flow。

来源：Open Science `docs/CONNECT_YOUR_TOOLS.md`（“Bring your own MCP server”, “Bring your own skill”）、`README.md` “Skills and connectors”、`docs/PRD.md` §4.4/§5.1.6；官方 URL：<https://github.com/ai4s-research/open-science/blob/master/docs/CONNECT_YOUR_TOOLS.md>、<https://github.com/ai4s-research/open-science/blob/master/docs/PRD.md>。

**边界**：Magpie provider/middleware plugin 运行在 Magpie 的 Bun host；Open Science 的 MCP/Skill 运行在 bundled OpenCode agent。二者都可扩展，但没有官方资料表明 Open Science 会直接发现、安装或托管 Magpie plugins。因此 Magpie plugin 不应作为 Open Science MCP server 直接假设可用。

## 3. 推荐连接方案

### 3.1 方案 A：Open Science -> Magpie gateway（推荐、低改动）
1. Agent descriptor 遵循目标 Magpie 版本的实际 `connect` 输入/输出/生命周期契约，消费该契约实际提供的 gateway、selected model、catalog 或 agent metadata；不要默认自行请求 `/v1/models`。
2. Open Science 的 OpenCode custom provider 使用当前目标源码确认的 `provider.<id>.options.baseURL`、`options.apiKey`、`npm` 和 `models` 形状；base URL 和 key 来自受支持的 Magpie descriptor contract，不能由适配器硬编码默认端口或字段名。
3. 通过 Agent descriptor 直接写目标文件，或在 descriptor 无法安全完成 runtime 发现、JSONC 解析和冲突保护时，把连接意图交给 Open Science companion adapter；后者再复用 Open Science 的配置边界。不要直接改用户全局 OpenCode 配置，因为 bundled sidecar 使用应用私有配置。
4. OpenCode 发出的请求由 Magpie 翻译/路由到实际 provider；tool calls 由 Open Science/OpenCode 继续处理，Magpie 只转发模型的 tool-call 数据。

可行性依据：Magpie Agent 文档明确向 `connect` 提供 gateway 和模型数据，Open Science 明确支持 custom OpenAI-compatible endpoints。来源同上两节。

### 3.2 方案 B：Open Science -> Magpie remote gateway

若 Magpie 运行在另一台机器：

- Magpie 开启 network sharing/remote gateway；
- Open Science provider base URL 使用 `http://<magpie-host>:3425/v1`；
- 在 API key/header 中使用 sharing key；
- 处理网络 ACL、TLS、断线、端口可达性和 Magpie server 生命周期。

Magpie 官方 reference 明确支持 Remote magpie，远端 agent 仍由各自机器 wiring，provider/routing/usage 来自共享 Magpie；请求保留客户端所说的 API。来源：`docs/reference.md` Remote magpie 段落；<https://github.com/yetone/magpie/blob/main/docs/reference.md#providers-and-the-gateway>。

### 3.3 方案 C：把 Magpie plugin 暴露成 Open Science 工具（仅当有需求）

这不是模型代理接入的必需步骤。若科研工作流必须直接调用 Magpie 的工具/页面/中间件能力，需要新增一个适配层：

- **Provider plugin**：通常不需要适配；让 Magpie plugin 在 Magpie 中注册 provider，Open Science 只使用其 gateway 模型。
- **Gateway middleware**：仍只在 Magpie gateway 请求链中生效；Open Science 无需知道它，但要记录其修改请求/响应的可审计性。
- **Magpie tool/plugin -> Open Science agent tool**：写一个 MCP server（stdio 或 remote HTTP/SSE），由它调用一个受控 Magpie endpoint/CLI；在 Open Science Settings 注册该 MCP server。必须重新设计认证、超时、权限和结果 schema，不能把 Bun plugin host 当作 MCP server。
- **共享模型目录**：最好让 OpenCode provider 以 Magpie `/v1/models` 为来源或用显式模型清单；Open Science 自己的 `models.opencode.ai` catalog refresh 不会自动知道 Magpie 私有 provider/routing group。

## 4. 需要的适配层与实现工作

### 必需

1. **Provider config adapter**：把 Magpie base URL、gateway key、模型列表写成 OpenCode custom provider；复用 Open Science 现有 `patch_opencode_config`/custom provider flow。
2. **Model ID adapter**：保留 Magpie 的 `provider/model` ID，或建立稳定 alias；不能只传上游裸 model id，否则 routing group 和 provider 选择会丢失。
3. **Lifecycle adapter**：Open Science `start_runtime` 只管理 bundled OpenCode；它不会根据已知官方源码自动启动 Magpie。因此需要用户先启动 Magpie，或另加一个明确的 Magpie process supervisor/health check（这属于新增功能）。
4. **Credential adapter**：Open Science 保存 Magpie gateway key；Magpie 保存 vendor/OAuth keys。禁止把 vendor key 复制到 Open Science workspace、provenance、logs 或 exports。
5. **Failure/stream mapping**：验证 OpenCode custom endpoint 对 Magpie 返回的 SSE、tool calls、reasoning、HTTP 401/429/5xx 的兼容；Magpie 文档说明这些能力已由 gateway 处理，但 Open Science 仍需把错误显示为可重试/可审计的 runtime event。

### 可选

- `GET /v1/models` 定期同步到 Open Science 的 custom provider model entries，并把 `context`/reasoning/modalities/pricing 映射到 `CustomProviderModel`。
- Magpie routing group 的 UI 映射：将 `group/<name>` 作为一个可选模型，但 Open Science 的 per-pane model selector 不应假设它是单一上游模型。
- Magpie account/quota 信息显示：调用 Magpie 的 quota/account API 需要额外权限和 UI；不要把账号 token 拉入 Open Science。
- MCP adapter：只有在希望 Open Science agent 显式调用 Magpie image/search/工具接口时才做。

## 5. 已知限制与风险

1. **双 runtime**：Open Science bundled OpenCode 与 Magpie plugin host 是两个独立进程/配置域；Open Science 的 Skills/MCP 不会自动加载 Magpie plugins，反之亦然。
2. **Magpie plugin hooks 的限制**：Magpie 文档明确不调用 provider plugin 的 `tool`、`event`、`chat.params` 等 hooks；工具循环仍由 client/agent 负责。不要依赖这些 hooks 修改 Open Science 工具行为。
3. **模型目录不一致**：Open Science 的 `model_catalog.rs` 下载 OpenCode catalog；Magpie 的真实 provider/routing model catalog 是 Magpie 自己管理的。需要显式同步或手工配置，尤其是 routing groups 和 plugin-only models。
4. **协议能力差异**：OpenAI-compatible 接入最稳妥，但 Magpie 的某些上游模型原生使用 Anthropic Messages/Gemini/Responses。Magpie 会翻译，但应验证图片、reasoning、tool schema、缓存字段和长流式响应；不能仅以 `/v1/models` 成功判断完整兼容。
5. **认证与暴露面**：`127.0.0.1` 只适合同机；开启网络分享/远程 Magpie 后必须使用 gateway key，并考虑 TLS/网络 ACL。Open Science remote access token 与 Magpie gateway key 是两套凭据，不能混用。
6. **生命周期/更新**：Magpie plugin host 在增删/更新/启停插件时重启；Open Science sidecar 在模型目录 apply 时也可能重启。并行重启可能中断请求，需在 UI 标示 runtime 状态并避免对运行中的 turn 做盲目重试。
7. **审计边界**：Open Science provenance 能记录 agent/tool/artifact，但 Magpie 的路由、账号 failover、middleware 改写发生在外部 gateway；若研究可重复性要求完整记录，应保存 Magpie provider/model/group、gateway 版本、插件版本和请求元数据（不含 secrets）。
8. **上游许可与账户政策**：Magpie 只是代理/路由层；各供应商订阅、OAuth、quota 和使用政策仍适用。该结论不代表任何供应商授权可被转发或共享。

## 6. 最终判断

**技术上可行，且推荐先做配置级集成而非代码级集成**：Open Science 已有 OpenCode custom OpenAI-compatible endpoint 抽象，Magpie 已有本地/远程 OpenAI-compatible gateway；两者的最短路径是 `Open Science bundled OpenCode -> Magpie /v1 -> Magpie provider/plugin -> upstream`。首个实现应聚焦 provider/key/model/lifecycle/health/error mapping，并用一个真实的流式 tool-call 场景验证。

只有在需求包含“在 Open Science 内安装/管理 Magpie plugins”“让 Open Science agent 直接调用 Magpie 专属 tools/pages”时，才需要 MCP 或专门的 Magpie plugin adapter；这属于额外扩展，不是模型代理接入的前置条件。

## 主要一手来源

- Magpie README：<https://github.com/yetone/magpie/blob/main/README.md>
- Magpie reference：<https://github.com/yetone/magpie/blob/main/docs/reference.md>
- Magpie plugin protocol：<https://usemagpie.ai/docs/plugins>
- Open Science README：<https://github.com/ai4s-research/open-science/blob/master/README.md>
- Open Science tool integration：<https://github.com/ai4s-research/open-science/blob/master/docs/CONNECT_YOUR_TOOLS.md>
- Open Science PRD：<https://github.com/ai4s-research/open-science/blob/master/docs/PRD.md>
- Open Science SDK client：<https://github.com/ai4s-research/open-science/blob/master/packages/sdk/src/OpenCodeClient.ts>
- Open Science runtime bridge：<https://github.com/ai4s-research/open-science/blob/master/apps/desktop/src-tauri/src/runtime.rs>
- Open Science provider config implementation：<https://github.com/ai4s-research/open-science/blob/master/crates/osd-core/src/opencode_config.rs>
- Open Science model catalog implementation：<https://github.com/ai4s-research/open-science/blob/master/crates/osd-core/src/model_catalog.rs>
## 7. 对“仅在 Magpie 安装插件”的严格判断

需要区分两种 Magpie 扩展：

- **普通 provider/middleware plugin**：增加模型来源或改写网关请求，不提供 Agents 页面上的外部应用配置流程。
- **`kind: "agent"` community plugin**：市场 registry 用 `kind` 做分类；包内通过 `magpie.agent` descriptor 注册到 Agents 页面。Magpie host 根据 descriptor 的 `connect` 和字段恢复语义修改目标应用配置。

因此，用户要求的体验可以实现，但实现包必须包含 Agent descriptor，而不是只安装普通 provider plugin。其目标流程是：

```text
magpie plugin add @magpie-community/agent-openscience
  -> Magpie Agents 页面出现 Open Science
  -> 选择 Magpie 模型
  -> descriptor 或 companion adapter 写入 Open Science bundled OpenCode 配置
  -> Open Science 使用 Magpie gateway
```

Agent descriptor 必须显式声明目标配置、模型字段和连接映射，并遵循支持版本的注入契约；它不能自行假定通用参数或探测 Magpie endpoint。需要跨平台发现、JSONC、原子写入和恢复时，由 companion 承担这些职责。

不能做的是“只安装一个 provider plugin 后，Magpie 自动猜测并修改 Open Science”。必须在 Agent descriptor 和必要的 companion 中显式实现 Open Science 的检测、配置字段、模型映射、断开恢复和版本兼容逻辑。

依据：Magpie 官方插件文档把 provider plugin 与 Agents 页面扩展分别定义为不同扩展面；`magpie.agent` descriptor 示例展示了静态配置桥接，而 companion 只是目标应用需要额外 runtime 能力时的实现选择。

### 7.1 仍然存在的硬约束

Open Science 端可以不改代码，但 adapter 必须依赖并适配 Open Science 当前实现的 app-private runtime：

1. 定位 `runtime/xdg-config/opencode` 下目标 runtime 实际会消费的配置文件（默认 `opencode.json`，写入选择可优先现有 `opencode.jsonc`）；两者同时存在时不能只检查其中一个；
2. 识别目标是否确实是 Open Science，而不是用户的普通 OpenCode；
3. 只写入自己拥有的 provider、model 和 default model 字段；
4. 保存 adapter-owned manifest，断开时只删除/恢复自己写入的内容；
5. 处理 Open Science/OpenCode 重新加载配置所需的重启或 watcher；
6. 新版本路径或 schema 不匹配时拒绝连接，而不是覆盖未知配置。

所以最终判断是：**“仅在 Magpie 侧安装 agent plugin，Open Science 端零代码修改”可行；“仅安装普通 provider plugin 并自动发现 Open Science”不可行。**

## 8. Open Science 专用 agent adapter（基于已观察的 community 模式）

目标体验：用户在 Magpie 的 Plugins/Discover 中安装包含 `kind: "agent"` descriptor（必要时含 companion）的 Open Science 包；Magpie Agents 页面出现 Open Science；用户选择 Magpie 模型后，适配器把连接意图映射到 Open Science bundled OpenCode 的 app-private 配置，Open Science 本身无需修改代码。Eta、agent-agy、Claude Science、Cursor bridge 和 magpie-ccursor 证明的是可组合的 agent 形态，不共同定义固定 `connect` 参数、companion 必选性或协议桥必选性。以下完整备份、JSONC 合并、journal 和路径探测均是针对 Open Science 私有 runtime 风险的设计选择。

### 8.1 包形态

参考 `magpie-community/plugins/packages/kilo`、`packages/nanobot` 和 `packages/deepzora`：

```text
packages/agent-openscience/
  package.json
  openscience.agent.js
  index.mjs              # 仅在需要动态路径/进程桥接时
  bridge.mjs             # 发现、原子写入、备份和恢复
  openscience.test.mjs
  README.md
```

`package.json`：

```json
{
  "name": "@magpie-community/agent-openscience",
  "version": "0.1.0",
  "type": "module",
  "files": ["openscience.agent.js", "index.mjs", "bridge.mjs", "README.md"],
  "magpie": {
    "name": "Open Science",
    "agent": "./openscience.agent.js",
    "icon": "..."
  }
}
```

### 8.2 连接流程

```text
Magpie Agents 页面
  -> Agent descriptor 遵循目标 Magpie 版本的实际注入/返回契约
  -> descriptor 写入连接意图，或在契约允许且安全时直接完成配置
  -> companion（如采用）解析已确认的 Open Science runtime
  -> 读取 effective OpenCode config 并原子合并 adapter-owned 字段
  -> OpenCode watcher 或用户重启/重新打开后生效
```

连接时只管理自己写入的字段：provider id、base URL、gateway key、Magpie model entries 和 default model。用户原有的 provider、MCP、skills、权限、workspace 和其他配置必须保留。断开时按 owned-key manifest 删除/恢复；不能用旧文件整覆盖新文件，因为 Open Science 可能在连接期间写入了自己的设置。companion 是本项目对跨平台发现、JSONC/并发保护和恢复职责的实现选择，不是 `kind: "agent"` 的必要组成。

### 8.3 Open Science 路径发现

Open Science 当前将 bundled OpenCode 配置置于 app-private data directory 的 `runtime/xdg-config/opencode` 下；默认配置文件为 `opencode.json`，`osd-core::runtime::effective_config_file` 在写入目标选择时优先现有 `opencode.jsonc`，否则回退到 `opencode.json`。但上游 runtime 在两者同时存在时会读取并合并两份文件，因此适配器不能把“选择写入目标”误写成“只读取 jsonc”。`osd server` 还可能通过 `--state-dir`/`OSD_STATE_DIR` 使用非默认根目录。

```text
<data-dir>/runtime/xdg-config/opencode/opencode.json
<data-dir>/runtime/xdg-config/opencode/opencode.jsonc
```

adapter 不应只硬编码一个路径。应按以下顺序发现：

1. 读取 adapter 自己保存的、经用户确认的路径和 profile；
2. 对 Desktop 使用平台 app-data 候选，对 `osd server` 同时考虑显式 state-dir/环境变量及其启动上下文；
3. 只接受同时满足 `runtime/xdg-config/opencode`、可解析目标配置、并具有已验证 Open Science runtime/资源标志的目录；
4. 对 `opencode.json` 与 `opencode.jsonc` 都做存在性和可解析性检查；任一运行时会读取的文件损坏都 fail closed；
5. 多个候选同时命中时不自动选择，要求用户明确选择或先启动目标实例。

路径发现不能递归扫描整个用户目录，也不能读取 Open Science auth 文件。适配器只需要写入 OpenCode provider 配置；上游 vendor credentials 不得进入 Open Science。

### 8.4 配置桥接

Open Science 的配置是 OpenCode JSON/JSONC，且运行时会观察配置文件。bridge 必须：

- 支持 JSONC 注释、尾逗号和 UTF-8 BOM；
- 识别 runtime 实际会读取的全部配置文件，并把 `effective_config_file` 仅作为写入目标选择规则，而非完整合并语义；
- 使用临时文件、`fsync`、同目录 rename 原子替换；
- 写入前保留原始 bytes 的备份和 adapter-owned manifest；
- 每次写入前重新读取文件，检测用户或 Open Science 的并发修改；
- 按目标 OpenScience/OpenCode 版本实际 schema 合并 `provider`、模型和 default model 字段，不覆盖整个配置；当前源码中的自定义 provider 形状是 `provider.<id>.options.baseURL`、`options.apiKey`、`npm` 与 `models`；
- provider 使用 OpenCode custom OpenAI-compatible runtime，base URL 为 Magpie Agent contract 提供的 gateway URL（通常是其 `/v1` 入口），不要在适配器中硬编码默认端口作为连接事实；
- 模型 ID 保留 descriptor catalog 中的完整 id，包括 provider/model 和 routing group；
- 不把上游 vendor key 写入 Open Science。

配置字段名、两文件合并行为和生效时机必须由当前 Open Science/OpenCode 版本的实际源码/fixture 确认，不能盲目套用旧版 `provider`/新版 `providers` 命名。发现不兼容时 fail closed。

### 8.5 模型和默认值

Magpie Agent 的 `connect` 是否提供模型 catalog、选中模型及其元数据，取决于目标 Magpie 版本和该 descriptor contract。adapter 应优先使用 contract 明确提供的 catalog/selection；只有 contract 明确允许且确有必要时才访问 gateway，不能把 `/v1/models` 轮询写成必需步骤。Open Science 可表达的元数据映射如下：

| Magpie catalog 信息（若 contract 提供） | OpenCode model entry |
|---|---|
| `id` | model key / API model id，原样保留完整 provider/model 或 routing-group id |
| `name` | `name` |
| context/output limits | `limit.context` / `limit.output`，未知值省略 |
| reasoning/efforts | `reasoning` / `variants`，仅在语义可验证时映射 |
| input/output modalities | `modalities` |
| pricing | `cost`，未知值不写成 0 |

默认模型由 Magpie Agents 页面选择，但只有当前 Agent contract 暴露该控制且不会覆盖 Open Science 中冲突的用户选择时才更新。模型目录变化时只更新 adapter-owned model entries；用户在 Open Science 中手动增加的 provider/model 不得删除。被移除的 Magpie 模型标记为 unavailable 或保留为不可选状态，不能静默替换为另一个模型。


第一版不启动或终止 Open Science，只显示准确 notice：连接后需要重启 Open Science，或等待其 OpenCode watcher 重新加载配置；已有 session 的 model 可能保持原值。Magpie 不应强杀正在运行的 Open Science sidecar。

必须提供：

- `Check`：确认 provider、base URL、owned model catalog 和 default model 仍存在；
- `Notice`：配置需要重启/重新打开 Open Science；
- `Restore/Unwire`：断开时只移除 adapter 自己的内容；
- Magpie gateway 不运行时的明确错误，不把请求静默切到上游或其他 provider；
- Open Science 版本/路径不匹配时的不可连接状态；
- 写入冲突时停止，不覆盖用户最新配置。

### 8.7 版本兼容策略

这是一个跨应用私有配置 adapter，不能宣称无限兼容。建议：

- 第一版只支持源码确认的 Open Science Desktop/server 版本范围，并分别记录两个 profile 的根目录、身份信号和 reload 语义；
- 记录 `adapterVersion`、Open Science version、profile、config path 和 config schema marker，不记录 secrets；
- 用 fixture 测试 macOS、Windows、Linux 路径和 JSON/JSONC 两文件组合；
- 用临时 state-dir/HOME 测试 connect/switch/disconnect、用户并发修改、损坏配置和 gateway 不可用；
- 新 Open Science 版本的 config schema 未识别时停止连接并提示升级 adapter；
- 发布包先放 community plugins 的 unofficial agent 列表，稳定后再申请上游收录。

### 8.8 可行性结论

该方案满足“Open Science 端不改代码，用户从 Magpie 侧完成连接”的目标，且复用了 community agent adapter 的真实扩展机制。主要风险不是模型协议，而是 Open Science 的 app-private runtime 根目录、双配置文件读取规则、schema 和 reload 时机可能随版本改变。因此实现应优先做 profile/path/schema 探测、可逆原子配置桥接和 fail-closed，而不是直接写一个只覆盖单一平台路径的 provider 文件。
