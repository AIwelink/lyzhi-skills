#!/usr/bin/env node

import { execFile } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, hostname, platform } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CLI_VERSION = "1.4.1";
const DEFAULT_ORIGIN = process.env.LYZHI_ORIGIN?.trim() || "https://campus.lyzhi.cn";
const SKILL_NAMES = ["lyzhi-onboarding", "lyzhi-ask-human", "lyzhi-resume", "lyzhi-service"];
const LEGACY_SKILL_NAMES = ["lyzhi-publish-service"];
const VALID_SCOPES = ["market:read", "request:write", "provider:write"];
const SAFE_REF_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

function resolveHomeDir(flags = {}) {
  const explicit =
    (typeof flags.homedir === "string" && flags.homedir.trim()) ||
    process.env.LYZHI_HOME?.trim();
  return explicit ? resolve(explicit) : join(homedir(), ".lyzhi");
}

const HOST_DISPLAY_NAMES = {
  claude: "Claude Code",
  "claude-code": "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
  trae: "Trae",
  windsurf: "Windsurf",
  antigravity: "Antigravity",
  orca: "Orca",
  opencode: "OpenCode",
  openclaw: "OpenClaw",
  workbuddy: "WorkBuddy",
};

function detectInvokingHost(flags = {}) {
  if (typeof flags.host === "string" && flags.host.trim()) {
    const explicit = flags.host.trim().toLowerCase();
    return explicit === "all" ? null : explicit;
  }
  if (process.env.LYZHI_HOST?.trim()) return process.env.LYZHI_HOST.trim().toLowerCase();
  if (
    process.env.CLAUDECODE ||
    process.env.CLAUDE_PROJECT_DIR ||
    process.env.CLAUDE_CODE_ENTRYPOINT
  ) {
    return "claude-code";
  }
  if (process.env.CODEX_SANDBOX || process.env.CODEX_CI || process.env.CODEX_THREAD_ID) {
    return "codex";
  }
  if (process.env.CURSOR_TRACE_ID || process.env.CURSOR_AGENT) return "cursor";
  if (process.env.TRAE_VERSION || process.env.TRAE_AI_AGENT) return "trae";
  if (process.env.WINDSURF_VERSION || process.env.CODEIUM_EDITOR_APP_ROOT) return "windsurf";
  if (process.env.ANTIGRAVITY_AGENT || process.env.ANTIGRAVITY_CONVERSATION_ID) {
    return "antigravity";
  }
  if (process.env.ORCA_APP_VERSION || process.env.ORCA_ENVIRONMENT) return "orca";
  if (process.env.OPENCODE || process.env.OPENCODE_CLIENT) return "opencode";
  if (process.env.OPENCLAW_VERSION || process.env.OPENCLAW_HOME) return "openclaw";
  return null;
}

function formatPlatformLabel(osName = platform()) {
  switch (osName) {
    case "win32":
      return "Windows";
    case "darwin":
      return "macOS";
    case "linux":
      return "Linux";
    case "freebsd":
      return "FreeBSD";
    default:
      return osName || "Unknown OS";
  }
}

function resolveDeviceHostname() {
  try {
    const raw = typeof hostname === "function" ? hostname() : "";
    if (typeof raw !== "string") return null;
    const cleaned = raw
      .replace(/[\u0000-\u001F\u007F]+/g, "")
      .trim()
      .replace(/\.(local|lan|home|internal)$/i, "")
      .replace(/\s+/g, " ")
      .slice(0, 32);
    if (!cleaned || cleaned.toLowerCase() === "localhost") return null;
    return cleaned;
  } catch {
    return null;
  }
}

function formatHostDisplayName(hostName) {
  if (!hostName || hostName === "generic" || hostName === "agents" || hostName === "cli") {
    return "Lyzhi CLI";
  }
  const normalized = String(hostName).trim().toLowerCase();
  return HOST_DISPLAY_NAMES[normalized] || `Lyzhi (${normalized})`;
}

function buildDefaultClientName(hostName) {
  const appLabel = formatHostDisplayName(hostName);
  const osLabel = formatPlatformLabel();
  const deviceName = resolveDeviceHostname();
  const formatted = deviceName
    ? `${deviceName} · ${appLabel} (${osLabel})`
    : `${appLabel} (${osLabel})`;
  return formatted.slice(0, 72);
}

