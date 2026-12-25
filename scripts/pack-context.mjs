import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_FILE = process.argv[2] || 'project-context.md';

const ROOT_FILES = [
  'CONTEXT.md',
  'package.json',
  'tsconfig.json',
  'tsconfig.app.json',
  'vite.config.ts',
  'vite.config.js',
  'index.html',
  'style.css',
  'styles.css',
];

const SRC_DIRS = ['src'];
const ALLOWED_EXTS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.html', '.json', '.glsl', '.vert', '.frag',
]);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', '.git', '.vite']);

function langFromExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.ts': 'ts',
    '.tsx': 'tsx',
    '.js': 'js',
    '.jsx': 'jsx',
    '.mjs': 'js',
    '.css': 'css',
    '.html': 'html',
    '.json': 'json',
    '.md': 'md',
    '.glsl': 'glsl',
    '.vert': 'glsl',
    '.frag': 'glsl',
  };
  return map[ext] || '';
}

function collectDir(dirAbs, results = []) {
  if (!fs.existsSync(dirAbs)) return results;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) collectDir(full, results);
    } else if (entry.isFile() && ALLOWED_EXTS.has(path.extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results;
}

function makeFence(content) {
  const matches = content.match(/`{3,}/g);
  const max = matches ? Math.max(...matches.map((m) => m.length)) : 2;
  return '`'.repeat(max + 1);
}

const files = [];
const seen = new Set();

function addFile(absPath) {
  const resolved = path.resolve(absPath);
  if (seen.has(resolved) || !fs.existsSync(resolved)) return;
  if (resolved === path.resolve(ROOT, OUT_FILE)) return;
  seen.add(resolved);
  files.push(resolved);
}

for (const rel of ROOT_FILES) addFile(path.join(ROOT, rel));

for (const dir of SRC_DIRS) {
  const found = collectDir(path.join(ROOT, dir)).sort((a, b) => a.localeCompare(b, 'en'));
  for (const f of found) addFile(f);
}

const parts = [
  '# Snapshot projektu',
  '',
  `Wygenerowano: ${new Date().toISOString()}`,
  `Liczba plików: ${files.length}`,
  '',
  '## Lista plików',
  ...files.map((f) => `- \`${path.relative(ROOT, f).replace(/\\/g, '/')}\``),
  '',
];

for (const absPath of files) {
  const rel = path.relative(ROOT, absPath).replace(/\\/g, '/');
  const content = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  const fence = makeFence(content);
  const lang = langFromExt(absPath);
  parts.push(`## ${rel}`);
  parts.push(`${fence}${lang}`);
  parts.push(content.endsWith('\n') ? content.slice(0, -1) : content);
  parts.push(fence);
  parts.push('');
}

const output = parts.join('\n');
fs.writeFileSync(path.join(ROOT, OUT_FILE), output, 'utf8');

const kb = (Buffer.byteLength(output, 'utf8') / 1024).toFixed(1);
console.log(`Zapisano ${OUT_FILE} (${files.length} plików, ${kb} KB)`);