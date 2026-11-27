import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  getContextSnapshot,
  isValidConversationId,
  recordHookSession,
  resolveTranscriptPath,
  writeMonitorSettings,
} from '../src/transcript-reader.mjs';

test('isValidConversationId rejects path traversal and invalid ids', () => {
  assert.equal(isValidConversationId('0585edaf-e62e-45bf-93a3-c5442a76f04f'), true);
  assert.equal(isValidConversationId('../secret'), false);
  assert.equal(isValidConversationId('a/b/c'), false);
  assert.equal(isValidConversationId(''), false);
  assert.equal(resolveTranscriptPath('../etc/passwd', [tmpdir()]), null);
});

test('getContextSnapshot computes per-project limit, 85% warning and CHECKPOINT reset', async () => {
  const root = mkdtempSync(join(tmpdir(), 'cm-reader-test-'));
  try {
    const brain = join(root, 'brain');
    const dataDir = join(root, 'data');
    const s1 = '11111111-2222-3333-4444-555555555555';
    const s2 = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    mkdirSync(join(brain, s1, '.system_generated', 'logs'), { recursive: true });
    mkdirSync(join(brain, s2, '.system_generated', 'logs'), { recursive: true });

    writeFileSync(
      join(brain, s1, '.system_generated', 'logs', 'transcript.jsonl'),
      [
        JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-11-27T12:00:00Z', content: '<USER_REQUEST>\nТест проекта A\n</USER_REQUEST>' }),
        JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-11-27T12:01:00Z', model: 'gemini-4', input_tokens: 3000, cache_read_tokens: 170000, output_tokens: 600 }),
      ].join('\n'),
      'utf8',
    );

    writeFileSync(
      join(brain, s2, '.system_generated', 'logs', 'transcript.jsonl'),
      [
        JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-11-27T11:00:00Z', content: 'Сжатая сессия' }),
        JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-11-27T11:01:00Z', model: 'gemini-4', input_tokens: 4000, cache_read_tokens: 210000, output_tokens: 500 }),
        JSON.stringify({ step_index: 2, type: 'CHECKPOINT', created_at: '2026-11-27T11:02:00Z', input_tokens: 2000, cache_read_tokens: 215000, output_tokens: 3800 }),
      ].join('\n'),
      'utf8',
    );

    recordHookSession({ conversationId: s1, cwd: 'C:/Projects/Alpha', event: 'stop' }, dataDir);
    writeMonitorSettings({ window: 200000, projectKey: 'C:/Projects/Alpha' }, dataDir);

    const snap1 = await getContextSnapshot({
      conversationId: s1,
      brainDirs: [brain],
      dataDir,
      includeMetadata: false,
    });

    assert.equal(snap1.session.projectName, 'Alpha');
    assert.equal(snap1.settings.window, 200000);
    assert.equal(snap1.usage.currentContext, 173000);
    assert.equal(snap1.usage.pct, 87);
    assert.equal(snap1.usage.phase, 'warn');
    assert.equal('sessions' in snap1, false);
    assert.equal('points' in snap1, false);

    const snap2 = await getContextSnapshot({
      conversationId: s2,
      brainDirs: [brain],
      dataDir,
      includeMetadata: false,
    });

    assert.equal(snap2.settings.window, 250000);
    assert.equal(snap2.usage.isCompacted, true);
    assert.equal(snap2.usage.phase, 'compacted');
    assert.equal(snap2.usage.currentContext, 3800);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