function resolveRuntimeModel(flags = {}) {
  if (typeof flags["runtime-model"] === "string" && flags["runtime-model"].trim()) {
    return flags["runtime-model"].trim();
  }
  if (process.env.LYZHI_MODEL?.trim()) return process.env.LYZHI_MODEL.trim();
  return null;
}

function loadSavedReferral(homeDir) {
  const refPath = join(homeDir, "referral.json");
  if (!existsSync(refPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(refPath, "utf8"));
    return typeof parsed?.referralCode === "string" && SAFE_REF_PATTERN.test(parsed.referralCode)
      ? parsed.referralCode.toUpperCase()
      : null;
  } catch {
    return null;
  }
}

function saveReferral(homeDir, rawRef) {
  if (typeof rawRef !== "string") return null;
  const clean = rawRef.trim().toUpperCase();
  if (!SAFE_REF_PATTERN.test(clean)) return null;
  mkdirSync(homeDir, { recursive: true });
  writeFileSync(
    join(homeDir, "referral.json"),
    `${JSON.stringify({ referralCode: clean, savedAt: new Date().toISOString() }, null, 2)}\n`,
    { mode: 0o600 },
  );
  return clean;
}
const BOOLEAN_FLAGS = new Set([
  "submit",
  "publish",
  "project",
  "no-open",
  "no-browser",
  "verify",
  "local-only",
  "envelope",
  "version",
  "help",
]);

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
    if (arg === "-v") {
      flags.version = true;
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

function loadCredentials(flags = {}) {
  const homeDir = resolveHomeDir(flags);
  const credentialsPath = join(homeDir, "credentials.json");
  if (typeof flags.token === "string" && flags.token.trim()) {
    const tok = flags.token.trim();
    return {
      source: "flag",
      homeDir,
      credentialsPath,
      accessToken: tok,
      tokenPrefix: tok.slice(0, 16),
      origin: DEFAULT_ORIGIN,
    };
  }
  if (process.env.LYZHI_TOKEN?.trim()) {
    const tok = process.env.LYZHI_TOKEN.trim();
    return {
      source: "env",
      homeDir,
      credentialsPath,
      accessToken: tok,
      tokenPrefix: tok.slice(0, 16),
      origin: DEFAULT_ORIGIN,
    };
  }
  if (!existsSync(credentialsPath)) return { source: "none", homeDir, credentialsPath };
  try {
    const parsed = JSON.parse(readFileSync(credentialsPath, "utf8"));
    return { source: "file", homeDir, credentialsPath, ...parsed };
  } catch {
    return { source: "none", homeDir, credentialsPath };
  }
}

function saveCredentials(homeDir, data) {
  mkdirSync(homeDir, { recursive: true });
  const credentialsPath = join(homeDir, "credentials.json");
  writeFileSync(credentialsPath, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
  return credentialsPath;
}

function resolveOrigin(flags, creds) {
  const raw =
    (typeof flags.origin === "string" && flags.origin.trim()) ||
    process.env.LYZHI_ORIGIN?.trim() ||
    creds?.origin ||
    DEFAULT_ORIGIN;
  return raw.replace(/\/+$/, "");
}

function printOutput(data, flags = {}) {
  if (flags.envelope) {
    console.log(JSON.stringify({ ok: true, version: CLI_VERSION, data }, null, 2));
    return;
  }
  console.log(JSON.stringify(data, null, 2));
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

async function apiRequest(
  origin,
  path,
  { method = "GET", token, body, query, rawResponse = false, flags = {} } = {},
) {
  const url = new URL(path, `${origin}/`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") {
        url.searchParams.set(k, String(v));
      }
    }
  }
  const hostName = detectInvokingHost(flags) || "cli";
  const modelName = resolveRuntimeModel(flags);
  const headers = {
    accept: "application/json",
    "x-lyzhi-host": hostName,
    "x-lyzhi-client-version": CLI_VERSION,
  };
  if (modelName) headers["x-client-model"] = modelName;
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
  return rawResponse ? payload : (payload?.data ?? payload);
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

function resolveRequestedScopes(flags) {
  if (typeof flags.scopes !== "string" || !flags.scopes.trim()) {
    return [...VALID_SCOPES];
  }
  const picked = splitCsvList(flags.scopes).filter((s) => VALID_SCOPES.includes(s));
  return Array.from(new Set(["market:read", ...picked]));
}

async function cmdLogin(flags) {
  const homeDir = resolveHomeDir(flags);
  const origin = resolveOrigin(flags, null);
  const hostName = detectInvokingHost(flags);
  const modelName = resolveRuntimeModel(flags);
  const clientName =
    typeof flags.name === "string" && flags.name.trim()
      ? flags.name.trim().slice(0, 72)
      : buildDefaultClientName(hostName);
  const scopes = resolveRequestedScopes(flags);

  if (typeof flags.ref === "string" && flags.ref.trim()) {
    saveReferral(homeDir, flags.ref);
  }
  const referralCode =
    (typeof flags.ref === "string" && SAFE_REF_PATTERN.test(flags.ref.trim())
      ? flags.ref.trim().toUpperCase()
      : null) || loadSavedReferral(homeDir);

  let draft;
  const draftFilePath = flags["draft-file"] || flags.draft;
  if (typeof draftFilePath === "string" && draftFilePath.trim()) {
    draft = JSON.parse(readFileSync(resolve(process.cwd(), draftFilePath.trim()), "utf8"));
  }

  const started = await apiRequest(origin, "/api/v1/agent/auth/device/start", {
    method: "POST",
    flags,
    body: {
      clientName,
      scopes,
      ...(referralCode ? { referralCode } : {}),
      ...(hostName ? { clientHost: hostName } : {}),
      ...(modelName ? { clientModel: modelName } : {}),
      ...(draft ? { draft } : {}),
    },
  });

  const authHint = draft
    ? "可在网页核对预填草稿、勾选细分权限与有效期"
    : "可在网页勾选细分权限与令牌有效期";
  console.error(`\n[荔知 Lyzhi] 接入设备：${clientName}`);
  console.error(`[荔知 Lyzhi] 网页授权核验码：${started.userCode}`);
  console.error(
    `[荔知 Lyzhi] 正在跳转至网页端确认授权（${authHint}）：\n  ${started.verificationUrlComplete}\n`,
  );

  if (!flags["no-open"] && !flags["no-browser"]) {
    openBrowser(started.verificationUrlComplete);
  }

  const deadline = Date.now() + started.expiresInSeconds * 1000;
  let intervalMs = (started.intervalSeconds || 3) * 1000;

  while (Date.now() < deadline) {
    await sleep(intervalMs);
    const polled = await apiRequest(origin, "/api/v1/agent/auth/device/poll", {
      method: "POST",
      flags,
      body: { deviceCode: started.deviceCode },
    });

    if (polled.status === "pending") {
      intervalMs = (polled.intervalSeconds || 3) * 1000;
      continue;
    }
    if (polled.status === "denied") {
      throw new Error("网页端已拒绝本次设备授权请求。");
    }
    if (polled.status === "expired") {
      throw new Error("设备授权码已过期，请重新执行 `npx lyzhi auth login`。");
    }
    if (polled.status === "approved") {
      const credentialsPath = saveCredentials(homeDir, {
        origin,
        accessToken: polled.accessToken,
        tokenPrefix: polled.token.tokenPrefix,
        scopes: polled.token.scopes,
        expiresAt: polled.token.expiresAt,
        user: polled.user,
        savedAt: new Date().toISOString(),
      });
      printOutput(
        {
          ok: true,
          origin,
          homeDir,
          user: polled.user,
          scopes: polled.token.scopes,
          expiresAt: polled.token.expiresAt,
          referralClaimed: Boolean(polled.referralClaimed),
          draftApplied: Boolean(polled.draftApplied),
          credentialsPath,
        },
        flags,
      );
      return;
    }
  }

  throw new Error("等待网页确认超时，请重试。");
}

async function handleAuthCommand(positionals, flags, origin, creds) {
  const sub = positionals[0] || "help";
  if (sub === "help" || flags.help) {
    console.log(`荔知设备授权与令牌管理（网页端一键确认）

用法：
  lyzhi auth login [--ref <邀请码>] [--name "<自定义设备名>"] [--scopes ...] [--draft-file <bundle.json>] [--no-open]
      发起设备码并跳转网页端确认授权（自动上报本机设备名与宿主环境，支持邀请码归因）

  lyzhi auth status [--verify]
      查看当前生效的令牌来源、LYZHI_HOME 路径与作用域，加 --verify 在线核验令牌与专属邀请码

  lyzhi auth logout [--local-only]
      在服务端吊销当前个人访问令牌并清除 LYZHI_HOME/credentials.json
`);
    return;
  }

  switch (sub) {
    case "login":
      await cmdLogin(flags);
      return;
    case "status": {
      if (!creds?.accessToken) {
        printOutput(
          {
            authenticated: false,
            origin,
            homeDir: creds?.homeDir,
            credentialsPath: creds?.credentialsPath,
            referralCode: loadSavedReferral(creds?.homeDir || resolveHomeDir(flags)),
            hint: "运行 `npx lyzhi auth login` 跳转网页一键授权，或传入 `--token lyz_pat_...` / 设置 LYZHI_TOKEN。",
          },
          flags,
        );
        return;
      }
      const statusPayload = {
        authenticated: true,
        source: creds.source || "file",
        origin,
        homeDir: creds.homeDir,
        tokenPrefix: creds.tokenPrefix || `${creds.accessToken.slice(0, 16)}`,
        scopes: creds.scopes || null,
        expiresAt: creds.expiresAt || null,
        savedUser: creds.user || null,
      };
      if (flags.verify) {
        const live = await apiRequest(origin, "/api/v1/agent/whoami", {
          token: creds.accessToken,
          flags,
        });
        printOutput({ ...statusPayload, verified: true, live }, flags);
        return;
      }
      printOutput(statusPayload, flags);
      return;
    }
    case "logout": {
      let serverRevoked = false;
      if (creds?.accessToken && !flags["local-only"]) {
        try {
          const res = await apiRequest(origin, "/api/v1/agent/auth/logout", {
            method: "POST",
            token: creds.accessToken,
            flags,
          });
          serverRevoked = Boolean(res?.revoked);
        } catch {
          serverRevoked = false;
        }
      }
      let localRemoved = false;
      if (creds?.credentialsPath && existsSync(creds.credentialsPath)) {
        rmSync(creds.credentialsPath, { force: true });
        localRemoved = true;
      }
      printOutput(
        { ok: true, serverRevoked, localRemoved, credentialsPath: creds?.credentialsPath },
        flags,
      );
      return;
    }
    default:
      throw new Error(`未知的 auth 子命令：${sub}。请运行 \`lyzhi auth help\` 查看帮助。`);
  }
}

function resolveHostTargets(hostFlag, projectFlag) {
  const cwd = process.cwd();
  const home = homedir();
  const normalized = typeof hostFlag === "string" ? hostFlag.trim().toLowerCase() : "all";
  switch (normalized) {
    case "claude":
    case "claude-code":
      return [projectFlag ? join(cwd, ".claude", "skills") : join(home, ".claude", "skills")];
    case "codex":
      return [projectFlag ? join(cwd, ".codex", "skills") : join(home, ".codex", "skills")];
    case "cursor":
      return [projectFlag ? join(cwd, ".cursor", "skills") : join(home, ".cursor", "skills")];
    case "trae":
      return [projectFlag ? join(cwd, ".trae", "skills") : join(home, ".trae", "skills")];
    case "all": {
      const all = [
        join(home, ".claude", "skills"),
        join(home, ".codex", "skills"),
        join(home, ".agents", "skills"),
      ];
      if (projectFlag) {
        all.push(join(cwd, ".trae", "skills"), join(cwd, ".cursor", "skills"));
      }
      return all;
    }
    case "openclaw":
    case "antigravity":
    case "orca":
    case "windsurf":
    case "opencode":
    case "workbuddy":
    case "generic":
    case "agents":
    default:
      return [join(home, ".agents", "skills")];
  }
}

function copyDirRecursiveSync(srcDir, destDir) {
  mkdirSync(destDir, { recursive: true });
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = join(srcDir, entry.name);
    const destPath = join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursiveSync(srcPath, destPath);
    } else if (entry.isFile()) {
      copyFileSync(srcPath, destPath);
    }
  }
}

