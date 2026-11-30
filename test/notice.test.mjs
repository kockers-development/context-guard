import assert from 'node:assert/strict';
import test from 'node:test';
import { buildContextNotice } from '../src/notice.mjs';

const snap = (phase, pct, currentContext, lastUserInputMs) => ({
  session: { lastUserInputMs },
  settings: { window: 250000 },
  usage: { phase, pct, currentContext },
});

test('buildContextNotice alerts once per turn on warn/over_limit and stays silent on ok/compacted', () => {
  const ok = buildContextNotice(snap('ok', 40, 100000, 1000), {});
  assert.equal(ok.notice, null);
  assert.deepEqual(ok.state, { userInputMs: 1000, warned: false });

  const crossed = buildContextNotice(snap('warn', 86, 215000, 1000), ok.state);
  assert.match(crossed.notice.agentMessage, /86%/);
  assert.match(crossed.notice.agentMessage, /\/compact/);
  assert.equal(crossed.state.warned, true);

  const sameTurn = buildContextNotice(snap('warn', 87, 217000, 1000), crossed.state);
  assert.equal(sameTurn.notice, null);

  const nextTurn = buildContextNotice(snap('over_limit', 101, 252000, 2000), sameTurn.state);
  assert.match(nextTurn.notice.agentMessage, /превысил лимит/);
  assert.equal(nextTurn.state.warned, true);

  const compacted = buildContextNotice(snap('compacted', 0, 0, 3000), nextTurn.state);
  assert.equal(compacted.notice, null);
  assert.deepEqual(compacted.state, { userInputMs: 3000, warned: false });

  assert.equal(buildContextNotice({ session: {}, settings: {}, usage: null }, {}).notice, null);
});
