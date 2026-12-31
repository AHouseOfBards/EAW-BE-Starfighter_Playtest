// Writes public/js/game/sfpacklist.js: which files of our own land maps (public/SFMAPS, public/coruscant) go with this build,
// the start of each one's SHA-256 and its length. Players' browsers ask for them by that (sfpacks.js), so run it whenever
// such a file has changed: node tools/sf-packs.mjs. The site's build runs it too (.github/workflows/pages.yml).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))),
  pub = path.join(root, 'public'),
  LIST = path.join(pub, 'js', 'game', 'sfpacklist.js');
const PACK = /^(?:SFMAPS\/[^/]+\/|coruscant\/)(?:[^/]*(?:LIST|SEEN)\.BIN|[^/]+\.TED)$/;

// { its place under public/: [sha, bytes] } of those that git has (a map that is only on this disk does not go with the build).
export function packs() {
  const files = execFileSync('git', ['ls-files', '-z', '--', 'public/SFMAPS', 'public/coruscant'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .map(f => f.slice('public/'.length))
    .filter(f => PACK.test(f) && existsSync(path.join(pub, f)))
    .sort();
  return Object.fromEntries(
    files.map(f => {
      const bytes = readFileSync(path.join(pub, f));
      return [f, [createHash('sha256').update(bytes).digest('hex').slice(0, 16), bytes.length]];
    })
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rows = Object.entries(packs()).map(([f, [sha, size]]) => `  '${f}': ['${sha}', ${size}]`);
  writeFileSync(
    LIST,
    `// Written by tools/sf-packs.mjs: the files of our own land maps, [the start of its SHA-256, bytes].\nexport const PACKS = {\n${rows.join(',\n')}\n};\n`
  );
  console.log(`${rows.length} files of our own maps listed`);
}
