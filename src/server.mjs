import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { fmtNum, fmtTokensRu } from './format.mjs';
import {
  getContextSnapshot,
  isValidConversationId,
  MAX_WINDOW,
  MIN_WINDOW,
  resolveDataDir,
  writeMonitorSettings,
} from './transcript-reader.mjs';
import { checkForUpdates } from './updater.mjs';

const currentDir = dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://context-monitor/app.html';
const DATA_DIR = resolveDataDir();
const VERSION = typeof __PLUGIN_VERSION__ === 'string' ? __PLUGIN_VERSION__ : '1.0.0';
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const UPDATE_RETRY_INTERVAL_MS = 15 * 60 * 1000;

let cachedUpdate = null;
let updateInFlight = false;
let lastUpdateAttemptMs = 0;

function getUpdateStatusNonBlocking() {
  const now = Date.now();
  const ttl = cachedUpdate?.checked ? UPDATE_CHECK_INTERVAL_MS : UPDATE_RETRY_INTERVAL_MS;
  if (!updateInFlight && now - lastUpdateAttemptMs >= ttl) {
    updateInFlight = true;
    lastUpdateAttemptMs = now;
    checkForUpdates({ currentVersion: VERSION, dataDir: DATA_DIR })
      .then((res) => {
        cachedUpdate = res;
      })
      .catch(() => {})
      .finally(() => {
        updateInFlight = false;
      });
  }
  return cachedUpdate;
}

function extractContextIds(args, extra) {
  const meta = extra?._meta || {};
  const candidateId =
    args?.conversationId ||
    meta['com.google.antigravity/conversationId'] ||
    meta.conversationId ||
    meta.conversation_id ||
    '';
  const projectKey =
    args?.projectKey ||
    meta['com.google.antigravity/projectId'] ||
    meta.projectId ||
    '';
  const projectKeys = Array.isArray(args?.projectKeys)
    ? args.projectKeys.filter((k) => typeof k === 'string')
    : [];
  return {
    conversationId: isValidConversationId(candidateId) ? candidateId : '',
    projectKey: typeof projectKey === 'string' ? projectKey : '',
    projectKeys,
  };
}

function summarizeSnapshot(snap) {
  if (!snap.session || !snap.usage) {
    return 'Замеров контекста нет.';
  }
  const u = snap.usage;
  return [
    `Сессия: ${snap.session.title}`,
    `Контекст: ${fmtTokensRu(u.currentContext)} из ${fmtTokensRu(snap.settings.window)} (${u.pct}%)`,
    `Из кэша: ${fmtNum(u.cacheReadTokens)}, новое за шаг: ${fmtNum(u.inputTokens)}, ответ модели: ${fmtNum(u.outputTokens)}`,
    `Кэш за сессию: ${fmtTokensRu(u.totalCacheRead)}`,
  ].join('\n');
}

const server = new McpServer({
  name: 'context-monitor',
  version: VERSION,
});

registerAppResource(
  server,
  'Context Monitor UI',
  APP_URI,
  {
    description: 'Панель заполнения контекста и расхода токенов',
    mimeType: RESOURCE_MIME_TYPE,
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const html = readFileSync(join(currentDir, 'app.html'), 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    };
  },
);

registerAppTool(
  server,
  'open_context_monitor',
  {
    title: 'Context Monitor',
    description: 'Открыть панель с заполнением контекста и расходом токенов текущей сессии.',
    inputSchema: {
      conversationId: z.string().optional().describe('ID сессии (по умолчанию текущая)'),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [{ type: 'aux_pane', title: 'Context' }],
      },
    },
  },
  async (args, extra) => {
    const { conversationId, projectKey } = extractContextIds(args, extra);
    const snap = await getContextSnapshot({
      conversationId,
      projectKey,
      dataDir: DATA_DIR,
      updateInfo: getUpdateStatusNonBlocking(),
    });
    return {
      content: [{ type: 'text', text: summarizeSnapshot(snap) }],
      structuredContent: snap,
    };
  },
);

server.registerTool(
  'get_context_snapshot',
  {
    title: 'Get Context Snapshot',
    description: 'Получить актуальный снимок использования токенов текущей сессии.',
    inputSchema: {
      conversationId: z.string().optional(),
      projectKey: z.string().optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args, extra) => {
    const { conversationId, projectKey } = extractContextIds(args, extra);
    const snap = await getContextSnapshot({
      conversationId,
      projectKey,
      dataDir: DATA_DIR,
      updateInfo: getUpdateStatusNonBlocking(),
    });
    return {
      content: [{ type: 'text', text: summarizeSnapshot(snap) }],
      structuredContent: snap,
    };
  },
);

server.registerTool(
  'set_limit',
  {
    title: 'Set Context Limit',
    description: 'Сохранить лимит окна контекста для текущего проекта.',
    inputSchema: {
      window: z.number().min(MIN_WINDOW).max(MAX_WINDOW),
      projectKey: z.string().optional(),
      projectKeys: z.array(z.string()).max(4).optional(),
      conversationId: z.string().optional(),
    },
    _meta: {
      ui: {
        visibility: ['app'],
      },
    },
  },
  async (args, extra) => {
    const { conversationId, projectKey, projectKeys } = extractContextIds(args, extra);
    writeMonitorSettings({ window: args.window, projectKey, projectKeys }, DATA_DIR);
    const snap = await getContextSnapshot({
      conversationId,
      projectKey,
      dataDir: DATA_DIR,
      updateInfo: getUpdateStatusNonBlocking(),
    });
    return {
      content: [{ type: 'text', text: summarizeSnapshot(snap) }],
      structuredContent: snap,
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
getUpdateStatusNonBlocking();