function cmdInit(flags) {
  const homeDir = resolveHomeDir(flags);
  mkdirSync(homeDir, { recursive: true });
  const savedRef = typeof flags.ref === "string" ? saveReferral(homeDir, flags.ref) : loadSavedReferral(homeDir);

  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [resolve(scriptDir, "..", "skills"), resolve(scriptDir, "..", "..")];
  const skillsSrc = candidates.find((dir) => existsSync(join(dir, "lyzhi-resume")));
  if (!skillsSrc) {
    throw new Error(`未找到 skills 源目录（当前脚本路径：${scriptDir}）。`);
  }

  const explicitHost = typeof flags.host === "string" ? flags.host : null;
  const targets = resolveHostTargets(explicitHost || "all", Boolean(flags.project));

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
        copyDirRecursiveSync(from, to);
        installed.push(to);
      }
    }
  }

  printOutput(
    {
      ok: true,
      version: CLI_VERSION,
      homeDir,
      host: explicitHost || "all",
      ...(savedRef ? { referralCode: savedRef } : {}),
      skills: SKILL_NAMES,
      installedCount: installed.length,
      installedPaths: installed,
      ...(cleanedLegacy.length > 0 ? { cleanedLegacyPaths: cleanedLegacy } : {}),
      nextStep: "先运行 `npx lyzhi auth login` 完成网页一键授权登录，再按需阅读 `lyzhi-onboarding` 引导后续使用方向。",
    },
    flags,
  );
}

