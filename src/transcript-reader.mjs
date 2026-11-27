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
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';

export const DEFAULT_WINDOW = 250000;
export const WARN_RATIO = 0.85;
export const MIN_WINDOW = 20000;
export const MAX_WINDOW = 2000000;

const VALID_ID_RE = /^[A-Za-z0-9_-]{4,128}$/;

export function isValidConversationId(id) {
  return typeof id === 'string' && VALID_ID_RE.test(id);
}

export function resolveDataDir(argv = process.argv, env = process.env) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (typeof arg !== 'string') continue;
    if (arg.startsWith('--data_dir=')) {
      const val = arg.slice('--data_dir='.length).trim();
      if (val) return resolve(val);
    } else if (arg === '--data_dir' && argv[i + 1]) {
      return resolve(argv[i + 1]);
    }
  }
  if (env.PLUGIN_DATA && env.PLUGIN_DATA.trim()) {
    return resolve(env.PLUGIN_DATA.trim());
  }
  const base = env.LOCALAPPDATA || join(homedir(), '.config');
  return join(base, 'antigravity-context-monitor');
}

export function settingsPath(dataDir = resolveDataDir()) {
  return join(dataDir, 'settings.json');
}

export function activeSessionsPath(dataDir = resolveDataDir()) {
  return join(dataDir, 'active-sessions.json');
}

export function writeAtomic(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmp, content, 'utf8');
    renameSync(tmp, filePath);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}

export function normalizeProjectKey(rawKey) {
  if (!rawKey || typeof rawKey !== 'string') return '';
  return rawKey.trim().replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase();
}

export function projectNameFromPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  const cleaned = rawPath.trim().replace(/[\\/]+$/, '');
  if (!cleaned) return '';
  return basename(cleaned);
}

function clampWindow(value, fallback = DEFAULT_WINDOW) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  if (num < MIN_WINDOW || num > MAX_WINDOW) return fallback;
  return Math.round(num);
}

export function readMonitorSettings(dataDir = resolveDataDir(), projectKey = '') {
  const normalizedKey = normalizeProjectKey(projectKey);
  try {
    const raw = JSON.parse(readFileSync(settingsPath(dataDir), 'utf8'));
    const defaultWindow = clampWindow(raw.defaultWindow ?? raw.window, DEFAULT_WINDOW);
    const byProject = raw.byProject && typeof raw.byProject === 'object' ? raw.byProject : {};
    const projectEntry = normalizedKey ? byProject[normalizedKey] : null;
    const window = clampWindow(projectEntry?.window, defaultWindow);
    return {
      window,
      defaultWindow,
      warnAt: Math.round(window * WARN_RATIO),
      warnRatio: WARN_RATIO,
      projectScoped: Boolean(normalizedKey && projectEntry?.window),
    };
  } catch {
    return {
      window: DEFAULT_WINDOW,
      defaultWindow: DEFAULT_WINDOW,
      warnAt: Math.round(DEFAULT_WINDOW * WARN_RATIO),
      warnRatio: WARN_RATIO,
      projectScoped: false,
    };
  }
}

export function writeMonitorSettings(next, dataDir = resolveDataDir()) {
  const file = settingsPath(dataDir);
  let raw = { defaultWindow: DEFAULT_WINDOW, byProject: {} };
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    raw = {
      defaultWindow: clampWindow(parsed.defaultWindow ?? parsed.window, DEFAULT_WINDOW),
      byProject: parsed.byProject && typeof parsed.byProject === 'object' ? { ...parsed.byProject } : {},
    };
  } catch {}

  const window = clampWindow(next?.window, raw.defaultWindow);
  const projectKey = normalizeProjectKey(next?.projectKey || '');

  if (projectKey) {
    raw.byProject[projectKey] = { window, updatedAt: new Date().toISOString() };
  } else {
    raw.defaultWindow = window;
  }

  writeAtomic(file, JSON.stringify(raw, null, 2));
  return readMonitorSettings(dataDir, projectKey);
}

