// src/hook.mjs
import { existsSync as existsSync2, readdirSync as readdirSync2, readFileSync as readFileSync2, rmSync as rmSync2, statSync as statSync2 } from "node:fs";
import { join as join2 } from "node:path";

// src/format.mjs
function formatDecimalRu(val) {
  const rounded = Math.round(val * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace(".", ",");
}
function fmtTokensRu(n) {
  const val = Number(n);
  if (!Number.isFinite(val) || val === 0) return "0";
  const sign = val < 0 ? "\u2212" : "";
  const abs = Math.abs(val);
  if (abs < 1e3) {
    return `${sign}${Math.round(abs)}`;
  }
  if (abs < 999500) {
    if (abs < 1e4) {
      return `${sign}${formatDecimalRu(abs / 1e3)}\xA0\u0442\u044B\u0441.`;
    }
    return `${sign}${Math.round(abs / 1e3)}\xA0\u0442\u044B\u0441.`;
  }
  if (abs < 9995e5) {
    return `${sign}${formatDecimalRu(abs / 1e6)}\xA0\u043C\u043B\u043D`;
  }
  return `${sign}${formatDecimalRu(abs / 1e9)}\xA0\u043C\u043B\u0440\u0434`;
}

// src/notice.mjs
var ALERT_PHASES = /* @__PURE__ */ new Set(["warn", "over_limit"]);
function buildContextNotice(snap, prevState = {}) {
  const usage = snap?.usage;
  const window = snap?.settings?.window;
  const userInputMs = Number(snap?.session?.lastUserInputMs) || 0;
  const prevInputMs = Number(prevState?.userInputMs) || 0;
  const prevWarned = Boolean(prevState?.warned);
  if (!usage || !window) return { notice: null, state: { userInputMs: prevInputMs, warned: prevWarned } };
  const newTurn = userInputMs > 0 && userInputMs !== prevInputMs;
  const alert = ALERT_PHASES.has(usage.phase);
  const warnedThisTurn = newTurn ? false : prevWarned;
  const show = alert && !warnedThisTurn;
  const state = { userInputMs: userInputMs || prevInputMs, warned: warnedThisTurn || show };
  if (!show) return { notice: null, state };
  const used = fmtTokensRu(usage.currentContext);
  const limit = fmtTokensRu(window);
  const agentMessage = usage.phase === "over_limit" ? `\u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442 \u0441\u0435\u0441\u0441\u0438\u0438 \u043F\u0440\u0435\u0432\u044B\u0441\u0438\u043B \u043B\u0438\u043C\u0438\u0442: ${used} \u0438\u0437 ${limit} (${usage.pct}%). \u0417\u0430\u0432\u0435\u0440\u0448\u0438 \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u0448\u0430\u0433, \u0441\u043E\u0445\u0440\u0430\u043D\u0438 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u0440\u0430\u0431\u043E\u0442\u044B (HANDOFF \u0438 \u043F\u0430\u043C\u044F\u0442\u044C, \u0435\u0441\u043B\u0438 \u043E\u043D\u0438 \u0435\u0441\u0442\u044C \u0432 \u043F\u0440\u043E\u0435\u043A\u0442\u0435) \u0438 \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0438 \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044E \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C /compact.` : `\u041A\u043E\u043D\u0442\u0435\u043A\u0441\u0442 \u0441\u0435\u0441\u0441\u0438\u0438 \u0437\u0430\u043F\u043E\u043B\u043D\u0435\u043D \u043D\u0430 ${usage.pct}% (${used} \u0438\u0437 ${limit}). \u0417\u0430\u0432\u0435\u0440\u0448\u0438 \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u0448\u0430\u0433, \u0441\u043E\u0445\u0440\u0430\u043D\u0438 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u0440\u0430\u0431\u043E\u0442\u044B (HANDOFF \u0438 \u043F\u0430\u043C\u044F\u0442\u044C, \u0435\u0441\u043B\u0438 \u043E\u043D\u0438 \u0435\u0441\u0442\u044C \u0432 \u043F\u0440\u043E\u0435\u043A\u0442\u0435) \u0438 \u043F\u0440\u0435\u0434\u043B\u043E\u0436\u0438 \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044E \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C /compact.`;
  return { notice: { agentMessage }, state };
}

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
var DEFAULT_WINDOW = 25e4;
var WARN_RATIO = 0.85;
var MIN_WINDOW = 2e4;
var MAX_WINDOW = 2e6;
var VALID_ID_RE = /^[A-Za-z0-9_-]{4,128}$/;
var MAX_PROJECT_KEY_LEN = 256;
var MAX_STORED_PROJECTS = 200;
var SESSION_STATE_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
var transcriptParseCache = /* @__PURE__ */ new Map();
var subagentHeaderCache = /* @__PURE__ */ new Map();
function isValidConversationId(id) {
  return typeof id === "string" && VALID_ID_RE.test(id);
}
function isLoopbackAddress(addr) {
  if (typeof addr !== "string" || !addr.trim()) return false;
  const trimmed = addr.trim();
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i.test(trimmed);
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
function settingsPath(dataDir = resolveDataDir()) {
  return join(dataDir, "settings.json");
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
function clampWindow(value, fallback = DEFAULT_WINDOW) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  if (num < MIN_WINDOW || num > MAX_WINDOW) return fallback;
  return Math.round(num);
}
function safeByProjectMap(rawMap) {
  const map = /* @__PURE__ */ Object.create(null);
  if (!rawMap || typeof rawMap !== "object") return map;
  for (const key of Object.keys(rawMap)) {
    const normalized = normalizeProjectKey(key);
    if (!normalized) continue;
    const entry = rawMap[key];
    if (entry && typeof entry === "object" && Number.isFinite(Number(entry.window))) {
      map[normalized] = {
        window: clampWindow(entry.window, DEFAULT_WINDOW),
        updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : ""
      };
    }
  }
  return map;
}
function readMonitorSettings(dataDir = resolveDataDir(), projectKeys = []) {
  const keys = (Array.isArray(projectKeys) ? projectKeys : [projectKeys]).map((k) => normalizeProjectKey(k)).filter(Boolean);
  try {
    const raw = JSON.parse(readFileSync(settingsPath(dataDir), "utf8"));
    const defaultWindow = clampWindow(raw.defaultWindow ?? raw.window, DEFAULT_WINDOW);
    const byProject = safeByProjectMap(raw.byProject);
    let matchedEntry = null;
    for (const k of keys) {
      if (Object.hasOwn(byProject, k)) {
        matchedEntry = byProject[k];
        break;
      }
    }
    const window = clampWindow(matchedEntry?.window, defaultWindow);
    return {
      window,
      defaultWindow,
      warnAt: Math.round(window * WARN_RATIO),
      warnRatio: WARN_RATIO,
      projectScoped: Boolean(matchedEntry)
    };
  } catch {
    return {
      window: DEFAULT_WINDOW,
      defaultWindow: DEFAULT_WINDOW,
      warnAt: Math.round(DEFAULT_WINDOW * WARN_RATIO),
      warnRatio: WARN_RATIO,
      projectScoped: false
    };
  }
}
function writeMonitorSettings(next, dataDir = resolveDataDir()) {
  const file = settingsPath(dataDir);
  let defaultWindow = DEFAULT_WINDOW;
  let byProject = /* @__PURE__ */ Object.create(null);
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    defaultWindow = clampWindow(parsed.defaultWindow ?? parsed.window, DEFAULT_WINDOW);
    byProject = safeByProjectMap(parsed.byProject);
  } catch {
  }
  const window = clampWindow(next?.window, defaultWindow);
  const rawKeys = [
    ...Array.isArray(next?.projectKeys) ? next.projectKeys : [],
    next?.projectKey || ""
  ];
  const keys = [...new Set(rawKeys.map((k) => normalizeProjectKey(k)).filter(Boolean))];
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (keys.length > 0) {
    for (const k of keys) {
      byProject[k] = { window, updatedAt: nowIso };
    }
    const allKeys = Object.keys(byProject);
    if (allKeys.length > MAX_STORED_PROJECTS) {
      allKeys.sort((a, b) => (Date.parse(byProject[b]?.updatedAt || "") || 0) - (Date.parse(byProject[a]?.updatedAt || "") || 0)).slice(MAX_STORED_PROJECTS).forEach((k) => {
        delete byProject[k];
      });
    }
  } else {
    defaultWindow = window;
  }
  writeAtomic(file, JSON.stringify({ defaultWindow, byProject }, null, 2));
  return readMonitorSettings(dataDir, keys);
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
function readHookSessionsMap(dataDir = resolveDataDir()) {
  const dir = hookSessionsDir(dataDir);
  const map = /* @__PURE__ */ new Map();
  if (!existsSync(dir)) return map;
  let files = [];
  try {
    files = readdirSync(dir);
  } catch {
    return map;
  }
  const now = Date.now();
  for (const name of files) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -5);
    if (!isValidConversationId(id)) continue;
    const full = join(dir, name);
    try {
      const raw = JSON.parse(readFileSync(full, "utf8"));
      const updatedMs = Date.parse(raw?.updatedAt || "") || 0;
      if (updatedMs > 0 && now - updatedMs > SESSION_STATE_TTL_MS) {
        rmSync(full, { force: true });
        continue;
      }
      map.set(id, {
        conversationId: id,
        workspaceKey: normalizeProjectKey(raw?.workspaceKey || ""),
        projectName: typeof raw?.projectName === "string" ? raw.projectName : "",
        cwd: typeof raw?.cwd === "string" ? raw.cwd : "",
        event: typeof raw?.event === "string" ? raw.event : "",
        updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : "",
        updatedMs
      });
    } catch {
    }
  }
  return map;
}
function defaultBrainDirs(env = process.env) {
  const home = homedir();
  const dirs = [];
  if (env.ANTIGRAVITY_APP_DATA_DIR) {
    dirs.push(join(env.ANTIGRAVITY_APP_DATA_DIR, "brain"));
  }
  dirs.push(
    join(home, ".gemini", "antigravity", "brain"),
    join(home, ".gemini", "antigravity-ide", "brain"),
    join(home, ".gemini", "antigravity-cli", "brain")
  );
  return [...new Set(dirs.map((d) => resolve(d)))];
}
function isPathInsideDir(targetPath, baseDir) {
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(targetPath);
  const rel = relative(resolvedBase, resolvedTarget);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}
