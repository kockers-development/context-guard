import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkForUpdates, isNewerVersion } from '../src/updater.mjs';

test('isNewerVersion compares semver correctly', () => {
  assert.equal(isNewerVersion('1.1.0', '1.0.0'), true);
  assert.equal(isNewerVersion('v2.0.0', '1.9.9'), true);
  assert.equal(isNewerVersion('1.0.0', '1.0.0'), false);
  assert.equal(isNewerVersion('0.9.5', '1.0.0'), false);
  assert.equal(isNewerVersion('invalid', '1.0.0'), false);
});

test('checkForUpdates validates release URL and caches result', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'cm-upd-test-'));
  let fetchCalls = 0;
  try {
    const fakeFetch = async () => {
      fetchCalls += 1;
      return {
        ok: true,
        json: async () => ({
          tag_name: 'v1.2.0',
          html_url: 'https://github.com/kockers-development/context-monitor/releases/tag/v1.2.0',
        }),
      };
    };

    const r1 = await checkForUpdates({ currentVersion: '1.0.0', dataDir, fetchImpl: fakeFetch, disabled: false, nowMs: 10000 });
    assert.equal(r1.hasUpdate, true);
    assert.equal(r1.latestVersion, '1.2.0');
    assert.equal(fetchCalls, 1);

    const r2 = await checkForUpdates({ currentVersion: '1.0.0', dataDir, fetchImpl: fakeFetch, disabled: false, nowMs: 20000 });
    assert.equal(r2.hasUpdate, true);
    assert.equal(fetchCalls, 1);

    const evilDir = mkdtempSync(join(tmpdir(), 'cm-upd-evil-'));
    try {
      const evilFetch = async () => ({
        ok: true,
        json: async () => ({ tag_name: 'v9.9.9', html_url: 'https://evil.example/payload' }),
      });
      const r3 = await checkForUpdates({ currentVersion: '1.0.0', dataDir: evilDir, fetchImpl: evilFetch, disabled: false });
      assert.equal(r3.hasUpdate, false);
      assert.equal(r3.releaseUrl, '');
    } finally {
      rmSync(evilDir, { recursive: true, force: true });
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
});
