// The data half of an instruction kind, a module of `src/lib/instructions/` (#3219, #3167), imports nothing from
// `src/app`, and no value from `src/lib/effectSteps.ts`: that file re-exports the data halves, so a value import back
// would make a cycle at load. A type import (`import type`, or `import { type A }` with every name a type) is allowed.

import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

const ROOT = join(__dirname, '..', '..');
const DATA_HALVES = join(ROOT, 'src/lib/instructions');
const APP = join(ROOT, 'src/app');
const EFFECT_STEPS = join(ROOT, 'src/lib/effectSteps.ts');

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** The file a relative specifier names, or its bare path when no such file exists, so a missing file is judged too. */
function resolveImport(from: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null;
  const base = resolve(dirname(from), specifier);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return base;
}

/** Whether the clause of an import or an export names types only: `import type …`, or `{ type A, type B }`. */
function typeOnly(clause: string): boolean {
  const text = clause.trim();
  if (/^type\b/.test(text)) return true;
  const names = /^\{([^}]*)\}$/.exec(text);
  if (!names) return false;
  const each = names[1]
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
  return each.length > 0 && each.every((name) => /^type\s/.test(name));
}

/** The rule's breaches in the source text of the data half at `path`, one line each. */
function dataHalfBreaches(path: string, source: string): string[] {
  const breaches: string[] = [];
  const judge = (specifier: string, typeClause: boolean) => {
    const target = resolveImport(path, specifier);
    if (target === null) return;
    if (target === APP || target.startsWith(APP + '/')) breaches.push(`imports ${specifier}, under src/app`);
    else if (target === EFFECT_STEPS || target === EFFECT_STEPS.replace(/\.ts$/, '')) {
      if (!typeClause) breaches.push(`imports a value from ${specifier}`);
    }
  };
  for (const match of source.matchAll(/\b(?:import|export)\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
    judge(match[2], typeOnly(match[1]));
  }
  // A side-effect import, `import('…')` and `require('…')` load the module's values.
  for (const match of source.matchAll(/\bimport\s*['"]([^'"]+)['"]|\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]/g)) {
    judge(match[1] ?? match[2], false);
  }
  return breaches;
}

/** The data halves the rule must find, so that an empty or moved folder cannot pass in silence. */
const EXPECTED = ['src/lib/instructions/draw.ts'];

function missingHalves(files: string[]): string[] {
  const found = new Set(files.map((path) => relative(ROOT, path)));
  return EXPECTED.filter((path) => !found.has(path));
}

const FILES = filesUnder(DATA_HALVES);

describe('the data halves of the instruction kinds (#3219)', () => {
  it('finds the data half of draw', () => {
    expect(missingHalves(FILES)).toEqual([]);
  });

  it('reports a folder with no file', () => {
    expect(missingHalves(filesUnder(join(ROOT, 'src/lib/no-such-folder')))).toEqual(EXPECTED);
  });

  it.each(FILES.map((path) => relative(ROOT, path)))('%s imports nothing from src/app and no value from effectSteps.ts', (path) => {
    expect(dataHalfBreaches(join(ROOT, path), readFileSync(join(ROOT, path), 'utf8'))).toEqual([]);
  });

  describe('the rule on synthetic sources', () => {
    const at = join(DATA_HALVES, 'invented.ts');

    it('allows a type import from effectSteps.ts and a value import of a sibling', () => {
      const source = [
        "import type { CardSelector } from '../effectSteps';",
        "import { type DownloadTest, type CostBound } from '../effectSteps';",
        "export type { CardSource } from '../effectSteps';",
        "import { coverUsers } from './shared';",
      ].join('\n');
      expect(dataHalfBreaches(at, source)).toEqual([]);
    });

    it.each([
      ["import { unhandledKind, type Instruction } from '../effectSteps';", 'imports a value from ../effectSteps'],
      ["import { draw } from '../effectSteps';", 'imports a value from ../effectSteps'],
      ["export { draw } from '../effectSteps';", 'imports a value from ../effectSteps'],
      ["import * as steps from '../effectSteps';", 'imports a value from ../effectSteps'],
      ["const steps = require('../effectSteps');", 'imports a value from ../effectSteps'],
      [
        "import type { GameState } from '../../app/decks/practice/game/state';",
        'imports ../../app/decks/practice/game/state, under src/app',
      ],
      ["import '../../app/decks/practice/game/runStage';", 'imports ../../app/decks/practice/game/runStage, under src/app'],
    ])('reports %s', (source, breach) => {
      expect(dataHalfBreaches(at, source)).toEqual([breach]);
    });
  });
});
