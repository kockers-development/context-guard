import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test('bundled dist/server.mjs exposes aux_pane tool, app tools and HTML resource', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'cm-srv-test-'));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(root, 'dist', 'server.mjs'), `--data_dir=${dataDir}`],
    cwd: root,
    env: {
      ...process.env,
      CONTEXT_MONITOR_NO_UPDATE_CHECK: '1',
    },
  });
  const client = new Client({ name: 'test-client', version: '1.0.0' }, {});
  await client.connect(transport);
  try {
    const toolsRes = await client.listTools();
    const names = toolsRes.tools.map((t) => t.name);
    assert.ok(names.includes('open_context_monitor'));
    assert.ok(names.includes('get_context_snapshot'));
    assert.ok(names.includes('set_limit'));

    const openTool = toolsRes.tools.find((t) => t.name === 'open_context_monitor');
    assert.equal(openTool?._meta?.ui?.resourceUri, 'ui://context-monitor/app.html');
    const entrypoints = openTool?._meta?.['com.google.antigravity/ui']?.entrypoints || [];
    assert.equal(entrypoints.length, 1);
    assert.equal(entrypoints[0].type, 'aux_pane');
    assert.equal(entrypoints[0].title, 'Context');

    const htmlRes = await client.readResource({ uri: 'ui://context-monitor/app.html' });
    assert.equal(htmlRes.contents[0]?.mimeType, 'text/html;profile=mcp-app');
    assert.ok(htmlRes.contents[0]?.text?.includes('Context Monitor'));

    const callRes = await client.callTool({ name: 'open_context_monitor', arguments: {} });
    assert.ok(callRes.structuredContent);

    const setRes = await client.callTool({
      name: 'set_limit',
      arguments: { window: 300000, projectKey: 'proj-test' },
    });
    assert.equal(setRes.structuredContent?.settings?.window, 300000);
  } finally {
    await client.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
