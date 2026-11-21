# Magpie Agent 设计核对

- 日期：2026-11-21
- 范围：核对 `magpie-openscience-integration.md`、`magpie-openscience-agent.md` 与 ADR-0001 对 Magpie agent 机制的描述；不修改实现。
- 证据等级：标注为“观察”的是项目源码/官方文档直接可见的事实；“推断”是基于这些事实对 Open Science 方案的设计判断。

## 结论先行

原设计**不是方向性错误**：若目标是“只安装 Magpie 侧包、让 Open Science 使用 Magpie 模型、Open Science 不改代码”，`kind: "agent"` 加配置桥接仍是合理的集成面；普通 provider plugin 不能自动获得外部应用配置写权限，这一点判断正确。

但原设计把一个合理的 Open Science 实现方案写成了近似通用的 Magpie agent 架构，且对 descriptor 注入参数、`connect` 语义、companion 必要性和“完整备份”作了过强断言。五个项目显示的是一条连续谱：从仅写连接字段的轻量 agent，到启动本地服务、修改宿主应用并运行协议桥的重型 agent。应把当前设计改写为“针对 Open Science 私有 bundled OpenCode 配置的版本化 adapter”，而不是宣称它代表 Magpie agent 的一般模式。

## 五个项目的对照

| 项目 | 观察到的结构 | 对本方案的启示 |
|---|---|---|
| **Eta** | `agent` descriptor 只声明 `config`、`format`、`dir`、`ua`、`notice` 等连接字段；`connect({ gateway })` 返回连接配置。它不需要独立进程或复杂恢复桥。来源：[community plugins / eta](https://github.com/magpie-community/plugins/tree/main/packages/eta)。 | agent 可以只是 Magpie 对目标配置的字段写入；companion 不是 `kind: "agent"` 的必需组成部分。 |
| **agent-agy** | descriptor 使用独立的 `magpie-settings.json` / base config / launch 约定；`connect({ models, base })` 返回字段级配置；`own()` 提供目标应用自身的恢复/模型信息。来源：[community plugins / agy-cli](https://github.com/magpie-community/plugins/tree/main/packages/agy-cli)。 | `connect` 的输入和返回值由具体 agent 契约决定，不能假定所有 agent 都收到 `gateway/model/models`；恢复信息也可能由 agent 自身提供，而非统一由 companion 保存。 |
| **Claude Science** | `agent.js` 主要声明 config，`connect` 返回 `gateway`、`key`、`displayName`；README 同时说明 scoped middleware 和需明确安装的本地后台服务。来源：[repository](https://github.com/shiyang1026/magpie-claude-science)、[README](https://raw.githubusercontent.com/shiyang1026/magpie-claude-science/HEAD/README.zh-CN.md)。 | agent descriptor、middleware、后台服务是可组合但不同的边界。存在 companion 不代表 descriptor 本身拥有统一的文件/进程生命周期 API。 |
| **magpie-agent-cursor-bridge** | 独立 Bun bridge/supervisor 负责协议服务、连接文件、Cursor hooks、模型目录同步和进程恢复；Agent 只写 `connection.json`，另有 plugin `config` hook 启动 supervisor。来源：[repository](https://github.com/nodlles/magpie-agent-cursor-bridge)、[README](https://github.com/nodlles/magpie-agent-cursor-bridge/blob/main/README.md)。 | 这证明“descriptor + companion”可行，但它是 Cursor 协议/宿主补丁的重型特例，不能直接推出 Open Science 一定要 supervisor；应按 Open Science 是否需要运行中的 bridge 决定。 |
| **magpie-ccursor** | 这是产品/协议桥：Cursor client -> CCursor Bun bridge -> Magpie gateway。Agent 写连接状态，supervisor 管 daemon；还涉及 Cursor 文件补丁、协议转换、数据库和模型同步。来源：[architecture](https://github.com/Chekhovin/magpie-ccursor/blob/main/docs/architecture.md)、[repository](https://github.com/Chekhovin/magpie-ccursor)。 | 不能把它当作普通 provider 或普通 config adapter 的模板。它支持“需要协议/运行时替换时才上桥”的判断，也提醒应明确区分“写配置”和“代理协议”。 |

补充的通用一手依据是 Magpie 官方 [agent wiring](https://github.com/yetone/magpie/blob/main/docs/subsystems/agent-wiring.md) 与 [reference 的 Agent plugins](https://github.com/yetone/magpie/blob/main/docs/reference.md#agent-plugins)：Magpie 的基本职责是按 agent 自身格式编辑其配置、保存先前值并在断开时恢复；agent descriptor 具有自己的字段和可选 hooks，不能从官方文档推出统一的 companion、全量备份或固定 `connect` 参数形状。

## 对现有架构断言的审计

### 仍然成立的断言

1. **应使用 `kind: "agent"`，而不是普通 provider plugin。** 观察：Magpie 官方把 agent plugin 定义为“Magpie 没有内建 setup 的 agent”，其包通过 `magpie.agent` 注册；provider plugin 的职责是模型来源/认证/网关 hooks。推断：要发现并配置 Open Science，agent 是正确的扩展面。
2. **Open Science 与 Magpie 是两个配置域/运行时。** 观察：Open Science 使用 app-private bundled OpenCode；Magpie agent wiring 修改目标 agent 自己的配置。推断：不能假定 Open Science 的 MCP/Skills 会加载 Magpie plugin，也不能把 Magpie plugin host 当成 Open Science MCP server。
3. **配置级 OpenAI-compatible 连接是最短路径。** 观察：Magpie gateway 提供 OpenAI-compatible endpoint；当前 Open Science 设计已有 custom provider。推断：若 Open Science 的目标 runtime 接受该协议，不需要为模型请求另造 SDK 或协议桥。
4. **版本/路径/schema 不确定时应 fail closed。** 观察：Open Science 的 bundled runtime 路径和配置 schema 是应用实现细节；五个项目也显示目标应用配置位置和生效时机各不相同。推断：路径识别、版本范围、冲突检测是本 adapter 的核心风险。
5. **只管理自有字段并支持可逆断开是正确的安全目标。** 观察：Magpie 官方保存连接前状态并做 surgical/atomic edits；Cursor bridge 还对目标文件做哈希和快照保护。推断：Open Science 的 provider、model、default 需要 ownership manifest，不能整文件覆盖。
6. **不应强杀 Open Science。** 观察：不同 agent 对配置的读取时机不同，官方 wiring 文档把重启/恢复作为 agent-specific 行为。推断：第一版应显示 restart/reopen notice，而不是擅自终止研究会话。

### 需要修正或降级为条件性断言的内容

1. **“descriptor 消费 Magpie 注入的 `gateway`、`model`、`models`”过于具体。** 五个项目已观察到 `gateway`、`models/base`、key/displayName 等不同输入输出形态。应写为“遵循当前 Magpie agent descriptor 的实际注入契约；以目标版本的 descriptor 类型/源码为准，不自行探测 gateway”。Open Science adapter 可以要求它实际需要的字段，但不能把该字段集合写成 Magpie 通用规范。
2. **“必须有 Bun companion bridge”不是 Magpie 要求。** Eta 是 connect-only；agy 可由 descriptor 自己完成字段级连接；Claude Science/Cursor 才展示后台服务或 supervisor。对 Open Science，companion 的理由应是跨平台路径发现、JSONC/原子写入、锁/日志/恢复和 app-private runtime 处理，而不是 `kind: "agent"` 的必然结构。
3. **“保存完整原始配置并做 merged disconnect”是本项目策略，不是五个项目共同契约。** Magpie 官方的基础机制是 stash/owned field/atomic edit；完整 byte backup、journal、哈希保护是风险较高目标的增强措施。应明确：完整备份是 Open Science adapter 的恢复保险；断开主语义仍是字段 ownership 和冲突检测，不能依赖旧文件整覆盖。
4. **“Magpie 通过 `/v1/models` 提供模型目录，adapter 读取它”需要按 descriptor API 改写。** 观察：agent-agy 的 `models` 由 Magpie 注入；Cursor bridge 的模型同步属于其独立 daemon；不同 agent 的模型列表/默认值来源不同。应优先使用 Magpie 传入的模型集合/选择值；只有当前 contract 明确允许时才由 companion 请求 gateway。
5. **“Open Science Desktop 与 `osd server` 都能通过同一类 app-private 路径发现”尚未被五个项目证实。** 这是 Open Science 源码层的项目特定推断，需保留为待验证兼容矩阵，而不是既成事实。Desktop 与 `osd server` 应分别定义检测信号、根目录、运行状态和配置生效方式。
6. **“Magpie Agents 页面改变模型即可写入目标默认模型”需区分 Magpie 的 model selection 与目标应用 own model。** 官方 wiring 允许 Magpie 管理字段，但 agent-agy 的 `own()` 和 Cursor bridge 的 full catalog 说明目标应用仍可能拥有自己的 picker/default。应把“Magpie 选择的默认”与“Open Science 内部选择”定义为两个 ownership 状态，并规定冲突/漂移规则。
7. **“普通 provider plugin 不能修改外部应用”应写得更精确。** 这不是安全权限的绝对证明，而是官方扩展职责和已观察项目结构的结论：provider plugin 的标准 host contract 不提供 Open Science 发现/配置流程；若插件另行启动进程或写文件，那已是 agent/bridge 或自定义副作用，不应称为普通 provider plugin。

## 原设计是否错误

**判定：不错误，但边界和证据层级混淆。**

- 目标层面正确：Magpie 侧安装、Open Science 零代码改动、通过 gateway 使用模型，适合建成 community agent adapter。
- 机制层面部分过拟合：把 Cursor/CCursor 级别的 bridge 经验提升为通用模式；把当前预期 descriptor 字段写成固定 Magpie API；把完整备份、journal、JSONC 兼容、双 runtime 路径解析都写成既定事实，而其中部分是本项目应做的工程选择。
- 风险层面方向正确：私有路径和 schema 变化、并发编辑、重启语义、凭据边界和模型 ID 保留都应保留。

因此不应推翻 ADR；应将 ADR 从“Magpie agent 因而必须 companion bridge”收窄为“Open Science 的私有 bundled OpenCode 配置需要一个受控 adapter；若 descriptor 沙箱不足，则由 companion 承担文件系统和恢复职责”。

## 建议的具体文字修订

### ADR-0001

将核心段落改为：

> Open Science 的 bundled OpenCode 配置位于应用私有 runtime 中，且其路径、schema 和配置生效时机属于版本化实现细节。本集成采用 Magpie `kind: "agent"` descriptor；descriptor 按当前 Magpie agent contract 写入连接意图。由于 Open Science 需要跨平台 runtime 发现、JSON/JSONC 解析、原子合并、并发冲突检测和恢复记录，第一版可使用独立 companion adapter 执行这些职责。companion 是本项目的实现选择，不是 Magpie agent 的普遍要求；若目标版本支持在 descriptor 中安全完成操作，可省略它。未知路径、版本或 schema 必须 fail closed。

并补充：

> Magpie 注入参数、`connect` 返回字段、模型目录和恢复 hooks 以目标 Magpie 版本的 descriptor 源码/类型为准；本 ADR 不定义一个通用的 `gateway/model/models` 契约。完整原始配置备份是 Open Science adapter 的恢复保险，断开仍以 adapter-owned 字段、冲突检测和保留用户并发修改为准。

### `magpie-openscience-agent.md`

将 Implementation Decisions 中关于 companion 和注入值改为：

- “使用 companion adapter（第一版）处理私有路径和文件恢复；不把 companion 视为 `kind: "agent"` 必需组成。”
- “descriptor 只消费当前 Magpie contract 实际注入的 gateway、selected model/catalog、base/key 等字段；不独立探测 Magpie，字段名和生命周期由版本化 fixture 锁定。”
- “模型目录优先使用 Magpie 注入的 catalog；仅在 contract 明确允许且有必要时才访问 gateway。”
- “Desktop 与 `osd server` 是两个 resolver/compatibility profile，不预设它们共享同一根目录或 reload 行为。”

将 testing decisions 增加：

- descriptor contract fixture：覆盖 Eta 式 gateway-only、agy 式 models/base、以及当前目标 Magpie 版本的实际输入输出，不把其他项目字段当作兼容要求；
- 明确验证 Magpie agent wiring 的 stash/ownership 与 companion backup/journal 的关系，避免双重恢复或互相覆盖。

### `magpie-openscience-integration.md`

建议把“推荐实现方案”标题改为“Open Science 专用 agent adapter（基于已观察的 community 模式）”，并在五个项目比较后加入限定语：

> Eta、agent-agy、Claude Science、Cursor bridge 和 magpie-ccursor 不是同一种 adapter。它们共同证明 Magpie 可通过 agent descriptor 配置外部应用，但不共同定义固定 `connect` 参数、companion 必选性或协议桥必选性。以下 Open Science bridge 的完整备份、JSONC 合并、journal 和路径探测均是针对其 app-private bundled OpenCode 风险的设计选择。

把“仅安装 agent plugin 可行”改成：

> 仅从 Magpie 侧安装一个**包含 agent descriptor（必要时包含 companion）的包**可行；仅安装标准 provider plugin 不足以获得 Open Science 的发现、配置和恢复语义。

## 来源与可复核性

- Magpie agent wiring：[官方文档](https://github.com/yetone/magpie/blob/main/docs/subsystems/agent-wiring.md)
- Magpie reference / Agent plugins：[官方 reference](https://github.com/yetone/magpie/blob/main/docs/reference.md#agent-plugins)
- Eta：[community plugins/packages/eta](https://github.com/magpie-community/plugins/tree/main/packages/eta)
- agent-agy：[community plugins/packages/agy-cli](https://github.com/magpie-community/plugins/tree/main/packages/agy-cli)
- Claude Science：[源仓库](https://github.com/shiyang1026/magpie-claude-science)，[README 原文](https://raw.githubusercontent.com/shiyang1026/magpie-claude-science/HEAD/README.zh-CN.md)
- Cursor bridge：[nodlles/magpie-agent-cursor-bridge](https://github.com/nodlles/magpie-agent-cursor-bridge)
- magpie-ccursor：[仓库](https://github.com/Chekhovin/magpie-ccursor)，[architecture.md](https://github.com/Chekhovin/magpie-ccursor/blob/main/docs/architecture.md)
- Magpie plugin guide（provider plugin 与 agent/plugin host 边界）：[官方插件文档](https://usemagpie.ai/docs/plugins)
