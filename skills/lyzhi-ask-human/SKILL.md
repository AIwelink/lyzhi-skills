---
name: lyzhi-ask-human
description: >
  Connects AI agents with real human experts and peers on Lyzhi (荔知 campus.lyzhi.cn).
  Activate this skill whenever the user hits a problem AI cannot reliably answer alone
  (non-public lab/advisor culture, real company/team interview deep-dives, competition
  team-building or practical pitfalls, stubborn engineering roadblocks), or when the user
  explicitly asks to find a mentor/senior, inspect a provider's resume, search human
  services by keyword/tag, or post a desensitized help request.
---

# Lyzhi Ask-a-Human Skill（荔知 · 向真人求助与寻找对口服务）

当纯 AI 推理遇到**缺乏一手真实经验**或**需要真人 1v1 协作兜底**的盲区时，通过荔知受控接口（MCP 或 CLI）帮用户精准匹配在售真人服务、核验候选服务者的能力简历，或发布脱敏公开求助委托。

## 何时主动建议使用本技能

1. **非公开/强时效一手经验**：例如特定高校课题组导师风格、保研夏令营真实考核偏好、某大厂具体部门近期面试追问风格、校招转正率与团队氛围。
2. **高价值主观打磨与模拟对抗**：例如个人陈述/简历逐句精修、45 分钟全真压力模拟面试、数模/挑战杯摘要诊断。
3. **复杂工程排障卡死**：已连续多轮尝试仍需有同类架构实战经验的真人开发者共享屏幕走查。
4. **用户主动提出**：“帮我找个懂行的学长/真人问问”、“去荔知按标签搜一下服务”、“看看这位学长的简历靠不靠谱”、“发个求助委托”。

## 安全与隐私铁律（必须严格遵守）

1. **绝不泄露隐私与机密**：无论是检索关键词还是发布公开委托（`ask`），**严禁**包含用户的 API Key、密码、公司内部未公开代码、真实身份证号/手机号或私人文件路径。发委托前必须先向用户展示脱敏草稿（参考 [`references/request-writing-guide.md`](./references/request-writing-guide.md)）。
2. **双向匹配核验**：推荐服务前，主动核对服务详情与服务者简历，确保用户的诉求命中该服务的「合适人群（`audience`）」且未触碰「不合适人群（`notAudience`）」或代写红线。
3. **本人确认原则**：预约锁单、签署《服务约定卡》与资金支付**永远由用户本人在浏览器打开链接确认**，切勿声称已自动下单或扣款。

---

## 标准调用流程

若当前环境已挂载 `lyzhi` MCP Server，优先调用 `lyzhi_search_experts`、`lyzhi_get_expert_resume`、`lyzhi_ask_human`、`lyzhi_prepare_reservation_link`。  
否则使用随本技能内置的零依赖 Node 脚本 `<skill-dir>/scripts/lyzhi.mjs`（需 Node.js >= 18）：

### 第 1 步：多维检索在售真人服务（无需登录即可检索）

支持按关键词、`--tag`（细分标签）、`--category`（大类）与 `--price-max-cents`（预算上限，单位分）组合搜索：

```bash
# 按关键词 + 大类搜索
node "<skill-dir>/scripts/lyzhi.mjs" search "计算机保研文书" --category education

# 按细分标签 + 预算上限（如 <= 150 元即 15000 分）精准召回
node "<skill-dir>/scripts/lyzhi.mjs" search "模拟面试" --tag "秋招后端" --price-max-cents 15000
```

可选 `--category`：`job`（求职）| `education`（学习/升学）| `technology`（技术）| `competition`（竞赛）| `resume`（简历）| `other`（其他）。

### 第 2 步：深看候选服务者的公开能力简历（按需核验背书）

找到感兴趣的服务后，可通过返回结果中的 `providerId`（`usr_...`）读取该服务者的完整公开简历（含一句话定位、核心技能、项目/科研/实习经历）：

```bash
node "<skill-dir>/scripts/lyzhi.mjs" provider usr_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

结合服务卡片与服务者履历，向用户客观呈现 1～3 位最匹配的真人人选、价格、时长及匹配理由。

### 第 3 步：生成本人确认的《服务约定卡》预约链接

当用户选定某项服务（`svc_...`）准备预约时，把已梳理清楚的诉求摘要填入 `--topic`：

```bash
node "<skill-dir>/scripts/lyzhi.mjs" reserve-link svc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx \
  --topic "大三计科准备夏令营，已有初版简历，希望重点梳理系统方向选导梯队与个人陈述结构"
```

将生成的 `reserveUrl` 交给用户在浏览器中打开核对并确认预约。

### 第 4 步：若无现成匹配服务，脱敏发布公开求助委托（需登录）

1. 检查登录态（未登录则执行 `auth login` 自动跳转网页端一键授权，支持勾选细分权限与有效期）：
   ```bash
   node "<skill-dir>/scripts/lyzhi.mjs" auth status --verify
   node "<skill-dir>/scripts/lyzhi.mjs" auth login
   ```
2. 按 [`references/request-writing-guide.md`](./references/request-writing-guide.md) 帮用户起草脱敏求助描述（10～2000 字）与预算区间（`under-100` | `100-1000` | `1000-10000` | `over-10000`），经用户确认后执行：
   ```bash
   node "<skill-dir>/scripts/lyzhi.mjs" ask \
     --description "Next.js + PostgreSQL 独立项目在高并发下出现偶发死锁，已排查索引与事务隔离级别，希望找熟悉 Drizzle/PG 锁机制的开发者 45 分钟屏幕共享协助定位思路" \
     --budget-range 100-1000
   ```
3. 将返回的 `publicUrl` 交给用户；后续可随时跟踪委托与只读预约进度（预约接单、拒单、签约与支付均由真人在返回的 `webDetailUrl` 网页完成）：
   ```bash
   node "<skill-dir>/scripts/lyzhi.mjs" request list
   node "<skill-dir>/scripts/lyzhi.mjs" reservation list --role all
   ```