export function readActiveSessionsState(dataDir = resolveDataDir()) {
  try {
    const raw = JSON.parse(readFileSync(activeSessionsPath(dataDir), 'utf8'));
    if (!raw || typeof raw !== 'object') return { activeConversationId: '', byConversation: {} };
    const byConversation = raw.byConversation && typeof raw.byConversation === 'object' ? raw.byConversation : {};
    return {
      activeConversationId: isValidConversationId(raw.activeConversationId) ? raw.activeConversationId : '',
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      updatedMs: Date.parse(raw.updatedAt || '') || 0,
      byConversation,
    };
  } catch {
    return { activeConversationId: '', updatedAt: '', updatedMs: 0, byConversation: {} };
  }
}

export function recordHookSession(info, dataDir = resolveDataDir()) {
  if (!isValidConversationId(info?.conversationId)) return null;
  const current = readActiveSessionsState(dataDir);
  const nowIso = new Date().toISOString();
  const cwd = typeof info.cwd === 'string' ? info.cwd : '';
  const workspace = Array.isArray(info.workspacePaths) && info.workspacePaths[0] ? String(info.workspacePaths[0]) : cwd;
  const projectKey = normalizeProjectKey(info.projectKey || workspace);
  const projectName = info.projectName || projectNameFromPath(workspace) || '';

  const entry = {
    conversationId: info.conversationId,
    projectKey,
    projectName,
    cwd,
    event: typeof info.event === 'string' ? info.event : '',
    updatedAt: nowIso,
  };

  const nextMap = { ...current.byConversation, [info.conversationId]: entry };
  const keys = Object.keys(nextMap);
  if (keys.length > 40) {
    keys
      .sort((a, b) => (Date.parse(nextMap[b]?.updatedAt || '') || 0) - (Date.parse(nextMap[a]?.updatedAt || '') || 0))
      .slice(40)
      .forEach((k) => {
        delete nextMap[k];
      });
  }

  const payload = {
    activeConversationId: info.conversationId,
    updatedAt: nowIso,
    byConversation: nextMap,
  };
  writeAtomic(activeSessionsPath(dataDir), JSON.stringify(payload, null, 2));
  return payload;
}

export function defaultBrainDirs(env = process.env) {
  const home = homedir();
  const dirs = [];
  if (env.ANTIGRAVITY_APP_DATA_DIR) {
    dirs.push(join(env.ANTIGRAVITY_APP_DATA_DIR, 'brain'));
  }
  dirs.push(
    join(home, '.gemini', 'antigravity', 'brain'),
    join(home, '.gemini', 'antigravity-ide', 'brain'),
    join(home, '.gemini', 'antigravity-cli', 'brain'),
  );
  return [...new Set(dirs.map((d) => resolve(d)))];
}

