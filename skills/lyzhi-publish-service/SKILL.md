---
name: lyzhi-publish-service
description: >
  Summarizes a user's technical/academic strengths from their local AI workspace or
  natural-language/voice conversation, builds a structured Lyzhi (荔知 campus.lyzhi.cn)
  personal resume profile and 1-3 compliant consulting/mentoring services, and publishes
  them as drafts or submits them for review via Lyzhi's controlled API/MCP/CLI.
---

# Lyzhi Publish-Service Skill（荔知 · 自动盘点能力生成简历与上架服务）

帮助用户用**一句话或一次简短对话**，把自己在 Codex / Claude Code / Trae / WorkBuddy 里的实战积累（或口述经历）转化为荔知平台上的**结构化个人简历主页**与**可售标准服务**。

## 核心工作流（三步闭环）

### Step 1：采集与提炼个人能力（双模式自适应）

- **模式 A（本地工作区自省 —— 当用户说“看看我会什么，帮我发服务到荔知”）**：
  1. 仅在本地读取非敏感元信息（如项目结构、`package.json` / `pyproject.toml` / `Cargo.toml` 技术栈、`git log --author` 提交主题或用户公开文档），**严禁读取或上传 `.env`、密钥、私有商业源码或涉密客户名称**。
  2. 归纳出用户的核心能力方向（例如：全栈 Next.js + PostgreSQL 架构、AI Agent 工具链、算法竞赛、保研/校招实战等）。
- **模式 B（对话 / 语音口述访谈 —— 当用户直接口述或未开放本地目录）**：
  1. 用最多 **2～3 个简短自然的问题**补齐关键要素：
     - 你的专业背景/阶段与最拿手的 1～2 段代表性经历是什么？
     - 如果学弟学妹或同行约你 1v1 交流（如 45 或 60 分钟），你能帮对方产出什么具体结果？心理预期定价是多少（如 ¥99 / ¥149 / 免费交流）？什么时间段方便沟通？

### Step 2：组装契约级能力包并向用户预览确认

在调用推送接口前，请先阅读 `<skill-dir>/references/schema-and-compliance.md` 了解严格的字段字数限制与平台合规红线（**严禁包含“代写、代做、代打、包过、保证录取/拿到 offer”**，服务边界自动包含诚信声明）。

先读取用户线上已有简历与服务，避免重复创建：
```bash
node "<skill-dir>/scripts/lyzhi.mjs" bundle-get
```
*(若尚未登录，先运行 `node "<skill-dir>/scripts/lyzhi.mjs" login` 弹出网页一键确认授权。)*

然后向用户展示清晰的 Markdown 预览摘要：
1. **个人简历主页**：一句话标题（`headline`）、简介（`bio`）、核心技能标签（`skills`）、代表经历（`experiences`）；
2. **拟创建/更新的服务卡片**：标题、时长、定价、具体交付物（`deliverables`）与适用人群；
3. **询问发布方式**：是**「保存为草稿去网页预览（默认推荐）」**，还是**「直接提交平台审核（`--submit`）」**？

### Step 3：通过受控接口推送至荔知

若已挂载 `lyzhi` MCP Server，调用 `lyzhi_publish_creator_bundle`（默认 `submitForReview: false`，仅当用户明确要求直接提审时传 `true`）。

若使用内置 CLI 脚本，将 JSON 写入临时文件（或通过标准输入传入）执行：

```bash
# 默认：保存为草稿（draft）并返回网页预览编辑链接
node "<skill-dir>/scripts/lyzhi.mjs" bundle-push --file lyzhi-bundle.json

# 当用户明确指令直接提交平台审核（pending_review）时：
node "<skill-dir>/scripts/lyzhi.mjs" bundle-push --file lyzhi-bundle.json --submit
```

推送成功后，将返回的 `providerProfileEditUrl`、`providerPublicUrl` 以及每项服务的 `editUrl` 完整展示给用户（并在本地清理临时 JSON 文件）。
