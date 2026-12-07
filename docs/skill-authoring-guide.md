# 荔知（Lyzhi）Agent Skills 模块化架构与编写规范

> **状态：** 现行（对齐 `v1.4.1` 生产基线） ｜ **维护仓库：** [`AIwelink/lyzhi-skills`](https://github.com/AIwelink/lyzhi-skills) ｜ **最后更新：** 2026-12-08
>
> **飞书在线主文档：**
> - [《Agent Skills 模块化架构与编写规范》](https://aiwelink.feishu.cn/docx/Ri6odIKcIo8TTXxflltcVrK0nQc)（`500_工程与基础设施 / 技术方案`）
> - [《NPM 双包发布与 GitHub Actions 自动发版指南》](https://aiwelink.feishu.cn/docx/N66od0O1nodHLvx39bKcP06InYe)（`500_工程与基础设施 / 上线与运维`）

---

## 1. 设计目标与四通道无框架绑定接入全景

荔知 Agent 接入体系的核心目标是：让用户在日常使用的**任意 AI 宿主或自研 Agent 框架**里，既能把本地项目与个人经历低门槛沉淀为平台上的**个人能力简历与合规 1v1 服务**，也能在纯 AI 推理遇到非公开一手经验盲区时，无缝检索连接荔知上的**真实学长学姐与行业实践者**，并持续订阅对口求助机会信号。

平台坚持**契约中立、不绑定单一 AI 框架**，由同一份服务端工具目录（`agent-catalog.ts`，共 20 个细粒度受控工具）同时驱动四种接入通道：

| 接入通道 | 适用客户端 / 框架 | 标准接入入口 / 口令 | 底层执行机制 |
| :--- | :--- | :--- | :--- |
| **1. 一句话零命令入网协议** | Claude Code、Codex、OpenClaw、Cursor、Trae 等任意可读 URL 的智能体 | 对 AI 发送：<br>`阅读 https://campus.lyzhi.cn/install.md?ref=CODE 帮我连接荔知` | 服务端动态下发带邀请码的自引导 Markdown，指导智能体自动探测宿主、挂载 4 个专项技能并衔接反向访谈入驻 |
| **2. 模块化 Skills + 零依赖 CLI** | 本地终端、多账号沙箱、自动化脚本与编码 Agent | `npx lyzhi@latest agent init --host codex`<br>或 `npx skills add AIwelink/lyzhi-skills` | 按意图激活对应 `SKILL.md`；支持 `--homedir` / `LYZHI_HOME` 凭据隔离及 `X-Lyzhi-Host` / `X-Client-Model` 宿主识别 |
| **3. 远程 MCP + OpenAPI 3.1 开放契约** | 远程 HTTP MCP 客户端、Dify、Coze、LangChain、OpenAI / Anthropic SDK | MCP：`https://campus.lyzhi.cn/api/v1/mcp`<br>Catalog：`/api/v1/agent/tools`<br>OpenAPI：`/api/v1/agent/openapi.json` | 免本地常驻进程，携带 `Bearer lyz_pat_...` 直接调用 20 个受控工具或导入标准 OpenAPI 3.1 JSON |
| **4. 网页端大模型 + 原位语音导入** | 豆包、Kimi、ChatGPT 网页端及手机端用户 | 站内 `/me/ai-hub`、`/me/ai-access` 及简历/服务编辑器内语音协同按钮 | 前端采用 `@aiwelink/contracts` Zod Schema 严格校验结构化草稿并增量写入 |

---

## 2. 职责正交拆分：四大专项 Skill 与入网闭环

早期版本曾把所有入驻与发服务逻辑塞进单一技能目录，容易造成上下文挤占与全量覆盖误伤。按**「用户意图正交、数据边界隔离、可独立调用也可串联协作」**原则，`v1.4.0` 拆分为四个正交专项 Skill：

| 技能标识 | 触发意图边界 | 负责的数据域与细分能力 | 所需令牌作用域 |
| :--- | :--- | :--- | :--- |
| **`lyzhi-onboarding`**<br>登录优先首次入网 | 首次连接荔知、受学长邀请码入驻、账号摸底与使用方向引导 | 核验稳定 `LYZHI_HOME` 后**第一时间拉起 `auth login` 完成网页一键授权**（自动上报可读系统名、设备主机名与宿主标识，锁定 4% 推广归因；严禁未登录先抛问卷）；登录成功后立即读取已有简历/服务并巡检 `feed poll`，再询问本次使用方向分流至专项技能 | 登录绑定与账号现状读取 |
| **`lyzhi-resume`**<br>个人能力简历专项 | 总结本地项目进简历、口述补充经历、精修一句话定位与个人介绍、调整隐私可见性 | `headline`、`bio`、最多 6 项 `skills`、八大类经历（`project` / `competition` / `research` / `work` / `education` / `campus_work` / `portfolio` / `other`）单条追加与按 ID 修改移除、四维隐私分级 | `provider:write` |
| **`lyzhi-service`**<br>服务策划与上下架专项 | 探索“我可以上架什么服务”、打磨服务详情、改价改标签、提审、暂停或恢复接单 | 六大分类选题、最多 8 个细分检索 `tags`、**合适人群（`audience`）**、**不合适人群（`notAudience`）**、可量化 `deliverables`、合规 `boundaries`、`faq` 及状态流转（`submit` / `pause` / `resume`） | `provider:write` |
| **`lyzhi-ask-human`**<br>真人求助与信号轮询专项 | 遇到 AI 一手经验盲区找真人学长、管理本人求助委托、追踪预约进度、轮询对口新委托机会 | 按关键词 + `--tag` + 预算检索服务、查看服务者公开履历（`provider`）、生成预约确认链接、委托单全周期管理（`request list\|get\|create\|update`）、预约进度只读查询（`reservation list\|get`）、增量机会流轮询（`feed poll`）与推广短链查询（`invite`） | 公开检索免登录；进度与信号流需 `market:read`；委托写操作需 `request:write` |

> **跨技能协作约定：**
> 1. 用户发送 `/install.md` 或 GitHub 仓库连接口令时，若尚未登录，默认进入 `lyzhi-onboarding` **第一时间完成网页登录授权**，摸清账号现状后再询问使用方向并转入日常维护；
> 2. 老用户在 `lyzhi-service` 准备上架服务但公开简历为空时，Skill 主动引导先配合 `lyzhi-resume` 补齐核心履历背书；
> 3. 入驻完成后，智能体可通过 `lyzhi feed poll` 为服务者低频拉取匹配其技能标签的新增公开委托与未读消息摘要。

---

## 3. 单个 Skill 怎么写：标准目录、编写范式与 CLI 契约

在 `AIwelink/lyzhi-skills` 仓库中，整体遵循统一的**「动态自引导协议 + 路由入口 + 按需参考手册 + 零依赖执行器」**结构：

```text
lyzhi-skills/
├─ bin/
│  └─ lyzhi.mjs                         # 全局/npx 统一 CLI 入口（与各技能内脚本严格同源）
├─ prompts/
│  └─ doubao-web-ai.md                  # 纯网页端大模型（豆包/Kimi）提示词模版
└─ skills/
   ├─ install.md                        # 一句话零命令入网引导协议（与站内 /install.md 对齐）
   ├─ lyzhi-onboarding/                 # 专项一：登录优先首次入网与使用方向分流
   │  ├─ SKILL.md
   │  └─ scripts/lyzhi.mjs
   ├─ lyzhi-resume/                     # 专项二：个人能力简历增量维护
   │  ├─ SKILL.md
   │  ├─ references/
   │  │  ├─ bio-and-headline.md
   │  │  ├─ experiences-taxonomy.md
   │  │  └─ skills-and-visibility.md
   │  └─ scripts/lyzhi.mjs
   ├─ lyzhi-service/                    # 专项三：1v1 服务包装与状态流转
   │  ├─ SKILL.md
   │  ├─ references/
   │  │  ├─ service-ideation-and-tags.md
   │  │  ├─ audience-and-boundaries.md
   │  │  └─ process-and-faq.md
   │  └─ scripts/lyzhi.mjs
   └─ lyzhi-ask-human/                  # 专项四：真人检索、委托管理与信号轮询
      ├─ SKILL.md
      ├─ references/request-writing-guide.md
      └─ scripts/lyzhi.mjs
```

### 3.1 第一层：`SKILL.md` 编写四要素

1. **YAML Frontmatter 决定激活准确率：** 智能体在未加载技能正文前，仅读取顶部的 `name` 与 `description`。因此 `description` 必须明确写出**触发场景关键词、负责的具体字段，以及与相邻技能的分流边界**。
2. **核心铁律置顶（Guardrails First）：** 正文第一章节固定为「核心铁律 / 安全红线」，将不可违背的约束（先读后改、增量追加、隐私脱敏、默认草稿、严禁代客支付）放在模型注意力最集中的首屏位置。
3. **渐进式披露（Progressive Disclosure）：** 主干 `SKILL.md` 严格控制在 **80～120 行以内**，只保留标准步骤与精确命令模板；长篇选题词库、八大经历写作范例、正反例话术全部拆入 `references/` 目录按需查阅。
4. **三端契约自省（Schema Introspection）：** 操作指令统一支持“优先调用 `lyzhi` MCP 工具；或运行 `lyzhi tools` / `lyzhi schema <tool>` 查看实时 JSON Schema 后执行本地 CLI 子命令”，确保任意宿主零猜测调用。

### 3.2 第二层：`references/` 参考手册编写准则

- **单一职责切分：** 每份参考文档只讲透一件事（例如 `audience-and-boundaries.md` 专门讲如何写「合适人群」「不合适人群」与合规免责边界，不混杂命令行参数）。
- **正反例对照（Good vs Bad）：** 针对容易写空话或踩违规红线的字段（如把服务写成“保过/代写论文代码”，或把简介写成无信息量套话），直接给出推荐示范与禁止示范。
- **严对齐后端 Zod 契约：** 所有枚举值、字数上限、数组长度限制（如 `tags` 最多 8 项且每项不超过 24 字、`priceCents` 以分为单位）必须与主仓 `packages/contracts` 及 `agent-catalog.ts` 完全一致。

### 3.3 第三层：飞书式设备授权流与全量 CLI 命令矩阵

- **零第三方依赖与环境隔离：** `lyzhi.mjs` 仅使用 Node.js 18+ 原生模块；全局支持 `--homedir <dir>`（或环境变量 `LYZHI_HOME`）隔离多账号凭据与增量游标（`feed-cursor.json`），并通过 `--host <host>` 精准写入对应宿主的技能目录（`.claude/skills`、`.agents/skills`、`.cursor/skills`、`.trae/skills` 等）。
- **对标飞书 `lark-cli` 的精细化网页设备授权（`/auth/device`）：** 执行 `lyzhi auth login [--scopes ...] [--ttl-days 30|90|180|365] [--ref CODE] [--draft-file path]` 时，网页授权端支持**逐项勾选 Scope 权限、自选令牌有效期、手机扫码跨屏批准**；用户点击批准瞬间，服务端自动签发 `lyz_pat_...` 令牌、绑定首次有效邀请码（4% 直接推广分成永久归因）并认领本地访谈草稿落库。执行 `lyzhi auth logout` 则同步向服务端发起令牌吊销并清理本机凭据文件。
- **全量 CLI 域命令速查（`v1.4.0`）：**
  - 认证与环境：`lyzhi auth login | status | logout`、`lyzhi agent init [--host ...] [--global]`、`lyzhi doctor`
  - 契约与自省：`lyzhi tools`、`lyzhi schema [tool]`、`lyzhi openapi`
  - 简历与服务：`lyzhi resume get | update | add-exp | remove-exp`、`lyzhi service list | get | create | update | submit | pause | resume`
  - 求助、履约与裂变：`lyzhi search`、`lyzhi provider <userId>`、`lyzhi book-link <serviceId>`、`lyzhi request list | get | create | update`、`lyzhi reservation list | get`、`lyzhi feed poll [--since ISO] [--reset]`、`lyzhi invite`

---

## 4. 四道平台安全与合规硬护栏

| 护栏维度 | Skill 与 CLI 侧行为约束 | 平台后端强制保障 |
| :--- | :--- | :--- |
| **1. 最小权限默认拒绝网关** | 按任务申请最小作用域，支持 `auth status` 实时核验，不用时 `auth logout` 一键吊销 | `AgentAuthGuard` 默认拒绝所有未显式声明 `@AgentScope` 的账户安全、管理员后台与资金接口；网页端可收窄实际授予 Scope |
| **2. 增量防误删保护** | 修改前强制先执行 `resume get` / `service get`，默认走增量追加或局部字段更新 | 后端严格区分 `appendExperiences`（增量合并去重）与 `replaceExperiences`，服务与委托均支持局部 `PATCH` |
| **3. 审核与资金本人确认** | 服务与访谈草稿默认存 `draft`；预约仅返回网页确认链接与只读进度，严禁声称已代客下单或扣款 | 提审必进 `pending_review` 合规审核队列；锁单、签署服务约定卡、托管支付、验收放款与退款接口绝不对 Agent Token 开放 |
| **4. 本地隐私不出境与目录隔离** | 盘点工程履历仅读公开架构特征文件，发委托前强制展示脱敏草稿确认；多实例使用 `--homedir` 隔离 | 严禁读取或上传 `.env*`、私钥、内部仓库凭证与未脱敏源代码；令牌文件强制 `0600` 权限存储 |

---

## 5. 新增或迭代 Skill 的标准验收清单

1. 新能力若可归入现有四大专项（入驻访谈 / 简历 / 服务 / 求助与信号流），优先作为子命令与 `references/` 扩展，不随意膨胀顶层技能数量。
2. 若确需调整顶层专项目录，须同步更新 `bin/lyzhi.mjs` 的 `SKILL_NAMES` 数组及站内动态路由 `apps/web/app/install.md/route.ts`。
3. 修改根目录 `bin/lyzhi.mjs` 后，必须同步拷贝至 `skills/*/scripts/lyzhi.mjs` 全部 4 个子技能脚本（共 5 份同源副本），并强制保持 Unix **LF** 换行符。
4. 核对所有新增或变更工具与主仓 `@aiwelink/contracts`、后端 `agent-catalog.ts`（同时驱动 `/api/v1/agent/tools`、`/api/v1/agent/openapi.json` 与 `/api/v1/mcp`）完全一致。
5. 本地执行 `npm pack --dry-run` 确认白名单文件完整（当前标准为 21 个文件）、无多余临时目录，合并 `main` 后打 `v*` 标签触发双包自动发布。