export function isPathInsideDir(targetPath, baseDir) {
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(targetPath);
  const rel = relative(resolvedBase, resolvedTarget);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

export function resolveTranscriptPath(conversationId, brainDirs = defaultBrainDirs()) {
  if (!isValidConversationId(conversationId)) return null;
  for (const dir of brainDirs) {
    if (!dir || !existsSync(dir)) continue;
    const candidate = resolve(dir, conversationId, '.system_generated', 'logs', 'transcript.jsonl');
    if (!isPathInsideDir(candidate, dir)) continue;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function extractUserTitleFromContent(content) {
  if (typeof content !== 'string') return '';
  const match = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/.exec(content);
  return (match ? match[1] : content).replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function extractTailActivityMs(transcriptPath) {
  let fd;
  try {
    const size = statSync(transcriptPath).size;
    if (size === 0) return 0;
    fd = openSync(transcriptPath, 'r');
    const len = Math.min(size, 32768);
    const offset = size - len;
    const buf = Buffer.allocUnsafe(len);
    readSync(fd, buf, 0, len, offset);
    const lines = buf.toString('utf8').split('\n');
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
      } catch {}
    }
    return 0;
  } catch {
    return 0;
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch {}
    }
  }
}

export function parseTranscriptFile(transcriptPath) {
  if (!transcriptPath || !existsSync(transcriptPath)) return null;
  const raw = readFileSync(transcriptPath, 'utf8');
  const lines = raw.split('\n');

  let firstUserText = '';
  let totalInput = 0;
  let totalCacheRead = 0;
  let totalOutput = 0;
  let turnsCount = 0;
  let lastModel = null;
  let lastPlannerStep = -1;
  let lastCheckpointStep = -1;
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
          const entry = JSON.parse(line);
          if (entry.created_at) lastActivityAt = entry.created_at;
          if (entry.type) lastStepType = entry.type;
        } catch {}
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

    if (entry.type === 'USER_INPUT') {
      const ts = Date.parse(entry.created_at || '');
      if (Number.isFinite(ts)) lastUserInputMs = ts;
      if (!firstUserText) {
        firstUserText = extractUserTitleFromContent(entry.content);
      }
      continue;
    }

    if (entry.type === 'CHECKPOINT') {
      const stepIdx = entry.step_index ?? turnsCount;
      const compactedSize = Number.isFinite(entry.output_tokens) && entry.output_tokens > 0 ? entry.output_tokens : 4000;
      lastCheckpointStep = stepIdx;
      totalInput += entry.input_tokens || 0;
      totalCacheRead += entry.cache_read_tokens || 0;
      totalOutput += entry.output_tokens || 0;
      latest = {
        step: stepIdx,
        model: lastModel,
        inputTokens: compactedSize,
        cacheReadTokens: 0,
        outputTokens: entry.output_tokens || 0,
        totalContext: compactedSize,
        compacted: true,
        createdAt: entry.created_at || null,
      };
      continue;
    }

    if (entry.type === 'PLANNER_RESPONSE' && Number.isFinite(entry.input_tokens)) {
      const stepIdx = entry.step_index ?? turnsCount;
      const inputTokens = Math.max(0, entry.input_tokens || 0);
      const cacheReadTokens = Number.isFinite(entry.cache_read_tokens) ? Math.max(0, entry.cache_read_tokens) : 0;
      const outputTokens = Number.isFinite(entry.output_tokens) ? Math.max(0, entry.output_tokens) : 0;
      const totalContext = inputTokens + cacheReadTokens;
      const ts = Date.parse(entry.created_at || '');
      if (Number.isFinite(ts)) lastPlannerMs = ts;
      turnsCount += 1;
      lastPlannerStep = stepIdx;
      lastModel = entry.model || lastModel;
      totalInput += inputTokens;
      totalCacheRead += cacheReadTokens;
      totalOutput += outputTokens;
      latest = {
        step: stepIdx,
        model: lastModel,
        inputTokens,
        cacheReadTokens,
        outputTokens,
        totalContext,
        compacted: false,
        createdAt: entry.created_at || null,
      };
    }
  }

  const isCompacted = lastCheckpointStep > lastPlannerStep;
  return {
    latest,
    isCompacted,
    turnsCount,
    firstUserText,
    lastModel,
    totalInput,
    totalCacheRead,
    totalOutput,
    lastActivityAt,
    lastStepType,
    pendingReply: lastUserInputMs > lastPlannerMs && Date.now() - lastUserInputMs < 60000,
  };
}

