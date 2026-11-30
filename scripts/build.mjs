import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, 'dist');
mkdirSync(outDir, { recursive: true });

const pluginMeta = JSON.parse(readFileSync(join(root, 'plugin.json'), 'utf8'));
const version = pluginMeta.version || '1.0.0';
const outfile = join(outDir, 'hook.mjs');

await esbuild.build({
  entryPoints: [join(root, 'src', 'hook.mjs')],
  bundle: true,
  minify: false,
  platform: 'node',
  format: 'esm',
  target: ['node20'],
  outfile,
});

console.log(`Built dist/hook.mjs (${statSync(outfile).size} bytes, v${version})`);