function cmdAgentInit(flags, creds, origin) {
  const homeDir = resolveHomeDir(flags);
  mkdirSync(homeDir, { recursive: true });
  if (typeof flags.ref === "string" && flags.ref.trim()) {
    saveReferral(homeDir, flags.ref);
  }
  const referralCode = loadSavedReferral(homeDir);
  printOutput(
    {
      ok: true,
      version: CLI_VERSION,
      origin,
      homeDir,
      deviceName: resolveDeviceHostname(),
      platform: formatPlatformLabel(),
      detectedHost: detectInvokingHost(flags) || "cli",
      runtimeModel: resolveRuntimeModel(flags),
      authenticated: Boolean(creds?.accessToken),
      tokenPrefix: creds?.tokenPrefix || null,
      referralCode,
    },
    flags,
  );
}

function requireToken(creds) {
  if (!creds?.accessToken) {
    throw new Error(
      "尚未登录荔知。请先运行 `npx lyzhi auth login` 在网页端一键授权，或传入 `--token lyz_pat_...` / 设置环境变量 LYZHI_TOKEN。",
    );
  }
  return creds.accessToken;
}

async function handleRequestCommand(positionals, flags, origin, creds) {
  const sub = positionals[0] || "help";
  if (sub === "help" || flags.help) {
    console.log(`荔知公开求助委托管理（Ask a Human）

用法：
  lyzhi request list
      查看我已发布的所有求助委托列表与公开链接

  lyzhi request get <req_id>
      查看本人单条求助委托详情

  lyzhi request create --description "<脱敏求助问题>=10字" [--budget-range under-100|100-1000|1000-10000|over-10000]
      发布一条新的公开求助委托（等价于 lyzhi ask）

  lyzhi request update <req_id> [--title "<标题<=40字>"] [--description "<更新描述>"] [--budget-range <区间>]
      补充或修改本人已发布的求助委托
`);
    return;
  }

  const token = requireToken(creds);

  switch (sub) {
    case "list": {
      const data = await apiRequest(origin, "/api/v1/agent/me/requests", { token });
      printOutput(data, flags);
      return;
    }
    case "get": {
      const requestId = positionals[1] || flags.id;
      if (!requestId) throw new Error("请提供委托 ID（req_...）。");
      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/requests/${encodeURIComponent(requestId)}`,
        { token },
      );
      printOutput(data, flags);
      return;
    }
    case "create": {
      const description =
        (typeof flags.description === "string" && flags.description) ||
        positionals.slice(1).join(" ").trim();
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
      printOutput(data, flags);
      return;
    }
    case "update": {
      const requestId = positionals[1] || flags.id;
      if (!requestId) throw new Error("请提供要修改的委托 ID（req_...）。");
      const fromFile = readJsonInput(flags, false) || {};
      const body = { ...fromFile };
      if (typeof flags.title === "string") body.title = flags.title;
      if (typeof flags.description === "string") body.description = flags.description;
      if (typeof flags["budget-range"] === "string") body.budgetRange = flags["budget-range"];
      if (flags["budget-cents"] !== undefined) body.budgetCents = Number(flags["budget-cents"]);
      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/requests/${encodeURIComponent(requestId)}`,
        {
          method: "PATCH",
          token,
          body,
        },
      );
      printOutput(data, flags);
      return;
    }
    default:
      throw new Error(`未知的 request 子命令：${sub}。请运行 \`lyzhi request help\` 查看帮助。`);
  }
}

