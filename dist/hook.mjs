// src/transcript-reader.mjs
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
var VALID_ID_RE = /^[A-Za-z0-9_-]{4,128}$/;
function isValidConversationId(id) {
  return typeof id === "string" && VALID_ID_RE.test(id);
}
function resolveDataDir(argv = process.argv, env = process.env) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (typeof arg !== "string") continue;
    if (arg.startsWith("--data_dir=")) {
      const val = arg.slice("--data_dir=".length).trim();
      if (val) return resolve(val);
    } else if (arg === "--data_dir" && argv[i + 1]) {
      return resolve(argv[i + 1]);
    }
  }
  if (env.PLUGIN_DATA && env.PLUGIN_DATA.trim()) {
    return resolve(env.PLUGIN_DATA.trim());
  }
  const base = env.LOCALAPPDATA || join(homedir(), ".config");
  return join(base, "antigravity-context-monitor");
}
function activeSessionsPath(dataDir = resolveDataDir()) {
  return join(dataDir, "active-sessions.json");
}
function writeAtomic(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmp, content, "utf8");
    renameSync(tmp, filePath);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}
function normalizeProjectKey(rawKey) {
  if (!rawKey || typeof rawKey !== "string") return "";
  return rawKey.trim().replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();
}
function projectNameFromPath(rawPath) {
  if (!rawPath || typeof rawPath !== "string") return "";
  const cleaned = rawPath.trim().replace(/[\\/]+$/, "");
  if (!cleaned) return "";
  return basename(cleaned);
}
function readActiveSessionsState(dataDir = resolveDataDir()) {
  try {
    const raw = JSON.parse(readFileSync(activeSessionsPath(dataDir), "utf8"));
    if (!raw || typeof raw !== "object") return { activeConversationId: "", byConversation: {} };
    const byConversation = raw.byConversation && typeof raw.byConversation === "object" ? raw.byConversation : {};
    return {
      activeConversationId: isValidConversationId(raw.activeConversationId) ? raw.activeConversationId : "",
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
      updatedMs: Date.parse(raw.updatedAt || "") || 0,
      byConversation
    };
  } catch {
    return { activeConversationId: "", updatedAt: "", updatedMs: 0, byConversation: {} };
  }
}
function recordHookSession(info, dataDir = resolveDataDir()) {
  if (!isValidConversationId(info?.conversationId)) return null;
  const current = readActiveSessionsState(dataDir);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const cwd = typeof info.cwd === "string" ? info.cwd : "";
  const workspace = Array.isArray(info.workspacePaths) && info.workspacePaths[0] ? String(info.workspacePaths[0]) : cwd;
  const projectKey = normalizeProjectKey(info.projectKey || workspace);
  const projectName = info.projectName || projectNameFromPath(workspace) || "";
  const entry = {
    conversationId: info.conversationId,
    projectKey,
    projectName,
    cwd,
    event: typeof info.event === "string" ? info.event : "",
    updatedAt: nowIso
  };
  const nextMap = { ...current.byConversation, [info.conversationId]: entry };
  const keys = Object.keys(nextMap);
  if (keys.length > 40) {
    keys.sort((a, b) => (Date.parse(nextMap[b]?.updatedAt || "") || 0) - (Date.parse(nextMap[a]?.updatedAt || "") || 0)).slice(40).forEach((k) => {
      delete nextMap[k];
    });
  }
  const payload = {
    activeConversationId: info.conversationId,
    updatedAt: nowIso,
    byConversation: nextMap
  };
  writeAtomic(activeSessionsPath(dataDir), JSON.stringify(payload, null, 2));
  return payload;
}

// src/hook.mjs
var MAX_STDIN_BYTES = 65536;
async function readStdinJson() {
  if (process.stdin.isTTY) return null;
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of process.stdin) {
      total += chunk.length;
      if (total > MAX_STDIN_BYTES) break;
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString("utf8").trim();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}
async function main() {
  const event = process.argv[2] || "hook";
  const payload = await readStdinJson();
  if (payload?.conversationId) {
    try {
      recordHookSession(
        {
          conversationId: payload.conversationId,
          cwd: payload.cwd || "",
          workspacePaths: Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [],
          event
        },
        resolveDataDir(process.argv, process.env)
      );
    } catch {
    }
  }
  process.stdout.write("{}\n");
}
main().catch(() => {
  process.stdout.write("{}\n");
});
