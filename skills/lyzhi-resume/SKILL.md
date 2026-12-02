---
name: lyzhi-resume
description: >
  Builds, refines, and incrementally maintains a user's personal capability resume on Lyzhi
  (荔知 campus.lyzhi.cn). Activate this skill whenever the user wants to summarize their
  personal introduction (headline/bio), extract skills or projects from their local coding
  workspace/history, add or edit specific experiences (education, project, competition,
  research, internship/work, campus_work, portfolio, other), or configure resume privacy
  visibility. For listing or editing paid 1v1 services, pair or switch to `lyzhi-service`.
---

# Lyzhi Resume Skill（荔知 · 个人能力简历专项）

把用户在本地项目中的工程沉淀、科研竞赛履历或口述经历，结构化沉淀为荔知平台上的**个人能力简历主页**，并支持对**个人介绍、核心技能、八大类经历**做安全的单点增量维护。

## 核心铁律（执行前必读）

1. **先读后改，默认增量，严禁误删**：
   - 修改任何内容前，**必须先读取当前简历**（MCP `lyzhi_get_my_resume` 或 CLI `resume get`）。
   - 新增或修改单条经历时，**必须使用 `appendExperiences`（或 CLI `resume add-experience`）**，切勿使用 `replaceExperiences` 全量覆盖，除非用户明确要求“清空重写整份简历”。
2. **隐私与脱敏红线**：
   - 盘点本地工程目录时，仅允许查看项目结构描述（如 `README.md`、`package.json`、`pyproject.toml`、`Cargo.toml`、`go.mod` 及公开架构特征）。
   - **严禁读取或上传** `.env*`、私钥证书、Token、公司内部未公开代号、客户敏感数据或未脱敏源码片段。
3. **默认草稿保护，确认后公开**：
   - 默认保存为草稿/不改变未公开状态（`publish: false`），将网页预览与编辑链接返回给用户；仅当用户明确要求“直接公开展示简历”时传入 `--publish` / `publish: true`。

---

## 模块化参考指南（按需查阅）

根据用户当前要打磨的简历模块，阅读对应细分规范：

- **个人定位与个人介绍（`headline` / `bio` / 自定义 Markdown 主页）**  
  详见 [`references/bio-and-headline.md`](./references/bio-and-headline.md)
- **八大经历分类详解与高信噪比写法（项目 / 竞赛 / 科研 / 实习工作 / 教育 / 校园任职 / 作品集 / 其他）**  
  详见 [`references/experiences-taxonomy.md`](./references/experiences-taxonomy.md)
- **核心技能提炼（`skills`）与身份隐私可见性分级（`fieldVisibility`）**  
  详见 [`references/skills-and-visibility.md`](./references/skills-and-visibility.md)

---

## 标准执行流程

### 第 1 步：检查登录态并读取现有简历

优先使用 `lyzhi` MCP 工具（`lyzhi_whoami` + `lyzhi_get_my_resume`）；若未配置 MCP，使用内置零依赖脚本 `<skill-dir>/scripts/lyzhi.mjs`：

```bash
# 查看当前登录账号；若未登录则执行 login 打开浏览器一键授权
node "<skill-dir>/scripts/lyzhi.mjs" whoami
node "<skill-dir>/scripts/lyzhi.mjs" login

# 读取现有简历（获取已有的 headline、bio、skills 及每条经历的 pex_... ID）
node "<skill-dir>/scripts/lyzhi.mjs" resume get
```

### 第 2 步：采集素材（支持自动盘点 + 口述访谈）

- **场景 A：用户说“总结一下我在这个项目/电脑里做过的东西写进简历”**  
  扫描当前工作区的核心技术栈、模块设计与工程亮点，提炼成 1～3 条脱敏后的 `project` 或 `portfolio` 经历草稿，以及匹配的 `skills` 标签。
- **场景 B：用户用自然语言或语音口述自己的背景**  
  即使用户表达口语化，也帮其梳理为：**一句话能力定位（`headline`）+ 真诚不浮夸的个人介绍（`bio`）+ 结构化经历条目**。若缺少关键时间段或具体成果，最多追问 2 个简短问题。

### 第 3 步：向用户预览拟变更项，确认后按粒度写入

根据变更范围选择最精确的子命令（或对应 MCP `lyzhi_patch_my_resume` 参数）：

#### 1) 仅更新一句话定位与个人介绍
```bash
node "<skill-dir>/scripts/lyzhi.mjs" resume set-intro \
  --headline "985 计科直博生 · 专注分布式系统工程与保研夏令营文书辅导" \
  --bio "曾获挑战杯国奖与两段一线互联网基础架构实习，擅长帮学弟学妹把零散课程设计提炼成经得起深挖的工程项目。"
```

#### 2) 仅更新核心技能标签（1～6 项，每项 <= 40 字）
```bash
node "<skill-dir>/scripts/lyzhi.mjs" resume set-skills "Go 微服务,Next.js 全栈,计算机保研规划,系统设计面试,科研论文绘图"
```

#### 3) 增量追加 1 条新经历（或传 `--id pex_...` 原地修改单条已有经历）
```bash
node "<skill-dir>/scripts/lyzhi.mjs" resume add-experience \
  --kind project \
  --title "高并发校园实时协作与服务预约平台" \
  --description "独立负责后端状态机、幂等防重与 Agent MCP 网关设计，支撑多角色履约闭环与毫秒级检索。" \
  --start 2025-09 \
  --end 2026-03 \
  --visibility public
```

#### 4) 按 ID 精确移除某条过时经历
```bash
node "<skill-dir>/scripts/lyzhi.mjs" resume remove-experience --id pex_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

#### 5) 批量组合更新（写入临时 JSON 后提交补丁，完成后删除临时文件）
```bash
node "<skill-dir>/scripts/lyzhi.mjs" resume patch --file resume-patch.json
# 若用户明确确认直接公开个人能力主页，追加 --publish
node "<skill-dir>/scripts/lyzhi.mjs" resume patch --file resume-patch.json --publish
```

### 第 4 步：交付预览链接与下一步衔接

写入成功后，将返回的 `providerProfileEditUrl`（个人主页编辑台）与 `providerPublicUrl`（公开主页）呈现给用户。  
若用户还希望基于这份简历**构思并上架可接单的 1v1 服务**，引导并切换到 **`lyzhi-service`** 技能继续完成服务策划。
