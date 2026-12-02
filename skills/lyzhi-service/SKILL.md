---
name: lyzhi-service
description: >
  Brainstorms, structures, creates, updates, submits, pauses, and resumes 1v1 human services
  on Lyzhi (荔知 campus.lyzhi.cn). Activate this skill whenever the user asks what services
  they can publish ("我可以上架什么服务"), wants to package their expertise into a paid/free
  consultation or mentoring service, or wants to edit specific service fields including
  service summary, category, granular tags, target audience (合适人群), non-target audience
  (不合适人群), deliverables, boundaries, process steps, pricing, or FAQ.
---

# Lyzhi Service Skill（荔知 · 服务策划与上下架专项）

帮助用户回答 **“我的经验可以上架什么服务？”**，并将零散经验打磨为**定位清晰、标签精准、人群匹配明确、边界合规**的 1v1 服务卡片，支持草稿创建、局部字段微调、提交审核与接单开关管理。

## 核心护栏与平台规则

1. **严守学术诚信与合规底线**：
   - 荔知鼓励**真实经验分享、思路诊断、架构走查、模拟面试与文书修改建议**。
   - **严禁上架**：论文/作业/毕设代写、代码/实验代做、考试替考或泄题、承诺“保过/包录取/内推包进”等违规服务。
2. **高度重视「合适人群」与「不合适人群」**：
   - 优秀的荔知服务不仅写清 **`audience`（合适人群）**，更要主动写明 **`notAudience`（不合适人群）** 与 **`boundaries`（服务边界）**——提前劝退预期错配的买家，能避免 90% 以上的履约纠纷。
3. **默认草稿保护，审核受控**：
   - 默认保存为草稿（`draft`），返回网页预览与编辑链接；仅在用户明确表示“直接提交审核”时传入 `--submit` / `submitForReview: true` 进入 `pending_review`（由平台审核通过后正式上架，任何 AI 无法绕过审核直接发布）。

---

## 模块化参考指南（按需查阅）

在帮用户选题或填写具体字段时，查阅对应的专项手册：

- **可以上架什么服务？六大分类选题库、定价时长参考与细分 `tags` 指南**  
  详见 [`references/service-ideation-and-tags.md`](./references/service-ideation-and-tags.md)
- **合适人群（`audience`）、不合适人群（`notAudience`）、可验收交付物与合规边界写法**  
  详见 [`references/audience-and-boundaries.md`](./references/audience-and-boundaries.md)
- **标准履约流程（`processSteps`）、沟通时段、高频 `faq` 模版与完整 JSON 示例**  
  详见 [`references/process-and-faq.md`](./references/process-and-faq.md)

---

## 标准执行流程

### 第 1 步：读取个人简历与现有服务列表

优先调用 `lyzhi` MCP 工具（`lyzhi_get_my_resume` + `lyzhi_list_my_services`），或运行内置脚本 `<skill-dir>/scripts/lyzhi.mjs`：

```bash
# 检查登录态（未登录则运行 login 打开浏览器一键授权）
node "<skill-dir>/scripts/lyzhi.mjs" whoami
node "<skill-dir>/scripts/lyzhi.mjs" login

# 读取已有简历素材与名下已有服务（避免重复创建）
node "<skill-dir>/scripts/lyzhi.mjs" resume get
node "<skill-dir>/scripts/lyzhi.mjs" service list
```

> **衔接提示**：若发现用户的个人能力简历（`headline` / `experiences`）完全为空，建议先配合 **`lyzhi-resume`** 补齐基础简历，因为买家与 AI 搜索服务时高度依赖服务者的真实履历背书。

### 第 2 步：服务选题共创（回答“我可以上架什么服务？”）

结合用户的技术栈、竞赛/升学/求职经历或语音口述，参考 [`references/service-ideation-and-tags.md`](./references/service-ideation-and-tags.md)，遵循 **「切口小、痛点准、单次 30～60 分钟可闭环交付」** 原则，向用户提案 **2～3 个差异化服务选题**供挑选。

### 第 3 步：结构化打磨全维度字段并预览确认

选定选题后，生成包含以下核心维度的清晰草稿向用户确认：

- **基础展示**：`title`（<=40 字）、`summary`（一句话服务介绍 <=80 字）、`category`（六选一）
- **精准检索标签（`tags`）**：1～8 个高意图细分词（每项 <=24 字，如 `["夏令营文书", "直系选导", "系统方向", "模拟面试"]`）
- **规格定价**：`priceCents`（单位为**分**，例如 `12900` 代表 ¥129.00；`0` 代表免费公益交流）、`durationMinutes`（如 `45` 或 `60`）
- **人群双向筛选**：
  - `audience`（合适人群，1～10 条）：处于什么阶段、带着什么具体材料或卡点的人最适合约
  - `notAudience`（不合适人群，1～5 条）：伸手党、期望代写代做、方向完全不匹配或期望保过的人请勿拍
- **契约与边界**：
  - `deliverables`（具体交付物，1～8 条）：必须具体可量化（写入平台 7 天《服务约定卡》）
  - `boundaries` & `excludedItems`：明确只做指导/诊断/复盘，不代写、不代做、不承诺结果
- **履约与答疑**：`processSteps`（3～5 步）、`communicationHours`（方便接单时段）、`faq`（2～4 组常见问答）

### 第 4 步：执行创建、局部更新或上下架管理

#### 1) 创建新服务（默认存草稿；加 `--submit` 直接提审）
```bash
node "<skill-dir>/scripts/lyzhi.mjs" service create --file service.json
node "<skill-dir>/scripts/lyzhi.mjs" service create --file service.json --submit
```

#### 2) 局部修改已有服务（无需重传全部字段，未传字段自动保留！）
```bash
# 快速修改标签、价格或沟通时段
node "<skill-dir>/scripts/lyzhi.mjs" service update svc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx \
  --tags "Next.js架构,代码走查,独立开发,性能优化" \
  --price-cents 15900

# 或通过补丁 JSON 精细更新合适人群/不合适人群/FAQ
node "<skill-dir>/scripts/lyzhi.mjs" service update svc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx \
  --file service-patch.json --submit
```

#### 3) 单独提交审核 / 暂停接单 / 恢复接单
```bash
# 草稿确认无误后提交平台审核
node "<skill-dir>/scripts/lyzhi.mjs" service submit svc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# 考试周/截稿期繁忙时一键暂停接单
node "<skill-dir>/scripts/lyzhi.mjs" service pause svc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx --reason "近期赶顶会截稿，下周恢复接单"

# 恢复正常接单
node "<skill-dir>/scripts/lyzhi.mjs" service resume svc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

操作完成后，务必删除本地临时 JSON 文件，并将返回的 `editUrl`（服务编辑页）与 `publicUrl` 交给用户。