export async function fetchConversationMetadata(env = process.env) {
  const addr = env.ANTIGRAVITY_LS_ADDRESS;
  const csrf = env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !csrf) return new Map();
  try {
    const res = await fetch(`http://${addr}/product.v1.ConversationService/ListConversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': csrf,
      },
      body: JSON.stringify({ pageSize: 30 }),
      signal: AbortSignal.timeout(700),
    });
    if (!res.ok) return new Map();
    const data = await res.json();
    const map = new Map();
    for (const c of data.conversations || []) {
      if (!isValidConversationId(c.id)) continue;
      map.set(c.id, {
        title: c.annotations?.title || c.state?.summary || '',
        projectId: c.metadata?.projectId || '',
        runState: c.state?.runState || '',
        updateTime: c.state?.updateTime || '',
      });
    }
    return map;
  } catch {
    return new Map();
  }
}

export function discoverSessions(brainDirs = defaultBrainDirs(), metaMap = new Map(), hookState = null) {
  const seen = new Set();
  const list = [];
  const byConv = hookState?.byConversation || {};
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
      const transcriptPath = resolve(dir, ent.name, '.system_generated', 'logs', 'transcript.jsonl');
      if (!isPathInsideDir(transcriptPath, dir) || !existsSync(transcriptPath)) continue;
      let stat;
      try {
        stat = statSync(transcriptPath);
      } catch {
        continue;
      }
      seen.add(ent.name);
      const meta = metaMap.get(ent.name);
      const hookEntry = byConv[ent.name] || null;
      const tailMs = extractTailActivityMs(transcriptPath);
      const metaMs = meta?.updateTime ? Date.parse(meta.updateTime) : 0;
      const hookMs = hookEntry?.updatedAt ? Date.parse(hookEntry.updatedAt) : 0;
      const activityMs = Math.max(
        tailMs || 0,
        Number.isFinite(metaMs) ? metaMs : 0,
        Number.isFinite(hookMs) ? hookMs : 0,
      ) || stat.mtimeMs;
      const isHookActive = hookState?.activeConversationId === ent.name;

      list.push({
        id: ent.name,
        transcriptPath,
        activityMs,
        title: meta?.title || '',
        projectId: meta?.projectId || '',
        projectKey: normalizeProjectKey(meta?.projectId || hookEntry?.projectKey || ''),
        projectName: hookEntry?.projectName || '',
        runState: meta?.runState || '',
        updateTime: meta?.updateTime || new Date(activityMs).toISOString(),
        hookEvent: hookEntry?.event || '',
        hookMs: Number.isFinite(hookMs) ? hookMs : 0,
        isHookActive,
      });
    }
  }
  list.sort((a, b) => {
    const aRun = a.runState === 'RUN_STATE_RUNNING' ? 1 : 0;
    const bRun = b.runState === 'RUN_STATE_RUNNING' ? 1 : 0;
    if (aRun !== bRun) return bRun - aRun;
    return b.activityMs - a.activityMs;
  });
  return list;
}

function computePhase({ currentContext, window, warnAt, isCompacted }) {
  if (isCompacted) return 'compacted';
  if (currentContext >= window) return 'over_limit';
  if (currentContext >= warnAt) return 'warn';
  return 'ok';
}

export async function getContextSnapshot(options = {}) {
  const {
    conversationId = '',
    projectKey: explicitProjectKey = '',
    brainDirs = defaultBrainDirs(),
    dataDir = resolveDataDir(),
    includeMetadata = true,
    updateInfo = null,
  } = options;

  const hookState = readActiveSessionsState(dataDir);
  const metaMap = includeMetadata ? await fetchConversationMetadata() : new Map();
  const sessions = discoverSessions(brainDirs, metaMap, hookState);

  const requestedId = isValidConversationId(conversationId) ? conversationId : '';
  const selected =
    (requestedId && sessions.find((s) => s.id === requestedId)) ||
    sessions[0] ||
    null;

  if (!selected) {
    const settings = readMonitorSettings(dataDir, explicitProjectKey);
    return {
      ok: true,
      generatedAt: new Date().toISOString(),
      session: null,
      settings,
      usage: null,
      update: updateInfo,
    };
  }

  const resolvedProjectKey = normalizeProjectKey(explicitProjectKey || selected.projectKey || '');
  const settings = readMonitorSettings(dataDir, resolvedProjectKey);
  const parsed = parseTranscriptFile(selected.transcriptPath);
  const latest = parsed?.latest || null;
  const currentContext = latest ? latest.totalContext : 0;
  const pct = settings.window > 0 ? Math.round((currentContext / settings.window) * 100) : 0;
  const phase = latest
    ? computePhase({
        currentContext,
        window: settings.window,
        warnAt: settings.warnAt,
        isCompacted: parsed.isCompacted,
      })
    : 'ok';

  const now = Date.now();
  const hookRunning =
    (selected.hookEvent === 'pre-invocation' || selected.hookEvent === 'post-invocation') &&
    now - selected.hookMs < 45000;
  const isRunning =
    selected.runState === 'RUN_STATE_RUNNING' ||
    hookRunning ||
    Boolean(parsed?.pendingReply);

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    session: {
      id: selected.id,
      title: selected.title || parsed?.firstUserText || 'Текущая сессия',
      projectKey: resolvedProjectKey,
      projectName: selected.projectName || '',
      runState: isRunning ? 'RUN_STATE_RUNNING' : selected.runState || 'RUN_STATE_IDLE',
      isRunning,
      updateTime: parsed?.lastActivityAt || selected.updateTime,
    },
    settings,
    usage: latest
      ? {
          model: parsed.lastModel || latest.model || '',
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
          phase,
        }
      : null,
    update: updateInfo,
  };
}
