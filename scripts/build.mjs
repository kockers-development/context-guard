import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const kockersRoot = join(root, 'assets', 'kockers');
const outDir = join(root, 'dist');
mkdirSync(outDir, { recursive: true });

const pluginMeta = JSON.parse(readFileSync(join(root, 'plugin.json'), 'utf8'));
const version = pluginMeta.version || '1.0.0';

function loadFontFaceCss() {
  const weights = [
    ['KockersSans-Light.woff2', 300],
    ['KockersSans-Regular.woff2', 400],
    ['KockersSans-Medium.woff2', 500],
    ['KockersSans-Bold.woff2', 700],
  ];
  return weights
    .map(([file, weight]) => {
      const b64 = readFileSync(join(kockersRoot, 'fonts', file)).toString('base64');
      return `@font-face { font-family: "Kockers"; src: url("data:font/woff2;base64,${b64}") format("woff2"); font-weight: ${weight}; font-style: normal; font-display: swap; }`;
    })
    .join('\n');
}

const rawTokensCss = readFileSync(join(kockersRoot, 'tokens.css'), 'utf8')
  .replace(/@font-face\s*\{[^}]*\}\s*/g, '');
const kockersCss = readFileSync(join(kockersRoot, 'kockers.css'), 'utf8');
const kockersJs = readFileSync(join(kockersRoot, 'kockers.js'), 'utf8');
const fontCss = loadFontFaceCss();

const uiResult = await esbuild.build({
  entryPoints: [join(root, 'src', 'app.js')],
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: ['es2022'],
  define: {
    __PLUGIN_VERSION__: JSON.stringify(version),
  },
});

const jsCode = uiResult.outputFiles[0].text;
const template = readFileSync(join(root, 'src', 'index.html'), 'utf8');
const html = template
  .replace('<!-- KOCKERS_TOKENS -->', () => `<style>\n${fontCss}\n${rawTokensCss}\n${kockersCss}\n</style>`)
  .replace('<!-- KOCKERS_JS -->', () => `<script>${kockersJs}</script>`)
  .replace('<!-- APP_SCRIPT -->', () => `<script>${jsCode}</script>`);

writeFileSync(join(outDir, 'app.html'), html, 'utf8');

const esmBanner =
  "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);";

await esbuild.build({
  entryPoints: [join(root, 'src', 'server.mjs')],
  bundle: true,
  minify: false,
  platform: 'node',
  format: 'esm',
  target: ['node20'],
  outfile: join(outDir, 'server.mjs'),
  banner: { js: esmBanner },
  define: {
    __PLUGIN_VERSION__: JSON.stringify(version),
  },
});

await esbuild.build({
  entryPoints: [join(root, 'src', 'hook.mjs')],
  bundle: true,
  minify: false,
  platform: 'node',
  format: 'esm',
  target: ['node20'],
  outfile: join(outDir, 'hook.mjs'),
});

console.log(
  `Built dist/app.html (${Buffer.byteLength(html, 'utf8')} bytes), dist/server.mjs, dist/hook.mjs (v${version})`,
);
