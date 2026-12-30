// `tableReducer` and `game/` import nothing from the settings module (#3187), not even through
// another module: the practice table reads a setting and stamps it onto the action.

import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

const ROOT = join(__dirname, '..', '..');
const PRACTICE = join(ROOT, 'src/app/decks/practice');
const SETTINGS = join(ROOT, 'src/lib/settings.ts');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

function resolveImport(from: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null;
  const base = resolve(dirname(from), specifier);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** The import chain from `start` to the settings module, or null when there is none. */
function chainToSettings(start: string): string[] | null {
  const seen = new Set<string>([start]);
  const queue: string[][] = [[start]];
  while (queue.length > 0) {
    const chain = queue.shift()!;
    const source = readFileSync(chain[chain.length - 1], 'utf8');
    for (const match of source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const target = resolveImport(chain[chain.length - 1], match[1]);
      if (!target) continue;
      if (target === SETTINGS) return [...chain, target];
      if (seen.has(target)) continue;
      seen.add(target);
      queue.push([...chain, target]);
    }
  }
  return null;
}

const STARTS = [join(PRACTICE, 'tableReducer.ts'), ...filesUnder(join(PRACTICE, 'game'))];

describe('the settings module stays out of the game model (#3187)', () => {
  it.each(STARTS.map((path) => relative(ROOT, path)))('%s imports nothing from src/lib/settings.ts', (path) => {
    const chain = chainToSettings(join(ROOT, path));
    expect(chain?.map((file) => relative(ROOT, file)) ?? null).toBeNull();
  });
});
