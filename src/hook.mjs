import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildContextNotice } from './notice.mjs';
import { getContextSnapshot, recordHookSession, resolveDataDir, writeAtomic } from './transcript-reader.mjs';

const MAX_STDIN_BYTES = 2 * 1024 * 1024;
const NOTICE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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
    const text = Buffer.concat(chunks).toString('utf8').trim();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readNoticeState(file) {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  } catch {
    return {};
  }
}

function pruneOldNotices(dir) {
  if (!existsSync(dir)) return;
  const cutoff = Date.now() - NOTICE_TTL_MS;
  try {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      const full = join(dir, name);
      try {
        if (statSync(full).mtimeMs < cutoff) rmSync(full, { force: true });
      } catch {}
    }
  } catch {}
}

async function contextNoticeOutput(entry, payload, dataDir) {
  const projectKey = typeof payload?.projectId === 'string' && payload.projectId ? `proj:${payload.projectId}` : '';
  const transcriptPath = typeof payload?.transcriptPath === 'string' ? payload.transcriptPath : '';
  const snap = await getContextSnapshot({
    conversationId: entry.conversationId,
    projectKey,
    transcriptPath,
    strict: true,
    dataDir,
    includeMetadata: false,
  });
  if (snap?.session?.id !== entry.conversationId) return null;
  const noticesDir = join(dataDir, 'notices');
  const stateFile = join(noticesDir, `${entry.conversationId}.json`);
  const prevState = readNoticeState(stateFile);
  const { notice, state } = buildContextNotice(snap, prevState);
  const stateChanged =
    state.userInputMs !== (Number(prevState?.userInputMs) || 0) ||
    state.warned !== Boolean(prevState?.warned);
  if (stateChanged) {
    writeAtomic(stateFile, JSON.stringify(state));
    pruneOldNotices(noticesDir);
  }
  if (!notice) return null;
  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: notice.agentMessage,
        },
      },
    ],
  };
}

async function main() {
  const event = process.argv[2] || 'hook';
  const payload = await readStdinJson();
  let output = {};
  if (payload?.conversationId) {
    const dataDir = resolveDataDir(process.argv, process.env);
    try {
      const entry = recordHookSession(
        {
          conversationId: payload.conversationId,
          parentConversationId: payload.parentConversationId || '',
          isSubagent: Boolean(payload.isSubagent),
          transcriptPath: typeof payload.transcriptPath === 'string' ? payload.transcriptPath : '',
          cwd: payload.cwd || '',
          workspacePaths: Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [],
          event,
        },
        dataDir,
      );
      if (entry && event === 'pre-invocation') {
        output = (await contextNoticeOutput(entry, payload, dataDir)) || {};
      }
    } catch {}
  }
  process.stdout.write(`${JSON.stringify(output)}\n`);
}

main().catch(() => {
  process.stdout.write('{}\n');
});
