# NPM 双包发布与 GitHub Actions 自动发版指南（含踩坑复盘）

> **飞书正式版**：[NPM 双包发布与 GitHub Actions 自动发版指南](https://aiwelink.feishu.cn/docx/N66od0O1nodHLvx39bKcP06InYe)  
> **配套架构文档**：[Agent Skills 模块化架构与编写规范](./skill-authoring-guide.md)（[飞书在线版](https://aiwelink.feishu.cn/docx/Ri6odIKcIo8TTXxflltcVrK0nQc)）

---

## 1. 双包同源分发策略

同一个仓库（`AIwelink/lyzhi-skills`）每次发版均自动同步推送两个公开 npm 包，自 `1.2.1` 起版本号严格同号递增：

| 包名 | 定位 | 用户调用命令 | 供应链安全签名 |
| :--- | :--- | :--- | :--- |
| **[`lyzhi`](https://www.npmjs.com/package/lyzhi)** | 品牌短包名，命令最简短（对外主推） | `npx lyzhi init` / `npx lyzhi login` | SLSA v1 Provenance ✅ |
| **[`@aiwelink/lyzhi-skills`](https://www.npmjs.com/package/@aiwelink/lyzhi-skills)** | 组织作用域包，与 GitHub 组织同名对齐 | `npx @aiwelink/lyzhi-skills init` | SLSA v1 Provenance ✅ |

---

## 2. `package.json` 五项关键规范

1. **双别名 `bin` 且不带 `./` 前缀**：`"bin": { "lyzhi": "bin/lyzhi.mjs", "lyzhi-skills": "bin/lyzhi.mjs" }`，消除 npm 11 规范化警告并兼容 `npx` / `pnpm dlx` / `bunx`。
2. **标准 `repository.url`**：写为 `"git+https://github.com/AIwelink/lyzhi-skills.git"`，供 Sigstore `--provenance` 校验源码仓库一致性。
3. **显式公开访问**：配置 `"publishConfig": { "access": "public" }`，避免 `@aiwelink/...` 作用域包误走私有包通道报 `402`。
4. **`files` 白名单**：仅包含 `["bin", "skills", "prompts", "README.md", "LICENSE"]`，隔离 `.github/` 与 `docs/`，保持产物包约 36 KB。
5. **入口脚本强制 `LF` 换行符**：防止 macOS / Linux 下因 `CRLF` 触发 `env: node\r: No such file or directory`。

---

## 3. 日常自动发版 SOP（只需一步）

工作流定义在 [`.github/workflows/publish.yml`](../.github/workflows/publish.yml)。代码合入 `main` 后任选其一即可在约 20 秒内完成双包同号构建、SLSA 签名与上架：

- **命令行打标签（推荐）**：
  ```bash
  git tag v1.2.2 && git push origin v1.2.2
  ```
- **GitHub Releases 网页发版**：新建 Tag（如 `v1.2.2`）点击 **Publish release**。
- **Actions 手动触发**：进入 `Publish to npm` 点击 **Run workflow** 并填写目标版本号。

---

## 4. 首次发布与 CI 自动化 6 大真实踩坑复盘

| # | 现象与报错 | 底层真实根因 | 标准解决方案 |
| :- | :--- | :--- | :--- |
| **1** | 本地发布报 `E403: Two-factor authentication or granular access token with bypass 2fa enabled is required` | npm 现强制发包账号开启 2FA；且在开启 2FA **之前**通过 `npm login` 获取的旧会话不会自动继承 2FA 状态 | 验证邮箱并开启账号 2FA 后，重新执行 `npm login` 刷新本地会话 |
| **2** | 发布 `@aiwelink/lyzhi-skills` 报 `E404: Scope not found` | 个人账号名为 `achernaraw`，未在 npm 网页完成创建 `aiwelink` 组织（或停在套餐确认页未点最终免费创建按钮） | 在 `npmjs.com/org/create` 创建免费 `aiwelink` 组织，用 `npm org ls aiwelink` 验证 `owner` 后再发 |
| **3** | 非交互子进程执行 `npm publish` 直接报 `EOTP` 不弹浏览器 | npm `lib/utils/auth.js` 检测到 `!process.stdin.isTTY` 时直接抛 `EOTP`，不会进入 `webAuthOpener`；且提前关掉终端会中断 `/-/v1/done` 轮询 | 本地首次手动发包在真实交互式终端执行并等待输出 `+ pkg@ver`；CI 环境走 OIDC 或免 2FA 令牌 |
| **4** | 抢注短包名 `lyzhi` 报 `E409 Conflict: Failed to save packument` | `registry.npmjs.org/lyzhi` 元数据显示该包曾在 2022 年发过 `1.0.0 ~ 1.1.2` 并下架（留有墓碑文档）。首次请求同时触发「墓碑所有权过户」与「写包元数据」锁冲突，且历史最高版本已达 `1.1.2` | 所有权过户完成后，将版本号提升至高于历史最高版的 `1.2.0` 重发成功，并将双包基准对齐到 `1.2.x` |
| **5** | GitHub Actions 输出 `Successfully retrieved and set token` 后，`PUT` 报 `E403 OIDC permission denied for this action` | Trusted Publisher 三要素（`AIwelink` / `lyzhi-skills` / `publish.yml`）匹配无误且已换票成功，但命中 npm 对新建 GitHub 组织/仓库不可变数字 ID `sub` 声明的网关兼容问题（`npm/cli#9969`） | 工作流内置三层链路：优先尝试纯 OIDC → 失败自动写入临时 `~/.npmrc` 走 `NPM_TOKEN` 并保留 Sigstore `--provenance` 签名 |
| **6** | 新建 Granular Access Token 已选读写权限，CI 仍报 `EOTP`（`bypass_2fa: false`） | 踩中 npm 2026 安全新规：**只要给令牌勾选了 `Organizations` 权限（如 `org: write`），系统会强制禁用并剥离 `Bypass 2FA`**！而发布组织包只看 `Packages and scopes`，无需 `Organizations` 权限 | 新建令牌时：`Packages and scopes` 选 `Read and write` + 勾选 `Bypass 2FA`，**`Organizations` 必须保持默认 `No access`**，通过 `npm token list` 确认 `bypass_2fa: true` 后存入 GitHub Secret `NPM_TOKEN` |
