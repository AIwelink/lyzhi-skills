#!/usr/bin/env node

import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ORIGIN = process.env.LYZHI_ORIGIN?.trim() || "https://campus.lyzhi.cn";
const CONFIG_DIR = join(homedir(), ".lyzhi");
const CREDENTIALS_PATH = join(CONFIG_DIR, "credentials.json");
const SKILL_NAMES = ["lyzhi-ask-human", "lyzhi-resume", "lyzhi-service"];
const LEGACY_SKILL_NAMES = ["lyzhi-publish-service"];
const BOOLEAN_FLAGS = new Set(["submit", "publish", "project", "no-open", "help"]);

function parseBooleanFlag(val) {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  }
  return Boolean(val);
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h") {
      flags.help = true;
      continue;
    }
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx > 0) {
        const key = arg.slice(2, eqIdx);
        const val = arg.slice(eqIdx + 1);
        flags[key] = BOOLEAN_FLAGS.has(key) ? parseBooleanFlag(val) : val;
      } else {
        const key = arg.slice(2);
        if (BOOLEAN_FLAGS.has(key)) {
          flags[key] = true;
        } else {
          const next = argv[i + 1];
          if (next !== undefined && !next.startsWith("--")) {
            flags[key] = next;
            i += 1;
          } else {
            flags[key] = true;
          }
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { cmd: positionals[0] || "help", positionals: positionals.slice(1), flags };
}

function loadCredentials() {
  if (process.env.LYZHI_TOKEN?.trim()) {
    return {
      accessToken: process.env.LYZHI_TOKEN.trim(),
      origin: DEFAULT_ORIGIN,
    };
  }
  if (!existsSync(CREDENTIALS_PATH)) return null;
  try {
    return JSON.parse(readFileSync(CREDENTIALS_PATH, "utf8"));
  } catch {
    return null;
  }
}

function saveCredentials(data) {
  mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CREDENTIALS_PATH, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
}

function resolveOrigin(flags, creds) {
  const raw =
    (typeof flags.origin === "string" && flags.origin.trim()) ||
    process.env.LYZHI_ORIGIN?.trim() ||
    creds?.origin ||
    DEFAULT_ORIGIN;
  return raw.replace(/\/+$/, "");
}

function openBrowser(url) {
  const os = platform();
  if (os === "win32") {
    execFile("cmd", ["/c", "start", "", url], () => {});
  } else if (os === "darwin") {
    execFile("open", [url], () => {});
  } else {
    execFile("xdg-open", [url], () => {});
  }
}

async function apiRequest(origin, path, { method = "GET", token, body, query } = {}) {
  const url = new URL(path, `${origin}/`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") {
        url.searchParams.set(k, String(v));
      }
    }
  }
  const headers = { accept: "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";

  const response = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      payload?.detail || payload?.message || `HTTP ${response.status} (${url.pathname})`;
    throw new Error(detail);
  }
  return payload?.data ?? payload;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function readJsonInput(flags, required = true) {
  if (typeof flags.file === "string" && flags.file.trim()) {
    const raw = readFileSync(resolve(process.cwd(), flags.file.trim()), "utf8");
    return JSON.parse(raw);
  }
  if (!required) return null;
  const raw = readFileSync(0, "utf8");
  return JSON.parse(raw);
}

