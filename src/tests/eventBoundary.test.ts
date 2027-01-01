// The registry of the event kinds (#3256, batch 0 of #3184), `src/lib/triggers/events/`, keeps to its boundary: a file
// of the folder imports nothing from `src/app`, and no value from the triggers' `model.ts` or `index.ts`. `model.ts`
// reads the registry as a value at load (`STEP_OF_EVENT`), so a value import back would make a cycle at load, and
// `STEP_OF_EVENT` would read a binding not yet set. A type import (`import type`, or `import { type A }` with every name
// a type) is allowed. The scanner is `instructionBoundary.test.ts`'s.

import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

const ROOT = join(__dirname, '..', '..');
const EVENTS = join(ROOT, 'src/lib/triggers/events');
const APP = join(ROOT, 'src/app');
const TRIGGERS = [join(ROOT, 'src/lib/triggers/model.ts'), join(ROOT, 'src/lib/triggers/index.ts')];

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

/** Calls `judge` with each module specifier of `source` and whether its clause names types only. */
function eachImport(source: string, judge: (specifier: string, typeClause: boolean) => void): void {
  for (const match of source.matchAll(/\b(?:import|export)\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
    judge(match[2], typeOnly(match[1]));
  }
  // A side-effect import, `import('…')` and `require('…')` load the module's values.
  for (const match of source.matchAll(/\bimport\s*['"]([^'"]+)['"]|\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]/g)) {
    judge(match[1] ?? match[2], false);
  }
}

/** The rule's breaches in the source text of the file at `path`, one line each. */
function breaches(path: string, source: string): string[] {
  const found: string[] = [];
  eachImport(source, (specifier, typeClause) => {
    const target = resolveImport(path, specifier);
    if (target === null) return;
    if (target === APP || target.startsWith(APP + '/')) found.push(`imports ${specifier}, under src/app`);
    else if (TRIGGERS.some((file) => target === file || target === file.replace(/\.ts$/, ''))) {
      if (!typeClause) found.push(`imports a value from ${specifier}`);
    }
  });
  return found;
}

/** The files the rule must find, so that an empty or moved folder cannot pass in silence. */
const EXPECTED = ['src/lib/triggers/events/index.ts', 'src/lib/triggers/events/contract.ts'];

function missingFiles(files: string[]): string[] {
  const found = new Set(files.map((path) => relative(ROOT, path)));
  return EXPECTED.filter((path) => !found.has(path));
}

const FILES = filesUnder(EVENTS);

describe('the boundary of the registry of the event kinds (#3256)', () => {
  it('finds the registry and its contract', () => {
    expect(missingFiles(FILES)).toEqual([]);
  });

  it('reports a folder with no file', () => {
    expect(missingFiles(filesUnder(join(ROOT, 'src/lib/triggers/no-such-folder')))).toEqual(EXPECTED);
  });

  it.each(FILES.map((path) => relative(ROOT, path)))('%s imports nothing from src/app and no value from the triggers', (path) => {
    expect(breaches(join(ROOT, path), readFileSync(join(ROOT, path), 'utf8'))).toEqual([]);
  });

  describe('the rule on synthetic sources', () => {
    const at = join(EVENTS, 'invented.ts');

    it('allows a type import from the triggers, a type from the cards and a value import of a sibling', () => {
      const source = [
        "import type { GameEventCard, GameEventOf } from '../model';",
        "import { type GameEventKind } from '../index';",
        "export type { GameEvent } from '..';",
        "import type { TimingEvent } from '../../cards/model';",
        "import { EVENT_SPECS } from './index';",
      ].join('\n');
      expect(breaches(at, source)).toEqual([]);
    });

    it.each([
      ["import { STEP_OF_EVENT } from '../model';", 'imports a value from ../model'],
      ["import { eventSubjects, type GameEvent } from '../model';", 'imports a value from ../model'],
      ["import { triggerRowsAt } from '../index';", 'imports a value from ../index'],
      ["import { triggerRowsAt } from '..';", 'imports a value from ..'],
      ["export { STEP_OF_EVENT } from '../model';", 'imports a value from ../model'],
      ["import * as model from '../model';", 'imports a value from ../model'],
      ["const model = require('../model');", 'imports a value from ../model'],
      ["import '../model';", 'imports a value from ../model'],
      [
        "import type { GameState } from '../../../app/decks/practice/game/state';",
        'imports ../../../app/decks/practice/game/state, under src/app',
      ],
    ])('reports %s', (source, breach) => {
      expect(breaches(at, source)).toEqual([breach]);
    });
  });
});