function resolveTranscriptPath(conversationId, brainDirs = defaultBrainDirs()) {
  if (!isValidConversationId(conversationId)) return null;
  for (const dir of brainDirs) {
    if (!dir || !existsSync(dir)) continue;
    const candidate = resolve(dir, conversationId, ".system_generated", "logs", "transcript.jsonl");
    if (!isPathInsideDir(candidate, dir)) continue;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}
function collectKnownSubagentIds(brainDirs) {
  const subagents = /* @__PURE__ */ new Set();
  for (const dir of brainDirs) {
    if (!dir || !existsSync(dir)) continue;
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (!ent.isDirectory() || !isValidConversationId(ent.name)) continue;
      const subDir = resolve(dir, ent.name, ".system_generated", "subagents");
      if (!existsSync(subDir)) continue;
      try {
        for (const f of readdirSync(subDir)) {
          if (f.endsWith(".json")) {
            const subId = f.slice(0, -5);
            if (isValidConversationId(subId)) subagents.add(subId);
          }
        }
      } catch {
      }
    }
  }
  return subagents;
}
function extractUserTitleFromContent(content) {
  if (typeof content !== "string") return "";
  const match = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/.exec(content);
  return (match ? match[1] : content).replace(/\s+/g, " ").trim().slice(0, 80);
}
function extractTailActivityMs(transcriptPath) {
  let fd;
  try {
    const stat = statSync(transcriptPath);
    const size = stat.size;
    if (size === 0) return 0;
    fd = openSync(transcriptPath, "r");
    const chunkSizes = [32768, 262144, 1048576];
    for (const chunkSize of chunkSizes) {
      const len = Math.min(size, chunkSize);
      const offset = size - len;
      const buf = Buffer.allocUnsafe(len);
      readSync(fd, buf, 0, len, offset);
      const lines = buf.toString("utf8").split("\n");
      if (offset > 0) lines.shift();
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i].trim();
        if (!line) continue;
        try {
          const entry = JSON.parse(line);
          if (entry.created_at) {
            const ms = Date.parse(entry.created_at);
            if (Number.isFinite(ms)) return ms;
          }
        } catch {
        }
      }
      if (len >= size) break;
    }
    return stat.mtimeMs;
  } catch {
    return 0;
  } finally {
    if (fd !== void 0) {
      try {
        closeSync(fd);
      } catch {
      }
    }
  }
}
function parseTranscriptFile(transcriptPath) {
  if (!transcriptPath || !existsSync(transcriptPath)) return null;
  let stat;
  try {
    stat = statSync(transcriptPath);
  } catch {
    return null;
  }
  const cached = transcriptParseCache.get(transcriptPath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.parsed;
  }
  const raw = readFileSync(transcriptPath, "utf8");
  const lines = raw.split("\n");
  let firstUserText = "";
  let totalInput = 0;
  let totalCacheRead = 0;
  let totalOutput = 0;
  let turnsCount = 0;
  let lastModel = null;
  let lastEventKind = null;
  let lastActivityAt = null;
  let lastStepType = null;
  let lastUserInputMs = 0;
  let lastPlannerMs = 0;
  let latest = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const isUser = line.includes('"USER_INPUT"');
    const isPlanner = line.includes('"PLANNER_RESPONSE"');
    const isCheckpoint = line.includes('"CHECKPOINT"');
    if (!isUser && !isPlanner && !isCheckpoint) {
      if (i >= lines.length - 5) {
        try {
          const entry2 = JSON.parse(line);
          if (entry2.created_at) lastActivityAt = entry2.created_at;
          if (entry2.type) lastStepType = entry2.type;
        } catch {
        }
      }
      continue;
    }
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.created_at) lastActivityAt = entry.created_at;
    if (entry.type) lastStepType = entry.type;
    if (entry.type === "USER_INPUT") {
      const ts = Date.parse(entry.created_at || "");
      if (Number.isFinite(ts)) lastUserInputMs = ts;
      if (!firstUserText) {
        firstUserText = extractUserTitleFromContent(entry.content);
      }
      continue;
    }
    if (entry.type === "CHECKPOINT") {
      const compactedSize = Number.isFinite(entry.output_tokens) && entry.output_tokens > 0 ? entry.output_tokens : 0;
      lastEventKind = "checkpoint";
      totalInput += entry.input_tokens || 0;
      totalCacheRead += entry.cache_read_tokens || 0;
      totalOutput += entry.output_tokens || 0;
      latest = {
        model: lastModel,
        inputTokens: compactedSize,
        cacheReadTokens: 0,
        outputTokens: entry.output_tokens || 0,
        totalContext: compactedSize,
        compacted: true,
        createdAt: entry.created_at || null
      };
      continue;
    }
    if (entry.type === "PLANNER_RESPONSE" && Number.isFinite(entry.input_tokens)) {
      const inputTokens = Math.max(0, entry.input_tokens || 0);
      const cacheReadTokens = Number.isFinite(entry.cache_read_tokens) ? Math.max(0, entry.cache_read_tokens) : 0;
      const outputTokens = Number.isFinite(entry.output_tokens) ? Math.max(0, entry.output_tokens) : 0;
      const totalContext = inputTokens + cacheReadTokens;
      const ts = Date.parse(entry.created_at || "");
      if (Number.isFinite(ts)) lastPlannerMs = ts;
      turnsCount += 1;
      lastEventKind = "planner";
      lastModel = entry.model || lastModel;
      totalInput += inputTokens;
      totalCacheRead += cacheReadTokens;
      totalOutput += outputTokens;
      latest = {
        model: lastModel,
        inputTokens,
        cacheReadTokens,
        outputTokens,
        totalContext,
        compacted: false,
        createdAt: entry.created_at || null
      };
    }
  }
  const parsed = {
    latest,
    isCompacted: lastEventKind === "checkpoint",
    turnsCount,
    firstUserText,
    lastModel,
    totalInput,
    totalCacheRead,
    totalOutput,
    lastActivityAt,
    lastStepType,
    lastUserInputMs,
    lastPlannerMs
  };
  transcriptParseCache.set(transcriptPath, { mtimeMs: stat.mtimeMs, size: stat.size, parsed });
  if (transcriptParseCache.size > 32) {
    const firstKey = transcriptParseCache.keys().next().value;
    transcriptParseCache.delete(firstKey);
  }
  return parsed;
}
async function fetchConversationMetadata(env = process.env) {
  const addr = env.ANTIGRAVITY_LS_ADDRESS;
  const csrf = env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !csrf || !isLoopbackAddress(addr)) return /* @__PURE__ */ new Map();
  try {
    const res = await fetch(`http://${addr}/product.v1.ConversationService/ListConversations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Connect-Protocol-Version": "1",
        "x-antigravity-csrf-token": csrf
      },
      body: JSON.stringify({ pageSize: 30 }),
      signal: AbortSignal.timeout(700)
    });
    if (!res.ok) return /* @__PURE__ */ new Map();
    const data = await res.json();
    const map = /* @__PURE__ */ new Map();
    for (const c of data.conversations || []) {
      if (!isValidConversationId(c.id)) continue;
      if (c.metadata?.parentConversationId) continue;
      map.set(c.id, {
        title: c.annotations?.title || c.state?.summary || "",
        projectId: c.metadata?.projectId || "",
        runState: c.state?.runState || "",
        updateTime: c.state?.updateTime || ""
      });
    }
    return map;
  } catch {
    return /* @__PURE__ */ new Map();
  }
}
function discoverSessions(brainDirs = defaultBrainDirs(), metaMap = /* @__PURE__ */ new Map(), hookMap = /* @__PURE__ */ new Map()) {
  const knownSubagents = collectKnownSubagentIds(brainDirs);
  const seen = /* @__PURE__ */ new Set();
  const list = [];
  for (const dir of brainDirs) {
    if (!dir || !existsSync(dir)) continue;
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (!ent.isDirectory() || seen.has(ent.name) || !isValidConversationId(ent.name)) continue;
      if (knownSubagents.has(ent.name)) continue;
      const transcriptPath = resolve(dir, ent.name, ".system_generated", "logs", "transcript.jsonl");
      if (!isPathInsideDir(transcriptPath, dir) || !existsSync(transcriptPath)) continue;
      const meta = metaMap.get(ent.name);
      if (!meta && isSubagentTranscript(transcriptPath)) continue;
      let stat;
      try {
        stat = statSync(transcriptPath);
      } catch {
        continue;
      }
      seen.add(ent.name);
      const hookEntry = hookMap.get(ent.name) || null;
      const tailMs = extractTailActivityMs(transcriptPath);
      const metaMs = meta?.updateTime ? Date.parse(meta.updateTime) : 0;
      const hookMs = hookEntry?.updatedMs || 0;
      const activityMs = Math.max(
        tailMs || 0,
        Number.isFinite(metaMs) ? metaMs : 0,
        hookMs
      ) || stat.mtimeMs;
      const projectIdKey = meta?.projectId ? normalizeProjectKey(`proj:${meta.projectId}`) : "";
      const workspaceKey = hookEntry?.workspaceKey || "";
      const projectKeys = [projectIdKey, workspaceKey].filter(Boolean);
      list.push({
        id: ent.name,
        transcriptPath,
        activityMs,
        title: meta?.title || "",
        projectKey: projectKeys[0] || "",
        projectKeys,
        projectName: hookEntry?.projectName || "",
        runState: meta?.runState || "",
        updateTime: meta?.updateTime || new Date(activityMs).toISOString(),
        hookEvent: hookEntry?.event || "",
        hookMs
      });
    }
  }
  list.sort((a, b) => {
    const aRun = a.runState === "RUN_STATE_RUNNING" ? 1 : 0;
    const bRun = b.runState === "RUN_STATE_RUNNING" ? 1 : 0;
    if (aRun !== bRun) return bRun - aRun;
    return b.activityMs - a.activityMs;
  });
  return list;
}
function computePhase({ currentContext, window, warnAt, isCompacted }) {
  if (isCompacted) return "compacted";
  if (currentContext >= window) return "over_limit";
  if (currentContext >= warnAt) return "warn";
  return "ok";
}
async function getContextSnapshot(options = {}) {
  const {
    conversationId = "",
    projectKey: explicitProjectKey = "",
    transcriptPath: explicitTranscriptPath = "",
    strict = false,
    brainDirs = defaultBrainDirs(),
    dataDir = resolveDataDir(),
    includeMetadata = true,
    updateInfo = null
  } = options;
  const hookMap = readHookSessionsMap(dataDir);
  const metaMap = includeMetadata ? await fetchConversationMetadata() : /* @__PURE__ */ new Map();
  const requestedId = isValidConversationId(conversationId) ? conversationId : "";
  let selected = null;
  if (requestedId) {
    let directPath = null;
    if (explicitTranscriptPath && existsSync(explicitTranscriptPath) && brainDirs.some((d) => d && isPathInsideDir(explicitTranscriptPath, d))) {
      directPath = resolve(explicitTranscriptPath);
    } else {
      directPath = resolveTranscriptPath(requestedId, brainDirs);
    }
    if (directPath) {
      const meta = metaMap.get(requestedId);
      const hookEntry = hookMap.get(requestedId) || null;
      const projectIdKey = meta?.projectId ? normalizeProjectKey(`proj:${meta.projectId}`) : "";
      const workspaceKey = hookEntry?.workspaceKey || "";
      const projectKeys = [projectIdKey, workspaceKey].filter(Boolean);
      selected = {
        id: requestedId,
        transcriptPath: directPath,
        title: meta?.title || "",
        projectKey: projectKeys[0] || "",
        projectKeys,
        projectName: hookEntry?.projectName || "",
        runState: meta?.runState || "",
        updateTime: meta?.updateTime || "",
        hookEvent: hookEntry?.event || "",
        hookMs: hookEntry?.updatedMs || 0
      };
    }
  }
  if (!selected && !(strict && requestedId)) {
    const sessions = discoverSessions(brainDirs, metaMap, hookMap);
    selected = sessions[0] || null;
  }
  if (!selected) {
    const settings2 = readMonitorSettings(dataDir, explicitProjectKey);
    return {
      ok: true,
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      session: null,
      settings: settings2,
      usage: null,
      update: updateInfo
    };
  }
  const lookupKeys = [
    ...selected.projectKeys,
    ...explicitProjectKey ? [explicitProjectKey] : []
  ].filter(Boolean);
  const settings = readMonitorSettings(dataDir, lookupKeys);
  if (includeMetadata && settings.projectScoped && selected.projectKeys.length > 1) {
    const missingKey = selected.projectKeys.find((k) => !readMonitorSettings(dataDir, [k]).projectScoped);
    if (missingKey) {
      try {
        writeMonitorSettings({ window: settings.window, projectKeys: selected.projectKeys }, dataDir);
      } catch {
      }
    }
  }
  const parsed = parseTranscriptFile(selected.transcriptPath);
  const latest = parsed?.latest || null;
  const currentContext = latest ? latest.totalContext : 0;
  const pct = settings.window > 0 ? Math.round(currentContext / settings.window * 100) : 0;
  const phase = latest ? computePhase({
    currentContext,
    window: settings.window,
    warnAt: settings.warnAt,
    isCompacted: parsed.isCompacted
  }) : "ok";
  const now = Date.now();
  const hookRunning = (selected.hookEvent === "pre-invocation" || selected.hookEvent === "post-invocation") && now - selected.hookMs < 45e3;
  const pendingReply = parsed && parsed.lastUserInputMs > parsed.lastPlannerMs && now - parsed.lastUserInputMs < 6e4;
  const isRunning = selected.runState === "RUN_STATE_RUNNING" || hookRunning || Boolean(pendingReply);
  return {
    ok: true,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    session: {
      id: selected.id,
      title: selected.title || parsed?.firstUserText || "\u0422\u0435\u043A\u0443\u0449\u0430\u044F \u0441\u0435\u0441\u0441\u0438\u044F",
      projectKey: lookupKeys[0] || "",
      projectKeys: lookupKeys,
      projectName: selected.projectName || "",
      runState: isRunning ? "RUN_STATE_RUNNING" : selected.runState || "RUN_STATE_IDLE",
      isRunning,
      updateTime: parsed?.lastActivityAt || selected.updateTime,
      lastUserInputMs: parsed?.lastUserInputMs || 0
    },
    settings,
    usage: latest ? {
      model: parsed.lastModel || latest.model || "",
      currentContext,
      inputTokens: latest.inputTokens,
      cacheReadTokens: latest.cacheReadTokens,
      outputTokens: latest.outputTokens,
      pct,
      remainingTokens: Math.max(0, settings.window - currentContext),
      overflowTokens: Math.max(0, currentContext - settings.window),
      turnsCount: parsed.turnsCount,
      totalInput: parsed.totalInput,
      totalCacheRead: parsed.totalCacheRead,
      totalOutput: parsed.totalOutput,
      isCompacted: parsed.isCompacted,
      phase
    } : null,
    update: updateInfo
  };
}

// src/hook.mjs
var MAX_STDIN_BYTES = 2 * 1024 * 1024;
var NOTICE_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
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
function readNoticeState(file) {
  try {
    return existsSync2(file) ? JSON.parse(readFileSync2(file, "utf8")) : {};
  } catch {
    return {};
  }
}
function pruneOldNotices(dir) {
  if (!existsSync2(dir)) return;
  const cutoff = Date.now() - NOTICE_TTL_MS;
  try {
    for (const name of readdirSync2(dir)) {
      if (!name.endsWith(".json")) continue;
      const full = join2(dir, name);
      try {
        if (statSync2(full).mtimeMs < cutoff) rmSync2(full, { force: true });
      } catch {
      }
    }
  } catch {
  }
}
async function contextNoticeOutput(entry, payload, dataDir) {
  const projectKey = typeof payload?.projectId === "string" && payload.projectId ? `proj:${payload.projectId}` : "";
  const transcriptPath = typeof payload?.transcriptPath === "string" ? payload.transcriptPath : "";
  const snap = await getContextSnapshot({
    conversationId: entry.conversationId,
    projectKey,
    transcriptPath,
    strict: true,
    dataDir,
    includeMetadata: false
  });
  if (snap?.session?.id !== entry.conversationId) return null;
  const noticesDir = join2(dataDir, "notices");
  const stateFile = join2(noticesDir, `${entry.conversationId}.json`);
  const prevState = readNoticeState(stateFile);
  const { notice, state } = buildContextNotice(snap, prevState);
  const stateChanged = state.userInputMs !== (Number(prevState?.userInputMs) || 0) || state.warned !== Boolean(prevState?.warned);
  if (stateChanged) {
    writeAtomic(stateFile, JSON.stringify(state));
    pruneOldNotices(noticesDir);
  }
  if (!notice) return null;
  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: notice.agentMessage
        }
      }
    ]
  };
}
async function main() {
  const event = process.argv[2] || "hook";
  const payload = await readStdinJson();
  let output = {};
  if (payload?.conversationId) {
    const dataDir = resolveDataDir(process.argv, process.env);
    try {
      const entry = recordHookSession(
        {
          conversationId: payload.conversationId,
          parentConversationId: payload.parentConversationId || "",
          isSubagent: Boolean(payload.isSubagent),
          transcriptPath: typeof payload.transcriptPath === "string" ? payload.transcriptPath : "",
          cwd: payload.cwd || "",
          workspacePaths: Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [],
          event
        },
        dataDir
      );
      if (entry && event === "pre-invocation") {
        output = await contextNoticeOutput(entry, payload, dataDir) || {};
      }
    } catch {
    }
  }
  process.stdout.write(`${JSON.stringify(output)}
`);
}
main().catch(() => {
  process.stdout.write("{}\n");
});