function splitCsvList(raw) {
  if (typeof raw !== "string") return [];
  return raw
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

async function cmdLogin(flags) {
  const origin = resolveOrigin(flags, null);
  const clientName =
    typeof flags.name === "string" ? flags.name : `Lyzhi CLI (${platform()})`;

  const started = await apiRequest(origin, "/api/v1/agent/auth/device/start", {
    method: "POST",
    body: {
      clientName,
      scopes: ["market:read", "request:write", "provider:write"],
    },
  });

  console.error(`\n[荔知 Lyzhi] 设备授权码：${started.userCode}`);
  console.error(`[荔知 Lyzhi] 请在浏览器打开并点击确认授权：\n  ${started.verificationUrlComplete}\n`);

  if (!flags["no-open"]) {
    openBrowser(started.verificationUrlComplete);
  }

  const deadline = Date.now() + started.expiresInSeconds * 1000;
  let intervalMs = (started.intervalSeconds || 3) * 1000;

  while (Date.now() < deadline) {
    await sleep(intervalMs);
    const polled = await apiRequest(origin, "/api/v1/agent/auth/device/poll", {
      method: "POST",
      body: { deviceCode: started.deviceCode },
    });

    if (polled.status === "pending") {
      intervalMs = (polled.intervalSeconds || 3) * 1000;
      continue;
    }
    if (polled.status === "denied") {
      throw new Error("设备授权已被拒绝。");
    }
    if (polled.status === "expired") {
      throw new Error("设备授权码已过期，请重新执行 login。");
    }
    if (polled.status === "approved") {
      saveCredentials({
        origin,
        accessToken: polled.accessToken,
        tokenPrefix: polled.token.tokenPrefix,
        scopes: polled.token.scopes,
        user: polled.user,
        savedAt: new Date().toISOString(),
      });
      console.log(
        JSON.stringify(
          {
            ok: true,
            origin,
            user: polled.user,
            scopes: polled.token.scopes,
            credentialsPath: CREDENTIALS_PATH,
          },
          null,
          2,
        ),
      );
      return;
    }
  }

  throw new Error("等待网页确认超时，请重试。");
}

function cmdInit(flags) {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [resolve(scriptDir, "..", "skills"), resolve(scriptDir, "..", "..")];
  const skillsSrc = candidates.find((dir) => existsSync(join(dir, "lyzhi-resume")));
  if (!skillsSrc) {
    throw new Error(`未找到 skills 源目录（当前脚本路径：${scriptDir}）。`);
  }

  const targets = [
    join(homedir(), ".claude", "skills"),
    join(homedir(), ".codex", "skills"),
    join(homedir(), ".agents", "skills"),
  ];
  if (flags.project) {
    const cwd = process.cwd();
    targets.push(join(cwd, ".trae", "skills"), join(cwd, ".cursor", "skills"));
  }

  const installed = [];
  const cleanedLegacy = [];
  for (const targetRoot of targets) {
    mkdirSync(targetRoot, { recursive: true });
    for (const legacyName of LEGACY_SKILL_NAMES) {
      const legacyDir = join(targetRoot, legacyName);
      if (existsSync(legacyDir)) {
        rmSync(legacyDir, { recursive: true, force: true });
        cleanedLegacy.push(legacyDir);
      }
    }
    for (const skillName of SKILL_NAMES) {
      const from = join(skillsSrc, skillName);
      const to = join(targetRoot, skillName);
      if (existsSync(from)) {
        cpSync(from, to, { recursive: true, force: true });
        installed.push(to);
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        skills: SKILL_NAMES,
        installedCount: installed.length,
        installedPaths: installed,
        ...(cleanedLegacy.length > 0 ? { cleanedLegacyPaths: cleanedLegacy } : {}),
        nextStep: "运行 `npx lyzhi login` 完成网页一键授权绑定。",
      },
      null,
      2,
    ),
  );
}

function requireToken(creds) {
  if (!creds?.accessToken) {
    throw new Error(
      "尚未登录荔知。请先运行 `login` 命令在浏览器一键授权，或设置环境变量 LYZHI_TOKEN=lyz_pat_...。",
    );
  }
  return creds.accessToken;
}

async function handleResumeCommand(positionals, flags, origin, creds) {
  const sub = positionals[0] || "help";
  if (sub === "help" || flags.help) {
    console.log(`荔知个人能力简历专项 CLI（lyzhi-resume）

用法：
  lyzhi resume get
      读取当前个人能力简历（含一句话定位、个人介绍、核心技能、全部经历条目与 ID）

  lyzhi resume set-intro [--headline "<一句话定位<=80字>"] [--bio "<个人介绍<=800字>"] [--publish]
      仅更新个人定位与个人介绍，保留所有已有技能与经历不变

  lyzhi resume set-skills "<技能1,技能2,...>" [--publish]
      更新核心技能标签（最多 6 个，逗号分隔），保留其他字段不变

  lyzhi resume set-visibility [--identity public|after_reservation|private] [--school ...] [--major ...] [--stage ...] [--publish]
      精细控制真实身份、学校、专业、阶段的展示可见性

  lyzhi resume add-experience --kind <类型> --title "<标题>" --description "<经历详情>" \\
      [--id <pex_id>] [--start YYYY-MM] [--end YYYY-MM] [--evidence-url https://...] \\
      [--visibility public|after_reservation|private] [--publish]
      安全增量追加 1 条经历（或传入 --id 原地更新单条已有经历），绝不覆盖其他经历！
      --kind 可选：education | project | competition | research | work | campus_work | portfolio | other

  lyzhi resume remove-experience --id <pex_id> [--publish]
      按经历 ID（pex_...）精确移除单条经历

  lyzhi resume patch --file resume-patch.json [--publish]
      提交完整 JSON 增量补丁（支持 headline / bio / skills / appendExperiences / removeExperienceIds / replaceExperiences）
`);
    return;
  }

  const token = requireToken(creds);

  switch (sub) {
    case "get": {
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", { token });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "set-intro": {
      const body = { publish: Boolean(flags.publish) };
      if (typeof flags.headline === "string") body.headline = flags.headline;
      if (typeof flags.bio === "string") body.bio = flags.bio;
      if (body.headline === undefined && body.bio === undefined) {
        throw new Error("请至少传入 --headline 或 --bio 之一。");
      }
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", {
        method: "PATCH",
        token,
        body,
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "set-skills": {
      const rawSkills =
        (typeof flags.skills === "string" && flags.skills) || positionals.slice(1).join(",");
      const skills = splitCsvList(rawSkills);
      if (skills.length === 0 || skills.length > 6) {
        throw new Error("请提供 1～6 个核心技能标签（使用逗号分隔）。");
      }
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", {
        method: "PATCH",
        token,
        body: {
          skills,
          publish: Boolean(flags.publish),
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "set-visibility": {
      const fieldVisibility = {};
      for (const key of ["identity", "school", "major", "stage"]) {
        if (typeof flags[key] === "string") {
          fieldVisibility[key] = flags[key];
        }
      }
      if (Object.keys(fieldVisibility).length === 0) {
        throw new Error("请至少指定 --identity、--school、--major、--stage 中的一项。");
      }
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", {
        method: "PATCH",
        token,
        body: {
          fieldVisibility,
          publish: Boolean(flags.publish),
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "add-experience": {
      if (typeof flags.kind !== "string" || typeof flags.title !== "string" || typeof flags.description !== "string") {
        throw new Error("请完整提供 --kind、--title 与 --description 参数。");
      }
      const exp = {
        ...(typeof flags.id === "string" ? { id: flags.id } : {}),
        kind: flags.kind,
        title: flags.title,
        description: flags.description,
        startDate: typeof flags.start === "string" ? flags.start : null,
        endDate: typeof flags.end === "string" ? flags.end : null,
        evidenceUrl: typeof flags["evidence-url"] === "string" ? flags["evidence-url"] : null,
        visibility: typeof flags.visibility === "string" ? flags.visibility : "public",
        ...(flags["sort-order"] !== undefined ? { sortOrder: Number(flags["sort-order"]) } : {}),
      };
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", {
        method: "PATCH",
        token,
        body: {
          appendExperiences: [exp],
          publish: Boolean(flags.publish),
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "remove-experience": {
      const expId = typeof flags.id === "string" ? flags.id : positionals[1];
      if (!expId) {
        throw new Error("请提供要删除的经历 ID（例如 --id pex_...，可通过 `lyzhi resume get` 查看）。");
      }
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", {
        method: "PATCH",
        token,
        body: {
          removeExperienceIds: [expId],
          publish: Boolean(flags.publish),
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "patch": {
      const parsed = readJsonInput(flags, true);
      const publish = Boolean(flags.publish || parsed.publish);
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", {
        method: "PATCH",
        token,
        body: {
          ...parsed,
          publish,
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    default:
      throw new Error(`未知的 resume 子命令：${sub}。请运行 \`lyzhi resume help\` 查看帮助。`);
  }
}

async function handleServiceCommand(positionals, flags, origin, creds) {
  const sub = positionals[0] || "help";
  if (sub === "help" || flags.help) {
    console.log(`荔知服务策划与上下架专项 CLI（lyzhi-service）

用法：
  lyzhi service list
      查看我创建的所有服务（含草稿、审核中、已发布、已暂停及细分 tags）

  lyzhi service get <svc_id>
      读取单项服务的完整详情（含交付物、适合人群、不适合人群、服务边界、FAQ 等）

  lyzhi service create --file service.json [--submit]
      创建一项新服务（默认保存为草稿 draft；加 --submit 直接提交平台审核 pending_review）

  lyzhi service update <svc_id> [--file service-patch.json] [--tags "标签1,标签2"] [--price-cents 12900] [--submit]
      局部更新已有服务（未传入的字段自动保留原版本内容；加 --submit 同时提审）

  lyzhi service submit <svc_id>
      将草稿或已修改的服务提交平台审核

  lyzhi service pause <svc_id> [--reason "<暂停原因>"]
      暂停服务接单（例如近期科研/考试繁忙）

  lyzhi service resume <svc_id>
      恢复已暂停服务的正常接单
`);
    return;
  }

  const token = requireToken(creds);

  switch (sub) {
    case "list": {
      const data = await apiRequest(origin, "/api/v1/agent/me/services", { token });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "get": {
      const serviceId = positionals[1] || flags.id;
      if (!serviceId) throw new Error("请提供服务 ID（svc_...）。");
      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/services/${encodeURIComponent(serviceId)}`,
        { token },
      );
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "create": {
      const parsed = readJsonInput(flags, true);
      const submitForReview = Boolean(flags.submit || parsed.submitForReview);
      const data = await apiRequest(origin, "/api/v1/agent/me/services", {
        method: "POST",
        token,
        body: {
          ...parsed,
          submitForReview,
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "update": {
      const serviceId = positionals[1] || flags.id;
      if (!serviceId) throw new Error("请提供要更新的服务 ID（svc_...）。");
      const fromFile = readJsonInput(flags, false) || {};
      const body = { ...fromFile };
      if (typeof flags.title === "string") body.title = flags.title;
      if (typeof flags.summary === "string") body.summary = flags.summary;
      if (typeof flags.category === "string") body.category = flags.category;
      if (typeof flags.tags === "string") body.tags = splitCsvList(flags.tags);
      if (flags["price-cents"] !== undefined) body.priceCents = Number(flags["price-cents"]);
      if (flags["duration-minutes"] !== undefined) {
        body.durationMinutes = Number(flags["duration-minutes"]);
      }
      if (typeof flags["communication-hours"] === "string") {
        body.communicationHours = flags["communication-hours"];
      }
      body.submitForReview = Boolean(flags.submit || body.submitForReview);

      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/services/${encodeURIComponent(serviceId)}`,
        {
          method: "PATCH",
          token,
          body,
        },
      );
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "submit": {
      const serviceId = positionals[1] || flags.id;
      if (!serviceId) throw new Error("请提供要提审的服务 ID（svc_...）。");
      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/services/${encodeURIComponent(serviceId)}/submit`,
        {
          method: "POST",
          token,
        },
      );
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "pause": {
      const serviceId = positionals[1] || flags.id;
      if (!serviceId) throw new Error("请提供要暂停接单的服务 ID（svc_...）。");
      const body = typeof flags.reason === "string" ? { reason: flags.reason } : {};
      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/services/${encodeURIComponent(serviceId)}/pause`,
        {
          method: "POST",
          token,
          body,
        },
      );
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "resume": {
      const serviceId = positionals[1] || flags.id;
      if (!serviceId) throw new Error("请提供要恢复接单的服务 ID（svc_...）。");
      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/services/${encodeURIComponent(serviceId)}/resume`,
        {
          method: "POST",
          token,
        },
      );
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    default:
      throw new Error(`未知的 service 子命令：${sub}。请运行 \`lyzhi service help\` 查看帮助。`);
  }
}

async function main() {
  const { cmd, positionals, flags } = parseArgs(process.argv.slice(2));
  const creds = loadCredentials();
  const origin = resolveOrigin(flags, creds);

  if (cmd === "help" || (flags.help && cmd !== "resume" && cmd !== "service")) {
    console.log(`荔知（Lyzhi）Agent CLI v0.2 — 连接真实的人与有价值的经验

核心安装与鉴权：
  lyzhi init [--project]                          将三大专项 Skill 安装到本机 Claude Code / Codex / Agents 目录
  lyzhi login [--origin https://campus.lyzhi.cn]  打开浏览器一键设备授权登录
  lyzhi whoami                                    查看当前绑定账号与令牌作用域

一、向真人求助（lyzhi-ask-human）：
  lyzhi search ["<关键词>"] [--tag <细分标签>] [--category <分类>] [--price-max-cents <预算分>]
  lyzhi provider <usr_id>                         查看候选服务者的完整公开能力简历与在售服务
  lyzhi ask --description "<脱敏求助问题>" [--budget-range <100-1000>]
  lyzhi reserve-link <svc_id> [--topic "<摘要>"]   生成由本人网页确认的《服务约定卡》预约链接

二、个人能力简历专项（lyzhi-resume）：
  lyzhi resume get                                读取我的完整个人简历与经历条目 ID
  lyzhi resume set-intro [--headline "..."] [--bio "..."] [--publish]
  lyzhi resume set-skills "技能1,技能2,..." [--publish]
  lyzhi resume set-visibility [--school public|after_reservation|private] [--publish]
  lyzhi resume add-experience --kind <project|...> --title "..." --description "..." [--publish]
  lyzhi resume remove-experience --id <pex_id> [--publish]
  lyzhi resume patch --file resume-patch.json [--publish]

三、服务策划与上下架专项（lyzhi-service）：
  lyzhi service list                              查看我名下的所有服务与状态
  lyzhi service get <svc_id>                      查看单项服务的完整字段（含适合/不适合人群、tag、边界）
  lyzhi service create --file service.json [--submit]
  lyzhi service update <svc_id> --file service-patch.json [--submit]
  lyzhi service submit <svc_id>                   将草稿提交平台审核
  lyzhi service pause <svc_id> [--reason "..."]   暂停服务接单
  lyzhi service resume <svc_id>                   恢复服务接单

兼容快捷打包：
  lyzhi bundle-get / lyzhi bundle-push --file bundle.json [--submit]
`);
    return;
  }

  switch (cmd) {
    case "init":
      cmdInit(flags);
      return;
    case "login":
      await cmdLogin(flags);
      return;
    case "whoami": {
      const token = requireToken(creds);
      const data = await apiRequest(origin, "/api/v1/agent/whoami", { token });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "search": {
      const query =
        (typeof flags.query === "string" && flags.query) || positionals.join(" ") || undefined;
      const data = await apiRequest(origin, "/api/v1/agent/search", {
        token: creds?.accessToken,
        query: {
          query,
          tag: typeof flags.tag === "string" ? flags.tag : undefined,
          category: typeof flags.category === "string" ? flags.category : undefined,
          priceMaxCents: flags["price-max-cents"],
          limit: flags.limit || 8,
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "provider": {
      const userId = positionals[0] || flags.user;
      if (!userId) throw new Error("请提供服务者用户 ID（例如 usr_...）。");
      const data = await apiRequest(
        origin,
        `/api/v1/agent/providers/${encodeURIComponent(userId)}`,
        { token: creds?.accessToken },
      );
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "ask": {
      const token = requireToken(creds);
      const description =
        (typeof flags.description === "string" && flags.description) ||
        positionals.join(" ").trim();
      if (!description || description.length < 10) {
        throw new Error("请通过 --description 提供至少 10 个字的脱敏求助问题说明。");
      }
      const body = {
        description,
        ...(typeof flags["budget-range"] === "string"
          ? { budgetRange: flags["budget-range"] }
          : {}),
        ...(flags["budget-cents"] ? { budgetCents: Number(flags["budget-cents"]) } : {}),
      };
      const data = await apiRequest(origin, "/api/v1/agent/requests", {
        method: "POST",
        token,
        body,
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "reserve-link": {
      const serviceId = flags.service || positionals[0];
      if (!serviceId) throw new Error("请提供服务 ID（例如 svc_...）。");
      const url = new URL(`${origin}/services/${encodeURIComponent(serviceId)}/reserve`);
      if (typeof flags.topic === "string" && flags.topic.trim()) {
        url.searchParams.set("topic", flags.topic.trim().slice(0, 300));
      }
      console.log(
        JSON.stringify(
          {
            serviceId,
            serviceUrl: `${origin}/services/${encodeURIComponent(serviceId)}`,
            reserveUrl: url.toString(),
            humanConfirmationRequired: true,
          },
          null,
          2,
        ),
      );
      return;
    }
    case "resume":
      await handleResumeCommand(positionals, flags, origin, creds);
      return;
    case "service":
      await handleServiceCommand(positionals, flags, origin, creds);
      return;
    case "bundle-get": {
      const token = requireToken(creds);
      const data = await apiRequest(origin, "/api/v1/agent/me/bundle", { token });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "bundle-push": {
      const token = requireToken(creds);
      const parsed = readJsonInput(flags, true);
      const submitForReview = Boolean(flags.submit || parsed.submitForReview);
      const data = await apiRequest(origin, "/api/v1/agent/me/bundle", {
        method: "POST",
        token,
        body: {
          ...parsed,
          submitForReview,
        },
      });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    default:
      throw new Error(`未知命令：${cmd}。请运行 \`lyzhi help\` 查看所有可用子命令。`);
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
  );
  process.exit(1);
});