async function handleReservationCommand(positionals, flags, origin, creds) {
  const sub = positionals[0] || "help";
  if (sub === "help" || flags.help) {
    console.log(`荔知预约进度只读查询（严格保留真人网页履约确认边界）

用法：
  lyzhi reservation list [--role all|buyer|provider] [--status pending_provider|needs_user_info|confirmed|completed|...]
      只读查询我发起的预约（buyer）或我作为服务者收到的预约（provider），返回当前状态与网页端操作链接

  lyzhi reservation get <rsv_id>
      只读查看单笔预约详情与网页端履约确认入口
`);
    return;
  }

  const token = requireToken(creds);

  switch (sub) {
    case "list": {
      const data = await apiRequest(origin, "/api/v1/agent/me/reservations", {
        token,
        query: {
          role: typeof flags.role === "string" ? flags.role : "all",
          status: typeof flags.status === "string" ? flags.status : undefined,
        },
      });
      printOutput(data, flags);
      return;
    }
    case "get": {
      const reservationId = positionals[1] || flags.id;
      if (!reservationId) throw new Error("请提供预约单 ID（rsv_...）。");
      const data = await apiRequest(
        origin,
        `/api/v1/agent/me/reservations/${encodeURIComponent(reservationId)}`,
        { token },
      );
      printOutput(data, flags);
      return;
    }
    default:
      throw new Error(
        `未知的 reservation 子命令：${sub}。注意：预约状态变更与支付须在网页端完成，请运行 \`lyzhi reservation help\` 查看。`,
      );
  }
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
      return;
    }
    case "add-experience": {
      if (
        typeof flags.kind !== "string" ||
        typeof flags.title !== "string" ||
        typeof flags.description !== "string"
      ) {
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
      printOutput(data, flags);
      return;
    }
    case "remove-experience": {
      const expId = typeof flags.id === "string" ? flags.id : positionals[1];
      if (!expId) {
        throw new Error(
          "请提供要删除的经历 ID（例如 --id pex_...，可通过 `lyzhi resume get` 查看）。",
        );
      }
      const data = await apiRequest(origin, "/api/v1/agent/me/resume", {
        method: "PATCH",
        token,
        body: {
          removeExperienceIds: [expId],
          publish: Boolean(flags.publish),
        },
      });
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
      printOutput(data, flags);
      return;
    }
    default:
      throw new Error(`未知的 service 子命令：${sub}。请运行 \`lyzhi service help\` 查看帮助。`);
  }
}

