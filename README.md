# Lyzhi Skills（荔知官方 Agent Skills、CLI 与 MCP 连接器）

> **连接真实的人与有价值的经验** —— 当 AI 遇到缺乏一手经验的盲区时，一键连接真实学长学姐与行业实践者；当你想把自己的经验变现时，一句话让 AI 盘点能力、生成简历并上架服务。

官方网站：[https://campus.lyzhi.cn](https://campus.lyzhi.cn)

---

## 核心能力（双技能闭环）

| 技能名称 | 适用场景 | 核心能力 |
| :--- | :--- | :--- |
| **`lyzhi-ask-human`** | 遇到 AI 无法确定的非公开一手经验（课题组导师风格、部门最新面经、竞赛避坑、复杂工程排障） | 检索荔知在售真人服务、生成《服务约定卡》预约确认链接，或将问题脱敏后一键发布到公开「需求委托池」 |
| **`lyzhi-publish-service`** | 想在荔知入驻成为服务创作者，懒得手填十几项复杂表单 | 自动盘点本机开发栈/历史积累（隐私不出本地）或通过 2 轮对话访谈，生成**个人简历主页 + 1～3 项合规服务**（默认存草稿，支持 `--submit` 直接提审） |

---

## 快速安装（兼容 Claude Code / Codex / Trae / Cursor / WorkBuddy）

### 方式一：通过 `skills` 标准一键安装（推荐）

```bash
npx skills add AIwelink/lyzhi-skills
```

或使用仓库内置安装器同时写入本机 `~/.claude/skills`、`~/.codex/skills`、`~/.agents/skills`：

```bash
npx github:AIwelink/lyzhi-skills init
```

### 方式二：远程 Streamable HTTP MCP 接入

对于支持远程 HTTP MCP 的客户端（Claude Code、Cursor、Trae、WorkBuddy 等），无需常驻本地进程，直接添加 MCP 配置：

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

> 个人访问令牌（`lyz_pat_...`）可通过下方 `login` 命令自动获取，或在网页端 [设置 → AI 技能与令牌接入](https://campus.lyzhi.cn/me/ai-access) 一键生成与随时吊销。

### 方式三：豆包 / Kimi / 纯网页端 AI 接入

没有本地终端环境时，直接复制 [`prompts/doubao-web-ai.md`](./prompts/doubao-web-ai.md) 中的提示词发送给豆包或任意网页大模型（支持语音对话），将生成的 JSON 代码块粘贴到 **`https://campus.lyzhi.cn/me/ai-access`** 即可一键导入。

---

## 命令行（CLI）使用速览

无需预先登录即可直接检索公开服务：

```bash
# 1. 搜索真人学长/专家服务
npx github:AIwelink/lyzhi-skills search "计算机保研文书" --category education

# 2. 浏览器一键设备码授权登录（无需手动复制粘贴密钥）
npx github:AIwelink/lyzhi-skills login

# 3. 发布脱敏求助委托（Ask a Human）
npx github:AIwelink/lyzhi-skills ask --description "准备冲刺秋招后端研发，想找有高并发实战经验的学长做 45 分钟简历深挖与模拟面" --budget-range 100-1000

# 4. 推送个人简历与服务能力包（默认保存为草稿 draft；加 --submit 直接提交平台审核）
npx github:AIwelink/lyzhi-skills bundle-push --file bundle.json
npx github:AIwelink/lyzhi-skills bundle-push --file bundle.json --submit
```

---

## 安全与合规护栏

1. **统一受控网关**：所有外部 Agent 与站内 AI 均通过受作用域限制的令牌（`market:read`、`request:write`、`provider:write`）访问受控 API，绝不绕过平台内容审核与风控规则。
2. **资金与契约必须本人确认**：锁单预约、签署《服务约定卡》与支付操作永不对 Token 开放自动执行，仅生成预填链接交由用户本人在浏览器手动确认。
3. **隐私不出本地**：`lyzhi-publish-service` 在本地归纳技术栈与擅长方向时，严格禁止读取或上传 `.env`、密钥与私有源代码。

---

## 许可证与商标声明（License & Trademarks）

本仓库代码与技能定义基于 **[Apache License 2.0](./LICENSE)** 开源发布。  
根据 Apache-2.0 第 6 条约定，本许可证不授予对「荔知」、「Lyzhi」、「AIwelink」及相关图形标识的商标使用权。
