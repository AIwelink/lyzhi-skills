# Agent Skills 模块化架构与编写规范

> **飞书正式版**：[Agent Skills 模块化架构与编写规范](https://aiwelink.feishu.cn/docx/Ri6odIKcIo8TTXxflltcVrK0nQc)  
> **配套发版文档**：[NPM 双包发布与 GitHub Actions 自动发版指南](./npm-release-and-troubleshooting.md)（[飞书在线版](https://aiwelink.feishu.cn/docx/N66od0O1nodHLvx39bKcP06InYe)）

---

## 1. 设计目标与三通道接入全景

荔知（`lyzhi.cn` / `campus.lyzhi.cn`）Agent 接入体系由同一套后端受控契约（`@aiwelink/contracts` + `@AgentScope` 守卫）支撑三种接入方式：

| 接入通道 | 适用客户端 | 标准接入命令 / 入口 | 底层执行机制 |
| :--- | :--- | :--- | :--- |
| **模块化 Agent Skills** | Claude Code、Codex、Trae、Cursor、WorkBuddy | `npx skills add AIwelink/lyzhi-skills`<br>或 `npx lyzhi init` | 按意图激活对应 `SKILL.md`，优先调 MCP，未配 MCP 时自动回退零依赖 Node 脚本 |
| **远程 Streamable HTTP MCP** | 支持远程 HTTP MCP 的桌面与 IDE 客户端 | 配置 `https://campus.lyzhi.cn/api/v1/mcp` | 免本地常驻进程，携带 `Bearer lyz_pat_...` 直接调用 13 个细粒度受控工具 |
| **网页大模型 + 语音工作台** | 豆包、Kimi、ChatGPT 网页端及手机端用户 | 站内 `/me/ai-access` 复制提示词或实时语音口述 | 前端使用 `@aiwelink/contracts` Zod Schema 校验 JSON 并调用受控 API |

---

## 2. 职责正交拆分：三大专项 Skill 矩阵

按「**用户意图正交、数据边界隔离、可独立调用也可串联协作**」原则，拆分为三个细粒度专项 Skill：

| 技能标识 | 触发意图边界 | 负责的数据域与细分能力 | 所需令牌作用域 |
| :--- | :--- | :--- | :--- |
| **`lyzhi-resume`**<br>个人能力简历专项 | 总结本地项目进简历、口述补充经历、精修定位与简介、配置隐私可见性 | `headline`、`bio`、最多 6 项 `skills`、八类经历（`project` / `competition` / `research` / `work` / `education` / `campus_work` / `portfolio` / `other`）增量追加与按 ID 修改移除、四维隐私分级 | `provider:write` |
| **`lyzhi-service`**<br>服务策划与上下架专项 | 探索“我可以上架什么服务”、打磨服务详情、改价改标签、提审、暂停/恢复接单 | 六大类目选题、最多 8 个细分检索 `tags`、**合适人群（`audience`）**、**不合适人群（`notAudience`）**、可验收 `deliverables`、合规 `boundaries`、`faq` 及状态流转（`submit` / `pause` / `resume`） | `provider:write` |
| **`lyzhi-ask-human`**<br>向真人求助专项 | 遇到 AI 缺乏一手经验的盲区（选导风格、部门面经、竞赛避坑、复杂排障） | 免登录多维检索服务、读取候选人公开简历背书（`provider usr_...`）、生成本人确认预约链接、脱敏发布委托单 | 检索免登录 / `market:read`；发委托需 `request:write` |

---

## 3. 单个 Skill 怎么写：标准三层目录规范

```text
skills/<skill-name>/
├─ SKILL.md           # 第一层：YAML 路由元数据 + 核心铁律 + 标准步骤（控制在 80~120 行）
├─ references/        # 第二层：按需渐进加载的细分领域规范、正反例与字段字典
│  └─ *.md
└─ scripts/
   └─ lyzhi.mjs       # 第三层：独立自包含的零依赖 Node 18+ 执行脚本（LF 换行符）
```

### 3.1 第一层：`SKILL.md` 四要素
1. **YAML Frontmatter 决定激活率**：未加载正文前智能体仅读取 `name` 与 `description`。`description` 必须写清触发场景词、负责字段及相邻技能分流说明。
2. **核心铁律置顶（Guardrails First）**：正文第一屏固定声明不可违背约束（先读后改、增量合并、脱敏红线、默认存草稿）。
3. **渐进式披露（Progressive Disclosure）**：长篇分类词表、写作范例拆入 `references/` 按需查阅，避免挤占上下文注意力。
4. **MCP 优先 + 零依赖 CLI 兜底**：优先调用已挂载的 `lyzhi` MCP 工具；未配 MCP 时执行 `node "<skill-dir>/scripts/lyzhi.mjs"`。

### 3.2 第二层：`references/` 编写准则
- 单一主题单文件，提供推荐写法与违规反例对照（Good vs Bad）。
- 所有枚举、字数上限、数组长度限制必须与主仓 `@aiwelink/contracts` 严格一致。

### 3.3 第三层：执行脚本与多目录同步
- 仅使用 Node.js >= 18 原生 API（`fetch`、`node:fs` 等），保持**零第三方 npm 依赖**。
- 修改 `bin/lyzhi.mjs` 后同步复制到三个 `skills/*/scripts/lyzhi.mjs`，确保单技能独立安装时仍可运行。
- 所有 `.mjs` 脚本必须保持 Unix **`LF`** 换行符，防止 macOS / Linux 下 `#!/usr/bin/env node` 因 `\r` 执行失败。

---

## 4. 四道平台安全护栏

1. **最小权限网关**：后端 `AgentAuthGuard` 默认拦截所有未标注 `@AgentScope` 的账户与管理接口。
2. **增量防误删**：简历经历默认走 `appendExperiences` 增量合并，服务修改支持局部 `PATCH`。
3. **审核与资金本人确认**：提审必进 `pending_review` 平台审核队列；锁单预约、签署《服务约定卡》与支付仅返回确认链接由本人在浏览器完成。
4. **本地隐私不出境**：严禁读取或上传 `.env*`、私钥证书、Token 或未脱敏私有源代码。
