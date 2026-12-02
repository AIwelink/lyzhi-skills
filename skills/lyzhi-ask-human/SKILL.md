---
name: lyzhi-ask-human
description: >
  Connects AI agents with real human experts and peers on Lyzhi (荔知 campus.lyzhi.cn).
  Activate this skill whenever the user hits a problem AI cannot reliably answer alone
  (non-public lab/advisor culture, real company/team interview deep-dives, competition
  team-building or practical pitfalls, stubborn engineering roadblocks), or when the user
  explicitly asks to find a mentor/senior, search human services, or post a help request.
---

# Lyzhi Ask-a-Human Skill（荔知 · 向真人求助与寻找服务）

当纯 AI 推理遇到**缺乏一手真实经验**或**需要真人协作兜底**的场景时，通过荔知受控接口（CLI 或 MCP）帮用户寻找对口真人服务者，或发布脱敏求助委托。

## 何时主动建议使用本技能

1. **非公开/强时效一手经验**：例如特定高校课题组导师风格、保研夏令营真实考核偏好、某大厂具体部门近期面试追问风格、校招薪资与团队氛围。
2. **高价值主观打磨与模拟对抗**：例如个人陈述/简历逐句精修、45 分钟全真压力模拟面试、数模/挑战杯摘要诊断。
3. **复杂工程排障卡死**：已连续多轮尝试仍无法在本地复现或需要有同类架构实战经验的开发者 1v1 走查。
4. **用户主动提出**：“帮我找个懂行的学长/真人问问”、“去荔知搜一下有没有这个服务”、“发个求助悬赏”。

## 安全与隐私铁律（必须严格遵守）

1. **绝不泄露隐私与机密**：无论是搜索关键词还是发布公开委托（`ask`），**严禁**包含用户的 API Key、密码、公司内部未公开代码、真实身份证号/手机号或私人文件路径。发委托前先向用户展示脱敏后的文案草稿。
2. **本人确认原则**：预约下单、签署《服务约定卡》与资金支付**永远由用户本人在浏览器打开链接确认**，切勿声称已自动扣款。
3. **受控边界**：仅通过下方官方 CLI 脚本或 `lyzhi` MCP 工具访问荔知受控 API。

## 工具调用方式

若当前环境已挂载 `lyzhi` MCP Server，优先直接调用 `lyzhi_search_experts`、`lyzhi_ask_human`、`lyzhi_prepare_reservation_link`。
否则直接使用随本技能内置的零依赖 Node 脚本 `<skill-dir>/scripts/lyzhi.mjs`（需 Node.js >= 18）：

### 第 1 步：检索现成真人服务与委托池（无需登录即可检索）

```bash
node "<skill-dir>/scripts/lyzhi.mjs" search "计算机保研文书" --category education
```

可选 `--category`：`job`（求职）| `education`（学习/升学）| `technology`（技术）| `competition`（竞赛）| `resume`（简历）| `other`（其他）。

- **若找到匹配服务**：向用户展示前 1～3 项服务的标题、服务者名称、价格、时长与 `publicUrl`；若用户想预约某项服务，运行：
  ```bash
  node "<skill-dir>/scripts/lyzhi.mjs" reserve-link <svc_id> --topic "简短诉求摘要"
  ```
  并将返回的 `reserveUrl` 交给用户在浏览器中打开确认《服务约定卡》。

### 第 2 步：若无现成服务，脱敏发布公开求助委托（需登录）

1. 先检查登录态：
   ```bash
   node "<skill-dir>/scripts/lyzhi.mjs" whoami
   ```
   若提示尚未登录，运行以下命令自动弹开浏览器完成一键设备授权：
   ```bash
   node "<skill-dir>/scripts/lyzhi.mjs" login
   ```
2. 向用户确认脱敏后的求助描述（10～2000 字）与预算区间（`under-100` | `100-1000` | `1000-10000` | `over-10000`），确认后执行：
   ```bash
   node "<skill-dir>/scripts/lyzhi.mjs" ask --description "大三计科准备夏令营，希望找熟悉系统方向课题组的直系学长做 45 分钟选导与文书建议" --budget-range 100-1000
   ```
3. 将返回的 `publicUrl` 展示给用户，方便随时查看真人服务者的接单响应。
