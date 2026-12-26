import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.join(ROOT_DIR, 'exported-md');

// Foldery pomijane podczas skanowania
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.vite',
  'exported-md',
]);

// Konkretne pliki do pominięcia (po samej nazwie)
const IGNORED_FILES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'export-md.mjs',
  'pack-context.mjs', // usuń tę linię, jeśli chcesz też wyeksportować ten skrypt
]);

// Dozwolone rozszerzenia plików tekstowych projektu
const ALLOWED_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.css',
  '.html',
  '.json',
]);

const LANG_MAP = {
  '.ts': 'ts',
  '.tsx': 'tsx',
  '.js': 'js',
  '.jsx': 'jsx',
  '.mjs': 'js',
  '.cjs': 'js',
  '.css': 'css',
  '.html': 'html',
  '.json': 'json',
};

function collectFiles(dir, results = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        collectFiles(fullPath, results);
      }
    } else if (entry.isFile()) {
      if (IGNORED_FILES.has(entry.name)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (ALLOWED_EXTS.has(ext)) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

// Dobiera dłuższy znacznik bloku kodu, jeśli sam plik zawiera potrójne backticki
function getFence(content) {
  const matches = content.match(/`{3,}/g);
  if (!matches) return '```';
  const maxLen = Math.max(...matches.map((m) => m.length));
  return '`'.repeat(maxLen + 1);
}

// Czyści i tworzy na nowo folder wyjściowy, żeby nie zostawały stare pliki
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const files = collectFiles(ROOT_DIR)
  .map((fullPath) => ({
    fullPath,
    relPath: path.relative(ROOT_DIR, fullPath).split(path.sep).join('/'),
  }))
  .sort((a, b) => a.relPath.localeCompare(b.relPath));

let totalBytes = 0;

for (const { fullPath, relPath } of files) {
  const ext = path.extname(fullPath).toLowerCase();
  const lang = LANG_MAP[ext] ?? '';
  const content = fs.readFileSync(fullPath, 'utf8').replace(/\r\n/g, '\n');
  const fence = getFence(content);

  // Pełna ścieżka w nazwie pliku chroni przed nadpisywaniem przy duplikatach nazw
  const outName = `${relPath.replaceAll('/', '__')}.md`;
  const outPath = path.join(OUT_DIR, outName);

  const suffix = content.endsWith('\n') ? '' : '\n';
  const md = `# ${relPath}\n\n${fence}${lang}\n${content}${suffix}${fence}\n`;

  fs.writeFileSync(outPath, md, 'utf8');
  totalBytes += Buffer.byteLength(md, 'utf8');
}

console.log(
  `Wyeksportowano ${files.length} plików (${(totalBytes / 1024).toFixed(1)} KB) do folderu: ${path.relative(ROOT_DIR, OUT_DIR)}`
);