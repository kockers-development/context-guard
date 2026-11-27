import { recordHookSession, resolveDataDir } from './transcript-reader.mjs';

const MAX_STDIN_BYTES = 2 * 1024 * 1024;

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

async function main() {
  const event = process.argv[2] || 'hook';
  const payload = await readStdinJson();
  if (payload?.conversationId) {
    try {
      recordHookSession(
        {
          conversationId: payload.conversationId,
          parentConversationId: payload.parentConversationId || '',
          isSubagent: Boolean(payload.isSubagent),
          transcriptPath: typeof payload.transcriptPath === 'string' ? payload.transcriptPath : '',
          cwd: payload.cwd || '',
          workspacePaths: Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [],
          event,
        },
        resolveDataDir(process.argv, process.env),
      );
    } catch {}
  }
  process.stdout.write('{}\n');
}

main().catch(() => {
  process.stdout.write('{}\n');
});
