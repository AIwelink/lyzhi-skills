#!/usr/bin/env node

import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ORIGIN = process.env.LYZHI_ORIGIN?.trim() || "https://campus.lyzhi.cn";
const CONFIG_DIR = join(homedir(), ".lyzhi");
const CREDENTIALS_PATH = join(CONFIG_DIR, "credentials.json");

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx > 0) {
        flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else {
        const next = argv[i + 1];
        if (next && !next.startsWith("--")) {
          flags[arg.slice(2)] = next;
          i += 1;
        } else {
          flags[arg.slice(2)] = true;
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
  const repoRoot = resolve(scriptDir, "..");
  const skillsSrc = join(repoRoot, "skills");
  if (!existsSync(skillsSrc)) {
    throw new Error(`未找到 skills 目录（当前脚本路径：${scriptDir}）。`);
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
  for (const targetRoot of targets) {
    mkdirSync(targetRoot, { recursive: true });
    for (const skillName of ["lyzhi-ask-human", "lyzhi-publish-service"]) {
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
        installedCount: installed.length,
        installedPaths: installed,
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

async function main() {
  const { cmd, positionals, flags } = parseArgs(process.argv.slice(2));
  const creds = loadCredentials();
  const origin = resolveOrigin(flags, creds);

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
      const query = flags.query || positionals.join(" ") || "";
      const data = await apiRequest(origin, "/api/v1/agent/search", {
        token: creds?.accessToken,
        query: {
          query,
          category: flags.category,
          priceMaxCents: flags["price-max-cents"],
          limit: flags.limit || 8,
        },
      });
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
        ...(flags["budget-range"] ? { budgetRange: flags["budget-range"] } : {}),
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
    case "bundle-get": {
      const token = requireToken(creds);
      const data = await apiRequest(origin, "/api/v1/agent/me/bundle", { token });
      console.log(JSON.stringify(data, null, 2));
      return;
    }
    case "bundle-push": {
      const token = requireToken(creds);
      const filePath = flags.file;
      const rawJson =
        typeof filePath === "string"
          ? readFileSync(resolve(process.cwd(), filePath), "utf8")
          : readFileSync(0, "utf8");
      const parsed = JSON.parse(rawJson);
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
      console.log(`荔知（Lyzhi）Agent CLI — 连接真实的人与经验

用法：
  lyzhi init [--project]                          将双核心 Skill 安装到本机 Claude Code / Codex / Agents 目录
  lyzhi login [--origin https://campus.lyzhi.cn]  打开浏览器一键设备授权登录
  lyzhi whoami                                    查看当前绑定账号与令牌作用域
  lyzhi search "<关键词>" [--category education]   搜索对口真人学长服务与公开委托
  lyzhi ask --description "<脱敏求助问题>"          发布公开求助委托（Ask a Human）
  lyzhi reserve-link <svc_id> [--topic "<摘要>"]   生成由本人网页确认的《服务约定卡》预约链接
  lyzhi bundle-get                                读取当前个人简历主页与已有服务
  lyzhi bundle-push --file bundle.json [--submit] 推送个人简历与服务（默认存草稿，加 --submit 直接提审）
`);
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  process.exit(1);
});