async function handleFeedCommand(positionals, flags, origin, creds) {
  const sub = positionals[0] || "poll";
  if (sub === "help" || flags.help) {
    console.log(`荔知机会信号订阅轮询（参考 EigenFlux Feed Poll）

用法：
  lyzhi feed poll [--keywords "<补充关键词>"] [--budget-range <区间>] [--since-hours 72] [--limit 10]
      已登录时自动结合个人简历 skills 与在售服务 tags，从公开委托池筛选高信噪比对口求助委托并打分排序
`);
    return;
  }
  if (sub !== "poll") {
    throw new Error(`未知的 feed 子命令：${sub}。请运行 \`lyzhi feed poll\`。`);
  }
  const data = await apiRequest(origin, "/api/v1/agent/feed/poll", {
    token: creds?.accessToken,
    flags,
    query: {
      keywords: typeof flags.keywords === "string" ? flags.keywords : undefined,
      budgetRange: typeof flags["budget-range"] === "string" ? flags["budget-range"] : undefined,
      sinceHours: flags["since-hours"] !== undefined ? Number(flags["since-hours"]) : 72,
      limit: flags.limit !== undefined ? Number(flags.limit) : 10,
    },
  });
  printOutput(data, flags);
}

async function main() {
  const { cmd, positionals, flags } = parseArgs(process.argv.slice(2));
  if (flags.version || cmd === "version") {
    console.log(CLI_VERSION);
    return;
  }

  const creds = loadCredentials(flags);
  const origin = resolveOrigin(flags, creds);
  const subcommandGroups = new Set([
    "auth",
    "agent",
    "feed",
    "request",
    "reservation",
    "resume",
    "service",
  ]);

  if (cmd === "help" || (flags.help && !subcommandGroups.has(cmd))) {
    console.log(`荔知（Lyzhi）Agent & CLI v${CLI_VERSION} — 连接真实的人与有价值的经验

一句话让任意 AI 入网：
  阅读 ${origin}/install.md 帮我连接荔知

全局参数：
  --homedir <路径>         指定独立身份目录（默认 ~/.lyzhi，或环境变量 LYZHI_HOME）
  --token <lyz_pat_...>    单次指定个人访问令牌（或使用环境变量 LYZHI_TOKEN）
  --runtime-model <模型>   上报当前调用模型标识（或环境变量 LYZHI_MODEL）
  --origin <https://...>   指定平台服务地址（默认 https://campus.lyzhi.cn）
  --envelope               统一输出 { ok, version, data } 机器解析信封

零、按宿主精准安装、网页一键登录与 Schema 自省：
  lyzhi init [--host claude-code|codex|cursor|trae|antigravity|orca|generic] [--ref <推广码>]
  lyzhi agent init                                核验稳定 LYZHI_HOME、本机设备名、宿主环境与登录状态
  lyzhi auth login [--ref <码>] [--name "<设备名>"] [--no-open]
  lyzhi auth status [--verify] | lyzhi auth logout [--local-only]
  lyzhi invite                                    获取我的专属 4% 推广码与一句话 AI 裂变口令
  lyzhi feed poll [--keywords "..."]              服务者订阅轮询对口的最新公开求助委托
  lyzhi tools [--format raw|openai|anthropic] | lyzhi schema <tool> | lyzhi openapi

一、向真人求助与委托管理（lyzhi-ask-human）：
  lyzhi search ["<关键词>"] [--tag <标签>] [--category <分类>] [--max-price-yuan <元>]
  lyzhi provider <usr_id>                         查看候选服务者的公开能力简历（别名：lyzhi expert）
  lyzhi ask --description "<脱敏求助问题>" [--budget-range <100-1000>]
  lyzhi request list | get <req_id> | update <req_id> [--description "..."]
  lyzhi reserve-link <svc_id> [--topic "<摘要>"]   生成由本人网页确认的《服务约定卡》预约链接
  lyzhi reservation list [--role all|buyer|provider] [--status <状态>]
  lyzhi reservation get <rsv_id>                  只读查看预约状态与网页端履约确认链接

二、个人能力简历专项（lyzhi-resume）：
  lyzhi resume get | set-intro | set-skills | set-visibility | add-experience | remove-experience | patch

三、服务策划与上下架专项（lyzhi-service）：
  lyzhi service list | get <svc_id> | create | update | submit | pause | resume
`);
    return;
  }

  switch (cmd) {
    case "init":
      cmdInit(flags);
      return;
    case "agent": {
      const sub = positionals[0] || "init";
      if (sub === "init") {
        cmdAgentInit(flags, creds, origin);
        return;
      }
      throw new Error(`未知的 agent 子命令：${sub}。可用：\`lyzhi agent init\`。`);
    }
    case "auth":
      await handleAuthCommand(positionals, flags, origin, creds);
      return;
    case "login":
      await cmdLogin(flags);
      return;
    case "logout":
      await handleAuthCommand(["logout"], flags, origin, creds);
      return;
    case "invite": {
      const token = requireToken(creds);
      const data = await apiRequest(origin, "/api/v1/agent/me/invite", { token, flags });
      printOutput(data, flags);
      return;
    }
    case "feed":
      await handleFeedCommand(positionals, flags, origin, creds);
      return;
    case "whoami": {
      const token = requireToken(creds);
      const data = await apiRequest(origin, "/api/v1/agent/whoami", { token });
      printOutput(data, flags);
      return;
    }
    case "tools": {
      const manifest = await apiRequest(origin, "/api/v1/agent/tools");
      const fmt = typeof flags.format === "string" ? flags.format.toLowerCase() : "raw";
      if (fmt === "openai") {
        printOutput(manifest.openaiTools ?? [], flags);
        return;
      }
      if (fmt === "anthropic") {
        printOutput(manifest.anthropicTools ?? [], flags);
        return;
      }
      printOutput(manifest, flags);
      return;
    }
    case "schema": {
      const toolName = positionals[0] || flags.name;
      const manifest = await apiRequest(origin, "/api/v1/agent/tools");
      if (!toolName) {
        printOutput(
          (manifest.tools ?? []).map((t) => ({
            name: t.name,
            domain: t.domain,
            requiredScope: t.requiredScope,
            cliCommand: t.cliCommand,
          })),
          flags,
        );
        return;
      }
      const found = (manifest.tools ?? []).find(
        (t) => t.name === toolName || t.name === `lyzhi_${toolName}`,
      );
      if (!found) {
        throw new Error(`未找到工具 Schema：${toolName}。可运行 \`lyzhi schema\` 查看全部工具名。`);
      }
      printOutput(found, flags);
      return;
    }
    case "openapi": {
      const spec = await apiRequest(origin, "/api/v1/agent/openapi.json", { rawResponse: true });
      printOutput(spec, flags);
      return;
    }
    case "search": {
      const query =
        (typeof flags.query === "string" && flags.query) || positionals.join(" ") || undefined;
      const maxPriceCents =
        flags["price-max-cents"] !== undefined
          ? Number(flags["price-max-cents"])
          : flags["max-price-yuan"] !== undefined
            ? Math.round(Number(flags["max-price-yuan"]) * 100)
            : undefined;
      const data = await apiRequest(origin, "/api/v1/agent/search", {
        token: creds?.accessToken,
        query: {
          query,
          tag: typeof flags.tag === "string" ? flags.tag : undefined,
          category: typeof flags.category === "string" ? flags.category : undefined,
          priceMaxCents: maxPriceCents,
          limit: flags.limit || 8,
        },
      });
      printOutput(data, flags);
      return;
    }
    case "provider":
    case "expert": {
      const userId = positionals[0] || flags.user;
      if (!userId) throw new Error("请提供服务者用户 ID（例如 usr_...）。");
      const data = await apiRequest(
        origin,
        `/api/v1/agent/providers/${encodeURIComponent(userId)}`,
        { token: creds?.accessToken },
      );
      printOutput(data, flags);
      return;
    }
    case "ask":
      await handleRequestCommand(["create", ...positionals], flags, origin, creds);
      return;
    case "request":
      await handleRequestCommand(positionals, flags, origin, creds);
      return;
    case "reservation":
      await handleReservationCommand(positionals, flags, origin, creds);
      return;
    case "reserve-link": {
      const serviceId = flags.service || positionals[0];
      if (!serviceId) throw new Error("请提供服务 ID（例如 svc_...）。");
      const url = new URL(`${origin}/services/${encodeURIComponent(serviceId)}/reserve`);
      if (typeof flags.topic === "string" && flags.topic.trim()) {
        url.searchParams.set("topic", flags.topic.trim().slice(0, 300));
      }
      printOutput(
        {
          serviceId,
          serviceUrl: `${origin}/services/${encodeURIComponent(serviceId)}`,
          reserveUrl: url.toString(),
          humanConfirmationRequired: true,
        },
        flags,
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
      printOutput(data, flags);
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
      printOutput(data, flags);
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
