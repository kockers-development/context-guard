import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  discoverSessions,
  getContextSnapshot,
  isLoopbackAddress,
  isSubagentTranscript,
  isValidConversationId,
  parseTranscriptFile,
  readHookSessionsMap,
  recordHookSession,
  resolveTranscriptPath,
  writeMonitorSettings,
} from '../src/transcript-reader.mjs';

test('isValidConversationId and isLoopbackAddress reject unsafe inputs', () => {
  assert.equal(isValidConversationId('0585edaf-e62e-45bf-93a3-c5442a76f04f'), true);
  assert.equal(isValidConversationId('../secret'), false);
  assert.equal(isValidConversationId('a/b/c'), false);
  assert.equal(resolveTranscriptPath('../etc/passwd', [tmpdir()]), null);

  assert.equal(isLoopbackAddress('localhost:51313'), true);
  assert.equal(isLoopbackAddress('127.0.0.1:8080'), true);
  assert.equal(isLoopbackAddress('[::1]:8080'), true);
  assert.equal(isLoopbackAddress('evil.example:80'), false);
  assert.equal(isLoopbackAddress('192.168.1.10:51313'), false);
});

test('discoverSessions and recordHookSession filter out subagents completely', async () => {
  const root = mkdtempSync(join(tmpdir(), 'cm-subagent-test-'));
  try {
    const brain = join(root, 'brain');
    const dataDir = join(root, 'data');
    const parentId = '11111111-2222-3333-4444-555555555555';
    const subId1 = 'bbbbbbbb-1111-1111-1111-111111111111';
    const subId2 = 'cccccccc-2222-2222-2222-222222222222';

    mkdirSync(join(brain, parentId, '.system_generated', 'logs'), { recursive: true });
    mkdirSync(join(brain, parentId, '.system_generated', 'subagents'), { recursive: true });
    mkdirSync(join(brain, subId1, '.system_generated', 'logs'), { recursive: true });
    mkdirSync(join(brain, subId2, '.system_generated', 'logs'), { recursive: true });

    const parentTranscript = join(brain, parentId, '.system_generated', 'logs', 'transcript.jsonl');
    const subTranscript1 = join(brain, subId1, '.system_generated', 'logs', 'transcript.jsonl');
    const subTranscript2 = join(brain, subId2, '.system_generated', 'logs', 'transcript.jsonl');

    writeFileSync(
      parentTranscript,
      [
        JSON.stringify({ step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', created_at: '2026-11-27T12:00:00Z', content: '<USER_REQUEST>\nКорневой чат\n</USER_REQUEST>' }),
        JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-11-27T12:01:00Z', model: 'gemini-4', input_tokens: 2000, cache_read_tokens: 220000, output_tokens: 600 }),
      ].join('\n'),
      'utf8',
    );

    writeFileSync(join(brain, parentId, '.system_generated', 'subagents', `${subId1}.json`), '{}', 'utf8');
    writeFileSync(
      subTranscript1,
      [
        JSON.stringify({ step_index: 0, source: 'SYSTEM', type: 'SYSTEM_MESSAGE', created_at: '2026-11-27T12:05:00Z', content: 'Subagent prompt' }),
        JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-11-27T12:06:00Z', model: 'gemini-4', input_tokens: 7000, cache_read_tokens: 22000, output_tokens: 500 }),
      ].join('\n'),
      'utf8',
    );

    writeFileSync(
      subTranscript2,
      [
        JSON.stringify({ step_index: 0, source: 'SYSTEM', type: 'SYSTEM_MESSAGE', created_at: '2026-11-27T12:09:00Z', content: 'Orphan subagent' }),
        JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-11-27T12:10:00Z', model: 'gemini-4', input_tokens: 5000, cache_read_tokens: 10000, output_tokens: 200 }),
      ].join('\n'),
      'utf8',
    );

    assert.equal(isSubagentTranscript(parentTranscript), false);
    assert.equal(isSubagentTranscript(subTranscript1), true);
    assert.equal(isSubagentTranscript(subTranscript2), true);

    assert.equal(recordHookSession({ conversationId: subId1, transcriptPath: subTranscript1, cwd: 'C:/Projects', event: 'pre-invocation' }, dataDir), null);
    assert.ok(recordHookSession({ conversationId: parentId, transcriptPath: parentTranscript, cwd: 'C:/Projects', event: 'stop' }, dataDir));

    const hookMap = readHookSessionsMap(dataDir);
    assert.equal(hookMap.has(subId1), false);
    assert.equal(hookMap.has(parentId), true);

    const sessions = discoverSessions([brain], new Map(), hookMap);
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].id, parentId);

    const snap = await getContextSnapshot({
      brainDirs: [brain],
      dataDir,
      includeMetadata: false,
    });
    assert.equal(snap.session.id, parentId);
    assert.equal(snap.usage.currentContext, 222000);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('per-project limits stay consistent across proj UUID and path keys, and CHECKPOINT without output_tokens resets cleanly', async () => {
  const root = mkdtempSync(join(tmpdir(), 'cm-reader-test-'));
  try {
    const brain = join(root, 'brain');
    const dataDir = join(root, 'data');
    const s1 = '11111111-2222-3333-4444-555555555555';
    const s2 = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    mkdirSync(join(brain, s1, '.system_generated', 'logs'), { recursive: true });
    mkdirSync(join(brain, s2, '.system_generated', 'logs'), { recursive: true });

    const p1 = join(brain, s1, '.system_generated', 'logs', 'transcript.jsonl');
    const p2 = join(brain, s2, '.system_generated', 'logs', 'transcript.jsonl');

    writeFileSync(
      p1,
      [
        JSON.stringify({ step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', created_at: '2026-11-27T12:00:00Z', content: '<USER_REQUEST>\nПроект Alpha\n</USER_REQUEST>' }),
        JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-11-27T12:01:00Z', model: 'gemini-4', input_tokens: 3000, cache_read_tokens: 170000, output_tokens: 600 }),
      ].join('\n'),
      'utf8',
    );

    writeFileSync(
      p2,
      [
        JSON.stringify({ step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', created_at: '2026-11-27T11:00:00Z', content: 'Сжатая сессия' }),
        JSON.stringify({ step_index: 42, type: 'PLANNER_RESPONSE', created_at: '2026-11-27T11:01:00Z', model: 'gemini-4', input_tokens: 4000, cache_read_tokens: 210000, output_tokens: 500 }),
        JSON.stringify({ type: 'CHECKPOINT', created_at: '2026-11-27T11:02:00Z', input_tokens: 2000, cache_read_tokens: 215000 }),
      ].join('\n'),
      'utf8',
    );

    recordHookSession({ conversationId: s1, transcriptPath: p1, cwd: 'C:/Projects/Alpha', event: 'stop' }, dataDir);
    writeMonitorSettings(
      { window: 200000, projectKeys: ['proj:7f77dcfb-eac8-4ca9-a45d-a13347a91d3c', 'path:c:/projects/alpha'] },
      dataDir,
    );

    const snap1 = await getContextSnapshot({
      conversationId: s1,
      brainDirs: [brain],
      dataDir,
      includeMetadata: false,
    });
    assert.equal(snap1.session.projectName, 'Alpha');
    assert.equal(snap1.settings.window, 200000);
    assert.equal(snap1.usage.pct, 87);
    assert.equal(snap1.usage.phase, 'warn');

    const parsed2 = parseTranscriptFile(p2);
    assert.equal(parsed2.isCompacted, true);
    assert.equal(parsed2.latest.totalContext, 0);

    const snap2 = await getContextSnapshot({
      conversationId: s2,
      brainDirs: [brain],
      dataDir,
      includeMetadata: false,
    });
    assert.equal(snap2.settings.window, 250000);
    assert.equal(snap2.usage.phase, 'compacted');
    assert.equal(snap2.usage.currentContext, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
