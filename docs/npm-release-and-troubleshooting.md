# NPM 双包发布与 GitHub Actions 自动发版指南

> **状态：** 现行（对齐 `v1.4.1` 生产基线） ｜ **维护仓库：** [`AIwelink/lyzhi-skills`](https://github.com/AIwelink/lyzhi-skills) ｜ **最后更新：** 2026-12-08
>
> **飞书在线主文档：**
> - [《NPM 双包发布与 GitHub Actions 自动发版指南》](https://aiwelink.feishu.cn/docx/N66od0O1nodHLvx39bKcP06InYe)（`500_工程与基础设施 / 上线与运维`）
> - [《Agent Skills 模块化架构与编写规范》](https://aiwelink.feishu.cn/docx/Ri6odIKcIo8TTXxflltcVrK0nQc)（`500_工程与基础设施 / 技术方案`）

---

## 1. 双包同源分发策略与现行版本基线

为同时兼顾**极简命令行体验**与**组织级官方归属背书**，同一个 GitHub 仓库（`AIwelink/lyzhi-skills`）每次发版均由 CI 自动同步构建并推送两个公开 npm 包，版本号保持严格同号递增（自 `1.2.1` 起统一对齐，当前生产稳定基线为 **`1.4.0`**）：

| 包名 | 定位与优势 | 用户执行命令 | 当前版本与供应链签名 |
| :--- | :--- | :--- | :--- |
| **[`lyzhi`](https://www.npmjs.com/package/lyzhi)** | 品牌短包名，命令最短、心智负担最低，对外文档与 `/install.md` 主推 | `npx lyzhi@latest agent init`<br>`npx lyzhi@latest auth login`<br>`npx lyzhi@latest feed poll` | Latest: `1.4.0`<br>Maintainer: `achernaraw`<br>已开启 SLSA v1 Provenance |
| **[`@aiwelink/lyzhi-skills`](https://www.npmjs.com/package/@aiwelink/lyzhi-skills)** | 组织作用域包，体现官方组织归属并与 GitHub 仓库同名对齐 | `npx @aiwelink/lyzhi-skills@latest agent init` | Latest: `1.4.0`<br>Org: `aiwelink`<br>已开启 SLSA v1 Provenance |

> **补充说明：**
> - `npx skills add AIwelink/lyzhi-skills` 走 GitHub 仓库默认分支（`main`）直拉模式，不经过 npm 源；
> - `npx lyzhi@latest ...` 走 npm 官方源，`1.4.0` 压缩体积仅约 20.4 KB（解压约 83.5 KB，共 21 个白名单文件，含 `skills/install.md` 与 4 个专项 Skill），无需本机安装 Git；
> - 国内网络或零命令智能体环境可直接读取站内动态镜像端点 `https://campus.lyzhi.cn/install.md[?ref=CODE]`。

---

## 2. `package.json` 与包内文件规范化要点

发包前 `package.json` 与构建产物必须满足以下六项工程规范，避免触发 npm 11 自动修正告警或跨平台执行失败：

1. **双别名 `bin` 映射且不带 `./` 前缀：** 同时声明 `"lyzhi": "bin/lyzhi.mjs"` 与 `"lyzhi-skills": "bin/lyzhi.mjs"`。若写成 `./bin/lyzhi.mjs`，npm 11 发布时会报 `script name was invalid and removed` 规范化告警；双键同名映射同时兼容 `npx`、`pnpm dlx` 与 `bunx` 对作用域包二进制名的查找规则。
2. **标准 `repository.url` 格式：** 必须写为 `"git+https://github.com/AIwelink/lyzhi-skills.git"`（含 `git+` 前缀）。Sigstore 生成 `--provenance` 供应链签名时会严格校验该字段与当前 GitHub Actions 运行仓库是否一致。
3. **显式声明公开访问：** 配置 `"publishConfig": { "access": "public" }`，防止作用域包 `@aiwelink/...` 被默认当作付费私有包而报 `402 Payment Required`。
4. **`files` 白名单隔离：** 仅包含 `["bin", "skills", "prompts", "README.md", "LICENSE"]`（`v1.4.0` 共 21 个文件），确保仓库内的 `.github/`、`docs/`（工程规范文档）或本地测试产物不会打进发布包；因此仅更新 `docs/` 文档无需递增 npm 版本号。
5. **5 份可执行脚本同源同步与强制 LF 换行符：** 修改 `bin/lyzhi.mjs` 后必须同步覆盖 `skills/lyzhi-onboarding/scripts/lyzhi.mjs`、`skills/lyzhi-resume/scripts/lyzhi.mjs`、`skills/lyzhi-service/scripts/lyzhi.mjs` 与 `skills/lyzhi-ask-human/scripts/lyzhi.mjs`，且首行包含 `#!/usr/bin/env node` 的所有 `.mjs` 文件必须保存为 Unix `LF` 换行符（防 macOS / Linux 报 `env: node\r: No such file or directory`）。
6. **版本演进里程碑记录：**
   - `1.2.1`：完成双包首版同号基线（3 技能 + 13 工具）；
   - `1.3.0`：升级无框架绑定 OpenAPI 3.1 / 20 工具目录、委托与预约追踪及飞书式精细化网页授权；
   - `1.4.0`：新增 `skills/install.md` 一句话入网协议、`lyzhi-onboarding` 反向访谈草稿认领、`--ref` 4% 邀请码归因、`--homedir` 隔离及 `feed poll` 机会信号流轮询；
   - `1.4.1`：设备授权客户端命名升级为「设备主机名 · 宿主名 (可读系统名)」、扩充多 Agent 宿主嗅探、修复 Node 24 Windows 中文路径 `init` 拷贝异常，并将 `lyzhi-onboarding` 与 `install.md` 统一改为「登录优先（Login-First）」引导流。

---

## 3. GitHub Actions 全自动发版 SOP 与架构

### 3.1 日常发版标准操作（只需一步）

工作流文件位于仓库 [`.github/workflows/publish.yml`](../.github/workflows/publish.yml)，代码合并到 `main` 分支后，任选以下一种方式即可在 20 秒内完成双包同号构建、签名与上架：

- **方式一（推荐，命令行打标签）：**
  ```bash
  git tag v1.4.1 && git push origin main v1.4.1
  ```
  工作流会自动提取标签中的版本号注入两个包的 `version` 并并行发布。
- **方式二（GitHub 网页发 Release）：** 在仓库 Releases 页面新建 Tag（如 `v1.4.1`）点击 Publish release。
- **方式三（手动触发）：** 打开 GitHub Actions 的 `Publish to npm` 页面，点击 `Run workflow` 并填入目标版本号（如 `1.4.1`）。

### 3.2 工作流高可用设计细节

- **原生 Node 24 Action 底座：** 使用 `actions/checkout@v6` 与 `actions/setup-node@v6`，彻底消除 GitHub Runner 的 Node 20 弃用告警，并升级 `npm@latest`（确保 `>= 11.5.1`）。
- **并发串行锁与幂等跳过：** 顶层配置 `concurrency: { group: npm-publish, cancel-in-progress: false }`，即使同时触发 Tag Push 与 Release 事件也会排队串行；每次发布前先通过 `npm view` 检查目标版本是否已存在，已存在则安全跳过不报错。
- **三层认证与供应链签名兜底：** 每个并行 Job 依次尝试：
  1. 纯 OIDC Trusted Publisher 免密钥发版；
  2. `NPM_TOKEN`（Bypass 2FA）配合 Sigstore OIDC 签发 **SLSA v1 Provenance** 官方绿色安全徽章；
  3. 纯净 `NPM_TOKEN` 兜底（发布结束由 `trap` 立即销毁临时 `~/.npmrc`）。

---

## 4. 发布与上线全链路踩坑复盘（7 大真实问题与解法）

| 阶段与报错现象 | 报错码 / 关键日志 | 底层真实根因 | 标准解决方案 |
| :--- | :--- | :--- | :--- |
| **1. 首次本地发包被安全策略拦截** | `E403 Forbidden: Two-factor authentication or granular access token with bypass 2fa enabled is required` | npm 官方现强制发包账号必须开启 2FA；且开启 2FA 前通过 `npm login` 生成的旧会话不会自动升级权限 | 在 npm 网页验证邮箱并开启 2FA（Passkey 或验证器），随后在终端重新执行 `npm login` 刷新本地登录态 |
| **2. 发布组织作用域包报找不到 Scope** | `E404 Not Found - PUT @aiwelink%2flyzhi-skills - Scope not found` | 个人账号名为 `achernaraw`，`@aiwelink/...` 需要先在 npm 网页创建同名 Organization（或建组织停在套餐选择页未点最终免费创建按钮） | 前往 `npmjs.com/org/create` 创建免费的 `aiwelink` 组织，用 `npm org ls aiwelink` 确认返回 `owner` 后再发布 |
| **3. 非交互终端无法弹出 Passkey 验证** | `npm error code EOTP: This operation requires a one-time password` | npm 源码 `lib/utils/auth.js` 检测到 `!process.stdin.isTTY` 时直接抛出 `EOTP`，不会调用 `webAuthOpener` 拉起浏览器；且网页确认前若关掉终端会中断 `/-/v1/done` 轮询 | 本地首次占坑在真实交互式终端窗口执行并保持窗口不关直至输出 `+ pkg@ver`；CI 环境统一走免交互令牌或 OIDC |
| **4. 抢注短包名 `lyzhi` 报文档保存冲突** | `E409 Conflict - PUT /lyzhi - Failed to save packument` | 查询 `registry.npmjs.org/lyzhi` 原始元数据发现该包名曾在 2022 年发过 `1.0.0 ~ 1.1.2` 后全部下架（留有墓碑文档）。首次请求同时触发了「墓碑所有权过户」与「写入包数据」并发冲突，且历史最高版本已到 `1.1.2` | 等所有权过户落盘后，将版本号升至高于历史最高版的 `1.2.0+` 重新发布即可成功，并将双包版本号统一对齐递增 |
| **5. GitHub Actions 纯 OIDC 换票成功但上传被拒** | `Successfully retrieved and set token` 后报 `E403 OIDC permission denied for this action` | npm Trusted Publisher 三要素（`AIwelink` / `lyzhi-skills` / `publish.yml`）已完全匹配并换票成功，但命中 npm 针对新建 GitHub 仓库不可变数字 ID `sub` 声明的服务端网关已知兼容问题（`npm/cli#9969`） | 工作流配置「优先尝试 OIDC + 失败自动切 `NPM_TOKEN` 且保留 Sigstore `--provenance` 签名」，既拿到官方绿色 Provenance 徽章又保证 100% 稳定发版 |
| **6. 新建 Granular Token 勾了读写仍报 EOTP** | `npm token list` 显示 `bypass_2fa: false`，CI 报 `EOTP` | 踩中 npm 新安全策略：**只要给令牌勾选了 `Organizations` 权限（如 `org: write`），系统会强制禁用并取消 `Bypass 2FA`**！而发布组织下的包只看 `Packages and scopes` | 新建 Granular Access Token 时：`Packages and scopes` 选 `Read and write` 并勾上 `Bypass 2FA`，**`Organizations` 必须保持默认的 `No access`** |
| **7. 主仓受控 API 上线时服务器 CD 报 18011 端口冲突** | `Bind for 127.0.0.1:18011 failed: port is already allocated` | 生产服务器由 1Panel 纳管时使用项目名 `campus-platform` 启动了运行中容器（占用宿主机回环 `18011/18010`），而旧版 `deploy-dev.sh` 硬编码 `-p aiwelink-prod`，导致 Docker 视为全新平行栈新建容器争抢端口并遗留 `Created` 半成品容器 | 在主仓 `infra/docker/deploy-dev.sh`（`MR !239`）引入 `resolve_active_compose_project`：自动读取宿主机运行中容器的 `com.docker.compose.project` 标签原地平滑升级，并在启动前自动清理其他项目名下残留的 `Created` 死容器 |

---

## 5. 安全与密钥运维规范

- **凭据绝不入库入表：** `NPM_TOKEN` 仅保存在 GitHub 仓库加密凭据库（`Settings -> Secrets and variables -> Actions`），严禁写入任何代码文件、`.npmrc` 版本库或飞书文档/多维表格。
- **令牌到期轮换：** Granular Access Token 具有有效期（通常 90 天），若未来发版收到邮件提醒或过期，按上表第 6 条规范（`Packages: Read and write` + 勾选 `Bypass 2FA` + `Organizations: No access`）重新生成并更新 GitHub Secret `NPM_TOKEN` 即可；若届时 npm 已修复服务端 OIDC 网关，Tier 1 将自动无感接管，无需再维护静态令牌。
- **双端版本协同原则：** 凡涉及新增服务端接口或变更参数（如 `v1.4.0` 的 `/api/v1/agent/feed/poll` 与 `--ref` 设备授权参数），必须遵循**「主仓后端先合并上线并确认 `campus.lyzhi.cn` 健康检查通过 → 再打 Tag 发布 npm 双包」**的先后顺序，杜绝用户拉到新版 CLI 却请求到尚未部署的旧版 API。
