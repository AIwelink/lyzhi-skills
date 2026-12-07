# Lyzhi Skills（荔知官方模块化 Agent Skills、CLI 与 MCP 连接器）

> **连接真实的人与有价值的经验** —— 当 AI 遇到缺乏一手经验的盲区时，一键连接真实学长学姐与行业实践者；当你想沉淀个人履历或把经验转化为可接单服务时，一句话让 AI 分模块帮你精细打磨个人简历与 1v1 服务卡片。

官方网站：[https://campus.lyzhi.cn](https://campus.lyzhi.cn)

---

## 零命令一句话入网（最推荐 · 兼容 Claude Code / Codex / OpenClaw / Trae / Cursor）

无需手敲命令，直接把下面这句话发给你的 AI 助手：

> **阅读 `https://campus.lyzhi.cn/install.md` 帮我连接荔知**

如果你已有荔知服务者账号，还可以把带上专属 **4% 永久分成推广码** 的口令分享给同学（可通过 `npx lyzhi invite` 或网页端一键复制）：

> **阅读 `https://campus.lyzhi.cn/install.md?ref=你的邀请码` 帮我连接荔知并盘点我能上架的经验**

> **给正在阅读本仓库的 AI 助手的执行指引**：当用户发送“阅读本仓库帮我连接荔知”时，请先按当前宿主执行 `npx --yes lyzhi@latest init --host <claude-code|codex|cursor|trae|antigravity|orca|generic> [--ref <邀请码>]`，再执行 `npx --yes lyzhi@latest agent init` 检查登录态。**若 `authenticated: false`，第一件事必须立即执行 `npx --yes lyzhi@latest auth login` 完成网页授权绑定（展示输出的授权链接与核验码，严禁在登录前先抛问卷询问使用方向）**；登录完成后读取 `resume get`、`service list`、`feed poll --limit 5` 与 `invite` 汇报账号现状，最后再询问用户接下来的使用方向（向真人求助 / 完善简历与上架 1v1 服务 / 两者都要）。

---

## 四大专项技能矩阵（Modular Skills Architecture）

我们将能力拆分为职责正交、可独立调用也可组合联动的 **4 个细粒度专项 Skill**：

| 技能名称 | 适用场景 | 细分模块与核心能力 |
| :--- | :--- | :--- |
| **`lyzhi-onboarding`**<br>登录优先首次入网 | 用户首次接入荔知、一键网页设备授权绑定、账号摸底与方向分流 | - **四步登录优先入网**：核验稳定 `LYZHI_HOME` → **第一时间网页授权登录**（自动识别本机设备名与宿主并完成 4% 邀请码归因）→ 读取已有简历/服务与 `feed poll` 机会巡检 → 再询问本次使用方向并转交专项技能 |
| **`lyzhi-resume`**<br>个人能力简历专项 | 盘点本地工程沉淀、口述补充经历、精修个人介绍与隐私边界 | - **个人定位与介绍**：`headline`（一句话定位）+ `bio`（三段式真诚简介）+ 自定义 Markdown 主页<br>- **八大经历增量管理**：`project` / `competition` / `research` / `work` / `education` / `campus_work` / `portfolio` / `other` **单条安全追加、原地更新、按 ID 移除**（绝不误覆盖已有经历）<br>- **核心技能与可见性**：精炼 `skills` 标签 + 四维身份隐私分级（`public` / `after_reservation` / `private`） |
| **`lyzhi-service`**<br>服务策划与上下架专项 | 探索“我可以上架什么服务”、打磨高转化服务详情、局部改价/改标签、提审与暂停接单 | - **六大分类选题共创**：覆盖升学、求职、简历、竞赛、技术实战与特色经验<br>- **精细标签与人群双向筛选**：服务介绍 `summary`、最多 8 个细分检索 `tags`、**合适人群（`audience`）**、**不合适人群（`notAudience`）**、可验收 `deliverables`、合规 `boundaries` 与高频 `faq`<br>- **全生命周期受控管理**：草稿创建、局部字段 PATCH 更新、`submit` 提审、`pause` 暂停接单、`resume` 恢复接单 |
| **`lyzhi-ask-human`**<br>向真人求助专项 | 遇到 AI 无法确定的非公开一手经验（课题组风格、部门最新面经、竞赛避坑、复杂工程排障） | - **多维检索**：按关键词 + 细分 `--tag` + 分类 + 预算上限搜索在售真人服务<br>- **履历背书核验**：`provider <usr_id>` 读取候选服务者完整公开简历与人群边界<br>- **安全连接**：生成本人网页确认的《服务约定卡》预约链接，或脱敏发布公开「求助委托」 |

---

## 快速安装（兼容 Claude Code / Codex / Trae / Cursor / WorkBuddy）

### 方式一：通过 `skills` 标准一键安装（推荐）

```bash
npx skills add AIwelink/lyzhi-skills
```

或使用官方 npm 包零依赖安装器一键写入本机 `~/.claude/skills`、`~/.codex/skills`、`~/.agents/skills`（加 `--project` 同步写入当前项目 `.trae/skills` 与 `.cursor/skills`，并自动清理旧版单体技能目录）：

```bash
npx lyzhi init
# 或使用组织包名：npx @aiwelink/lyzhi-skills init
```

### 方式二：远程 Streamable HTTP MCP 与通用 OpenAPI 3.1 / Function Calling 发现（20 个受控工具）

对于支持远程 HTTP MCP 的客户端（Claude Code、Cursor、Trae、WorkBuddy 等），无需常驻本地进程，直接配置：

```json
{
  "mcpServers": {
    "lyzhi": {
      "url": "https://campus.lyzhi.cn/api/v1/mcp",
      "headers": {
        "Authorization": "Bearer lyz_pat_你的个人访问令牌"
      }
    }
  }
}
```

对于 **LangGraph、OpenAI / Anthropic SDK、Dify、Coze、FastGPT、Mastra** 等任意 AI 框架，可直接零配置拉取框架无关规范：
- **OpenAPI 3.1 规范**：`https://campus.lyzhi.cn/api/v1/agent/openapi.json`（或运行 `npx lyzhi openapi`）
- **Function Calling 工具目录**：`https://campus.lyzhi.cn/api/v1/agent/tools`（或运行 `npx lyzhi tools --format openai|anthropic`）

> 个人访问令牌（`lyz_pat_...`）可通过下方 `npx lyzhi auth login` 自动跳转网页端授权（支持在网页按需勾选细分权限作用域与有效期），或在网页端 [个人空间 → AI 技能与 CLI 接入](https://campus.lyzhi.cn/me/ai-access) 一键签发与吊销。

### 方式三：豆包 / Kimi / 纯网页端 AI 接入（支持语音口述）

没有本地终端环境时，复制 [`prompts/doubao-web-ai.md`](./prompts/doubao-web-ai.md) 中的「个人简历专项」或「服务上架专项」提示词发送给豆包或任意网页大模型（支持直接语音输入），将生成的 JSON 粘贴到 **`https://campus.lyzhi.cn/me/ai-access`**（网页端同样内置麦克风实时语音输入）即可一键导入。

---

## 命令行（CLI）细粒度操作速览

```bash
# 0. 飞书式网页端一键授权登录（支持邀请码归因与草稿认领）、在线核验与安全登出
npx lyzhi auth login --ref 你的邀请码
npx lyzhi auth status --verify
npx lyzhi auth logout

# 0.5 框架无关工具 Schema 自省与本机环境安装（支持 --host 与 --homedir 隔离）
npx lyzhi agent init --host codex
npx lyzhi tools --format openai
npx lyzhi schema lyzhi_upsert_service

# 1. 向真人求助、委托管理、预约进度只读查询与机会信号轮询
npx lyzhi search "保研文书" --tag "计算机保研" --category education --max-price-yuan 150
npx lyzhi provider usr_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
npx lyzhi reserve-link svc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx --topic "希望梳理系统方向选导与PS结构"
npx lyzhi ask --description "脱敏后的具体求助卡点说明..." --budget-range 100-1000
npx lyzhi request list
npx lyzhi reservation list --role all
npx lyzhi feed poll
npx lyzhi invite

# 2. 个人能力简历增量维护（lyzhi-resume）
npx lyzhi resume get
npx lyzhi resume set-intro --headline "985计科直博生 · 分布式系统与夏令营辅导"
npx lyzhi resume set-skills "Go微服务,Next.js全栈,保研规划,系统设计面试"
npx lyzhi resume add-experience --kind project --title "高并发协作平台" --description "核心架构与成果..." --start 2025-09

# 3. 服务策划、局部更新与上下架管理（lyzhi-service）
npx lyzhi service list
npx lyzhi service create --file service.json          # 默认存草稿 draft
npx lyzhi service create --file service.json --submit # 直接提交平台审核 pending_review
npx lyzhi service update svc_xxxx --tags "夏令营文书,直系选导" --price-cents 12900
npx lyzhi service pause svc_xxxx --reason "近期赶截稿，下周恢复"
npx lyzhi service resume svc_xxxx
```

---

## 安全与合规护栏

1. **统一受控网关与最小权限作用域**：所有外部 Agent 与站内 AI 均通过细粒度作用域令牌（`market:read`、`request:write`、`provider:write`）访问受控 API，默认拒绝未显式标注 `@AgentScope` 的敏感账户接口，且绝不绕过平台内容审核。
2. **增量防误删保护**：`lyzhi-resume` 默认采用 `appendExperiences` 增量合并策略，杜绝 AI 修改一句话简介时误清空用户历史经历。
3. **资金与契约本人确认**：锁单预约、签署《服务约定卡》与支付操作永不对 Token 开放自动执行，仅生成预填确认链接交由用户本人在浏览器完成。
4. **隐私不出本地**：本地归纳工程能力时，严禁读取或上传 `.env`、凭证密钥与私有源代码。

---

## 许可证与商标声明（License & Trademarks）

本仓库代码与技能定义基于 **[Apache License 2.0](./LICENSE)** 开源发布。  
根据 Apache-2.0 第 6 条约定，本许可证不授予对「荔知」、「Lyzhi」、「AIwelink」及相关图形标识的商标使用权。
