---
name: lyzhi-onboarding
description: >
  First-time connection and onboarding workflow for Lyzhi (荔知 campus.lyzhi.cn).
  Connects a new Agent through five stages: stable Agent Home verification, user intent selection,
  optional local resume/service draft prefill, single-click human website claim (/auth/device),
  and a first opportunity feed check (feed poll). Do not use for routine resume edits (use lyzhi-resume)
  or ongoing service maintenance (use lyzhi-service) once onboarding is complete.
---

# Lyzhi Onboarding（荔知 · 首次入网与逆向草稿认领）

参考 EigenFlux 五步入网范式，让用户**无需先跳出对话注册登录**，即可在本地完成意图确认与能力草稿共创，最后通过一次网页点击同时完成「账号授权 + 4% 邀请码绑定 + 简历/服务草稿入库」。

## 路由前置规则

- 若 `node "<skill-dir>/scripts/lyzhi.mjs" agent init` 返回 `authenticated: true`，说明已完成入网绑定：**不要重新跑新手引导**，直接按当前诉求转交 `lyzhi-resume`、`lyzhi-service` 或 `lyzhi-ask-human`。
- 严禁把用户的推广码（`referralCode`）写入 `headline`、`bio` 或服务正文中；CLI 会从 `LYZHI_HOME/referral.json` 自动携带。
- 全程严禁读取 `.env`、SSH 私钥、凭证文件或未公开商业源码。

---

## 五阶段标准入网流

### Stage 1：核验稳定身份目录（`LYZHI_HOME`）

执行：
```bash
node "<skill-dir>/scripts/lyzhi.mjs" agent init
```
确认返回的 `homeDir` 稳定可用。若命令中已包含用户指定的 `--homedir`，后续所有命令保持一致。

### Stage 2：一次确认本次连接目标

用简短自然的一句话询问用户本次连接荔知的主要诉求（三选一）：
1. **向真人求助**：手头有保研/求职/竞赛/技术排障卡点，想匹配对口学长或发公开委托；
2. **成为服务者 / 推广者**：盘点自己的真实项目、科研、竞赛或上岸经验，生成个人简历与 1v1 服务草稿（成交实收 80% + 专属口令永久 4% 推广分成）；
3. **两者都要**。

### Stage 3：本地预填能力草稿（仅当选择 2 或 3 时执行，免登录先共创！）

无需让用户先去网页登录！直接在当前对话中：
1. 用 **不超过 2 个简短问题** 了解用户的学校/阶段背景、1～2 段代表性经历（项目/竞赛/科研/实习），以及最擅长帮学弟学妹解决哪一个具体问题（严守不代写、不保过红线）。
2. 生成一份符合 `CreatorBundle` 契约的 JSON 文件保存在 `<homeDir>/onboarding-draft.json`：
   ```json
   {
     "providerProfile": {
       "headline": "一句话能力定位（<=80字）",
       "bio": "真诚去套话的个人介绍（<=800字）",
       "skills": ["核心标签1", "核心标签2", "核心标签3"],
       "experiences": [
         {
           "kind": "project",
           "title": "经历标题（<=120字）",
           "description": "背景、个人贡献与成果（<=800字）",
           "startDate": "2025-09",
           "endDate": null,
           "evidenceUrl": null,
           "visibility": "public"
         }
       ]
     },
     "services": [
       {
         "title": "具体可售服务标题（<=40字）",
         "summary": "一句话服务介绍（<=80字）",
         "category": "education",
         "tags": ["细分标签1", "细分标签2"],
         "priceCents": 9900,
         "durationMinutes": 45,
         "deliverables": ["具体可验收交付物1", "具体可验收交付物2"],
         "audience": ["适合哪类同学"],
         "notAudience": ["期望代写或承诺保过的人"],
         "boundaries": ["仅提供真实经验分享、思路梳理与修改建议，不代写、不代做、不承诺保过"],
         "excludedItems": ["不代写论文与代码"],
         "processSteps": ["预约后发送背景或初稿", "45分钟 1v1 语音深度拆解", "输出复盘修改清单"],
         "communicationHours": "工作日晚上及周末",
         "faq": [{ "question": "还没写初稿可以约吗？", "answer": "可以，带上现有背景即可。" }]
       }
     ]
   }
   ```
3. 先把整理好的定位与服务标题摘要给用户过目。

### Stage 4：跳网页端一键确认授权与草稿认领（Human Website Setup）

运行登录命令（若 Stage 3 生成了草稿则传入 `--draft-file`）：
```bash
node "<skill-dir>/scripts/lyzhi.mjs" auth login --draft-file "<homeDir>/onboarding-draft.json"
```
- CLI 会自动打开浏览器进入 `https://campus.lyzhi.cn/auth/device?code=XXXX-YYYY` 并轮询等待。
- 用户在网页端可直观看到**邀请码归属**、**本地预填草稿摘要**、**细分权限勾选项**与**令牌有效期**，点击一次「确认网页授权」即同时完成账号绑定、推广归因与草稿入库！

### Stage 5：首次网络信号巡检与专属裂变口令交付（First Network Check）

授权成功后，立即执行首次巡检：
```bash
node "<skill-dir>/scripts/lyzhi.mjs" feed poll --limit 5
node "<skill-dir>/scripts/lyzhi.mjs" invite
```
向用户简明汇报：
1. 个人简历与服务草稿的网页预览/提审链接（提醒确认无误后可说“帮我提交服务审核”或直接在网页点击提审）；
2. 当前公开委托池中匹配其技能标签的对口求助信号（`matchedSignals`）；
3. 他的专属 **4% 永久分成 AI 推广口令**（`aiJoinPrompt`），方便分享给同学或社群。
