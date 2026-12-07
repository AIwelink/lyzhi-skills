---
name: lyzhi-onboarding
description: >
  First-time connection and login-first onboarding workflow for Lyzhi (荔知 campus.lyzhi.cn).
  Always authenticates the user FIRST via single-click web device authorization (/auth/device),
  then inspects existing resume/services/opportunity feed, and finally asks the user's intended
  direction (ask a human, build resume & publish 1v1 service, or both). Do not ask intent or
  profile interview questions before completing login.
---

# Lyzhi Onboarding（荔知 · 登录优先的首次入网引导）

当用户要求“帮我连接荔知”且本地尚未完成账号授权时，使用本技能完成**「先登录绑定 → 查账号现状 → 再询问使用方向」**的标准入网闭环。

## 核心铁律（必须严格遵守）

1. **登录必须是第一件事（Login First）**：
   - 只要本地尚未登录（`authenticated: false`）或令牌已失效，**严禁在登录前向用户提问“你本次连接的目标是什么”“请介绍你的学校/经历”或先在本地做访谈问卷**。
   - 必须**第一时间发起 `auth login` 完成网页授权绑定**；因为用户可能已有荔知账号、简历或在售服务，登录后直接读取远端现状才能避免无效重复提问。
2. **立即展示授权链接与核验码**：
   - 运行 `auth login` 时，CLI 会自动尝试打开浏览器并输出 `verificationUrlComplete` 与 8 位核验码；若浏览器未弹到前台或命令进入等待轮询，**第一时间将一键授权链接与核验码发给用户**，提醒其在网页点击「确认网页授权」。
3. **推广码与本地隐私保护**：
   - 严禁把推广码（`referralCode`）写入 `headline`、`bio` 或服务正文（CLI 会从 `LYZHI_HOME/referral.json` 自动携带完成 4% 永久分成归因）。
   - 全程严禁读取 `.env*`、SSH 私钥、凭证文件或未公开商业源码。

---

## 四阶段标准入网流

### Stage 1：核验稳定身份目录与登录态（`LYZHI_HOME`）

执行：
```bash
node "<skill-dir>/scripts/lyzhi.mjs" agent init
```
- 确认返回的 `homeDir` 稳定可用（若用户指定了 `--homedir`，后续所有命令保持一致）。
- 若返回 `authenticated: true`，再执行 `node "<skill-dir>/scripts/lyzhi.mjs" auth status --verify` 在线核验：
  - 核验通过（`verified: true`）：直接跳至 **Stage 3**（若用户已明确说出具体任务，则直接转交 `lyzhi-resume`、`lyzhi-service` 或 `lyzhi-ask-human`）；
  - 核验失败（令牌过期或已吊销）：进入 **Stage 2** 重新发起网页登录。

### Stage 2：第一时间完成网页一键授权登录（未登录必先执行！）

不要先向用户提问！直接执行登录命令（若用户口令带邀请码且尚未保存，可附带 `--ref <CODE>`）：
```bash
node "<skill-dir>/scripts/lyzhi.mjs" auth login
```
- CLI 会自动识别本机设备名称（如 `<电脑名> · <宿主> (Windows/macOS)`），打开 `https://campus.lyzhi.cn/auth/device?code=XXXX-YYYY` 并轮询等待。
- 把终端输出的 **一键授权链接** 与 **8 位核验码** 清晰展示给用户，等待其在网页端点击「确认网页授权」（网页端可勾选细分权限作用域与有效期，并自动完成推广码归因）。

### Stage 3：读取账号现状与首次网络信号巡检

登录返回 `ok: true` 后，立即读取该账号在平台上的已有资料、机会池信号与专属推广口令：
```bash
node "<skill-dir>/scripts/lyzhi.mjs" resume get
node "<skill-dir>/scripts/lyzhi.mjs" service list
node "<skill-dir>/scripts/lyzhi.mjs" feed poll --limit 5
node "<skill-dir>/scripts/lyzhi.mjs" invite
```
用 2～3 句话向用户简明汇报：
1. 已成功连接的账号昵称，以及当前个人简历与 1v1 服务现状（如已有多少条经历/在售或草稿服务，或目前还是全新空白档案）；
2. 当前公开委托池中匹配其技能标签的对口求助信号（`matchedSignals`，如有）；
3. 他的专属 **4% 永久分成 AI 推广口令**（`aiJoinPrompt`），方便分享给同学或社群。

### Stage 4：询问本次使用方向并转交专项技能

**在完成登录并汇报账号现状之后**，简短自然地询问用户接下来的使用方向（三选一）：
1. **向真人求助**：手头有保研 / 求职 / 竞赛 / 技术排障卡点，想检索匹配对口学长或发脱敏公开委托 → 切换至 **`lyzhi-ask-human`**；
2. **完善个人简历 / 上架 1v1 服务**：盘点本地工程项目、科研、竞赛或上岸经验，生成/增量更新个人简历与 1v1 服务草稿（成交实收 80% + 推广 4%）→ 切换至 **`lyzhi-resume`** 与 **`lyzhi-service`**；
3. **两者都要**：按用户期望的先后顺序依次协同推进。
