// src/transcript-reader.mjs
import { randomBytes } from "node:crypto";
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
var MAX_PROJECT_KEY_LEN = 256;
var SESSION_STATE_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
var subagentHeaderCache = /* @__PURE__ */ new Map();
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
function hookSessionsDir(dataDir = resolveDataDir()) {
  return join(dataDir, "sessions");
}
function sleepSync(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
  }
}
function writeAtomic(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  const suffix = randomBytes(4).toString("hex");
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${suffix}.tmp`;
  try {
    writeFileSync(tmp, content, "utf8");
    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        renameSync(tmp, filePath);
        return;
      } catch (err) {
        lastErr = err;
        if (err?.code === "EPERM" || err?.code === "EBUSY" || err?.code === "EACCES") {
          sleepSync(15 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}
function normalizeProjectKey(rawKey) {
  if (!rawKey || typeof rawKey !== "string") return "";
  const cleaned = rawKey.trim().replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();
  if (!cleaned || cleaned.length > MAX_PROJECT_KEY_LEN) return "";
  if (cleaned === "__proto__" || cleaned === "constructor" || cleaned === "prototype") return "";
  return cleaned;
}
function projectNameFromPath(rawPath) {
  if (!rawPath || typeof rawPath !== "string") return "";
  const cleaned = rawPath.trim().replace(/[\\/]+$/, "");
  if (!cleaned) return "";
  return basename(cleaned);
}
function isSubagentTranscript(transcriptPath) {
  if (!transcriptPath || !existsSync(transcriptPath)) return false;
  let stat;
  try {
    stat = statSync(transcriptPath);
  } catch {
    return false;
  }
  const cached = subagentHeaderCache.get(transcriptPath);
  if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
    return cached.isSubagent;
  }
  let fd;
  let isSubagent = false;
  try {
    fd = openSync(transcriptPath, "r");
    const len = Math.min(stat.size, 2048);
    if (len > 0) {
      const buf = Buffer.allocUnsafe(len);
      const bytesRead = readSync(fd, buf, 0, len, 0);
      const firstLine = buf.toString("utf8", 0, bytesRead).split("\n")[0]?.trim() || "";
      if (firstLine) {
        try {
          const entry = JSON.parse(firstLine);
          if (entry.type === "SYSTEM_MESSAGE" || entry.source === "SYSTEM") {
            isSubagent = true;
          }
        } catch {
          if (firstLine.includes('"source":"SYSTEM"') || firstLine.includes('"type":"SYSTEM_MESSAGE"')) {
            isSubagent = true;
          }
        }
      }
    }
  } catch {
    isSubagent = false;
  } finally {
    if (fd !== void 0) {
      try {
        closeSync(fd);
      } catch {
      }
    }
  }
  subagentHeaderCache.set(transcriptPath, { size: stat.size, mtimeMs: stat.mtimeMs, isSubagent });
  if (subagentHeaderCache.size > 300) {
    const firstKey = subagentHeaderCache.keys().next().value;
    subagentHeaderCache.delete(firstKey);
  }
  return isSubagent;
}
function recordHookSession(info, dataDir = resolveDataDir()) {
  if (!isValidConversationId(info?.conversationId)) return null;
  if (info.isSubagent || info.parentConversationId) return null;
  if (info.transcriptPath && isSubagentTranscript(info.transcriptPath)) return null;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const cwd = typeof info.cwd === "string" ? info.cwd : "";
  const workspace = Array.isArray(info.workspacePaths) && info.workspacePaths[0] ? String(info.workspacePaths[0]) : cwd;
  const workspaceKey = normalizeProjectKey(workspace ? `path:${workspace}` : "");
  const projectName = info.projectName || projectNameFromPath(workspace) || "";
  const entry = {
    conversationId: info.conversationId,
    workspaceKey,
    projectName,
    cwd,
    event: typeof info.event === "string" ? info.event : "",
    updatedAt: nowIso
  };
  const sessionFile = join(hookSessionsDir(dataDir), `${info.conversationId}.json`);
  writeAtomic(sessionFile, JSON.stringify(entry));
  return entry;
}

// src/hook.mjs
var MAX_STDIN_BYTES = 2 * 1024 * 1024;
async function readStdinJson() {
  if (process.stdin.isTTY) return null;
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of process.stdin) {
      total += chunk.length;
      if (total > MAX_STDIN_BYTES) return null;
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
          parentConversationId: payload.parentConversationId || "",
          isSubagent: Boolean(payload.isSubagent),
          transcriptPath: typeof payload.transcriptPath === "string" ? payload.transcriptPath : "",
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
