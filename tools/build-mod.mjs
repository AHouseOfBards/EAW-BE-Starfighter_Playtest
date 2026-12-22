// Makes the folder another Browser Edition serves as a mod: node tools/build-mod.mjs [folder]
// It is public/ without its test pages, with the build named (players in one online battle need the same build). Copy it to
// <site>/mods/starfighter/ and link to its play.html. Without a folder it goes to dist/mods/starfighter.
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pub = path.join(root, 'public'),
  out = path.resolve(process.argv[2] || path.join(root, 'dist', 'mods', 'starfighter'));
const inside = (dir, of) => !path.relative(of, dir).startsWith('..') && !path.isAbsolute(path.relative(of, dir));
if (inside(out, pub) || inside(root, out)) throw new Error(`cannot build into ${out}`);
// (only a folder this script made is replaced)
if (existsSync(out)) {
  if (!existsSync(path.join(out, 'build.json'))) throw new Error(`${out} is there already and is not a build: remove it first`);
  rmSync(out, { recursive: true });
}

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const build = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', 'public') ? '-dirty' : '');

const skip = new Set(['test', 'planet-audit.html']);
cpSync(pub, out, { recursive: true, filter: src => !skip.has(path.relative(pub, src)) });
writeFileSync(path.join(out, 'js', 'build.js'), `export const BUILD = '${build}';\n`);
writeFileSync(path.join(out, 'build.json'), JSON.stringify({ build }) + '\n');
console.log(`built ${out} (${build})`);
