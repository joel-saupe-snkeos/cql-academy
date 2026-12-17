// Builds dist/: a single self-contained index.html (CSS, JS and all content inlined) that works
// as a claude.ai artifact or any static page, plus the manifest, service worker and icons that
// make it an installable offline PWA when the folder is hosted over HTTPS.
// No dependencies: node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, rmSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

// ---- 1. Bundle the ES modules into one classic script (each module keeps its own scope).
const modules = new Map(); // file -> { code, deps }
function load(file) {
  if (modules.has(file)) return;
  let code = read(file);
  const deps = [];
  code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?\s*$/gm, (m, names, spec) => {
    const dep = path.posix.join(path.posix.dirname(file), spec);
    deps.push(dep);
    const binds = names.split(',').map((n) => n.trim()).filter(Boolean).map((n) => n.replace(/^(\w+)\s+as\s+(\w+)$/, '$1: $2'));
    return `const { ${binds.join(', ')} } = ${modVar(dep)};`;
  });
  if (/^\s*import\s/m.test(code)) throw new Error(`${file}: unsupported import form (use: import { a, b } from './x.js';)`);
  const exports = [];
  code = code.replace(/^export\s+((?:async\s+)?function\*?\s+(\w+))/gm, (m, decl, name) => { exports.push(name); return decl; });
  code = code.replace(/^export\s+((?:const|let|var)\s+(\w+))/gm, (m, decl, name) => { exports.push(name); return decl; });
  code = code.replace(/^export\s*\{([^}]*)\};?\s*$/gm, (m, names) => { exports.push(...names.split(',').map((n) => n.trim()).filter(Boolean)); return ''; });
  if (/^\s*export\s/m.test(code)) throw new Error(`${file}: unsupported export form`);
  modules.set(file, { code, deps, exports });
  deps.forEach(load);
}
const modVar = (file) => `__m_${file.replace(/^js\//, '').replace(/\.js$/, '').replace(/\W/g, '_')}`;

load('js/app.js');
const order = [];
const seen = new Set();
(function visit(f) {
  if (seen.has(f)) return;
  seen.add(f);
  modules.get(f).deps.forEach(visit);
  order.push(f);
})('js/app.js');

const bundle =
  `(() => {\n'use strict';\n` +
  order
    .map((f) => {
      const { code, exports } = modules.get(f);
      return `// ---- ${f}\nconst ${modVar(f)} = (() => {\n${code}\nreturn { ${[...new Set(exports)].join(', ')} };\n})();\n`;
    })
    .join('\n') +
  `})();\n`;
if (/<\/script|<!--/i.test(bundle)) throw new Error('Bundle contains "</script" or "<!--"; rewrite that string.');

// ---- 2. Collect content files.
const content = {};
const contentDir = path.join(root, 'content');
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(md|json)$/.test(name) && name !== 'FORMAT.md') {
      content[path.relative(root, full).split(path.sep).join('/')] = readFileSync(full, 'utf8');
    }
  }
})(contentDir);
const course = JSON.parse(content['content/course.json']);
for (const t of course.tracks) for (const l of t.lessons) if (!content[`content/lessons/${l.id}.md`]) console.warn(`! missing lesson ${l.id}`);
const contentJson = JSON.stringify(content).replace(/</g, '\\u003c');

// ---- 3. Assemble the single HTML file.
const css = read('css/app.css');
const svgIcon = read('icons/icon.svg');
let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="css\/app\.css">/, () => `<style>\n${css}</style>`);
html = html.replace(/<link rel="icon" href="icons\/icon\.svg" type="image\/svg\+xml">/, () => `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(svgIcon)}" type="image/svg+xml">`);
html = html.replace(
  /<script type="module" src="js\/app\.js"><\/script>/,
  () => `<script id="cql-content" type="application/json">${contentJson}</script>\n  <script>\n${bundle}</script>`,
);
if (/src="js\/|href="css\//.test(html)) throw new Error('index.html still references source files');

const hash = createHash('sha256').update(html).digest('hex').slice(0, 10);

// ---- 4. Write dist/.
if (existsSync(dist)) rmSync(dist, { recursive: true });
mkdirSync(path.join(dist, 'icons'), { recursive: true });
writeFileSync(path.join(dist, 'index.html'), html);
writeFileSync(path.join(dist, 'sw.js'), read('pwa/sw.js').replace('__BUILD__', hash));
copyFileSync(path.join(root, 'pwa/manifest.webmanifest'), path.join(dist, 'manifest.webmanifest'));
for (const f of readdirSync(path.join(root, 'icons'))) copyFileSync(path.join(root, 'icons', f), path.join(dist, 'icons', f));

const kb = (n) => `${Math.round(n / 1024)} KB`;
const lessons = Object.keys(content).filter((k) => k.startsWith('content/lessons/')).length;
console.log(`dist/index.html  ${kb(Buffer.byteLength(html))}  (${lessons} lessons, ${order.length} modules, build ${hash})`);
