// Every instruction kind is a data half, a game half and one entry in each registry (#3167, #3246): the data half a
// module of `src/lib/instructions/`, entered in its `index.ts`, the game half a module of
// `src/app/decks/practice/game/instructions/`, entered in its `index.ts`. The two halves keep to these boundaries.
//
// The data half of an instruction kind (#3219) imports nothing from
// `src/app`, and no value from `src/lib/effectSteps.ts`: that file re-exports the data halves, so a value import back
// would make a cycle at load. A type import (`import type`, or `import { type A }` with every name a type) is allowed.
//
// The game half, a module of `src/app/decks/practice/game/instructions/` (#3217), imports neither the registry
// (`index.ts`) nor the interpreter that dispatches to it (`runStage.ts`, `uses.ts`, `useEffectStages.ts`), a type
// import included: what crosses kinds is in the contracts of `instructions/stage.ts`.

import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

const ROOT = join(__dirname, '..', '..');
const DATA_HALVES = join(ROOT, 'src/lib/instructions');
const APP = join(ROOT, 'src/app');
const EFFECT_STEPS = join(ROOT, 'src/lib/effectSteps.ts');
const GAME_HALVES = join(ROOT, 'src/app/decks/practice/game/instructions');
const REGISTRY = join(GAME_HALVES, 'index.ts');
const INTERPRETER = [
  REGISTRY,
  join(ROOT, 'src/app/decks/practice/game/runStage.ts'),
  join(ROOT, 'src/app/decks/practice/game/uses.ts'),
  join(ROOT, 'src/app/decks/practice/useEffectStages.ts'),
];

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

/** The rule's breaches in the source text of the data half at `path`, one line each. */
function dataHalfBreaches(path: string, source: string): string[] {
  const breaches: string[] = [];
  eachImport(source, (specifier, typeClause) => {
    const target = resolveImport(path, specifier);
    if (target === null) return;
    if (target === APP || target.startsWith(APP + '/')) breaches.push(`imports ${specifier}, under src/app`);
    else if (target === EFFECT_STEPS || target === EFFECT_STEPS.replace(/\.ts$/, '')) {
      if (!typeClause) breaches.push(`imports a value from ${specifier}`);
    }
  });
  return breaches;
}

/** The rule's breaches in the source text of the game half at `path`, one line each: a type import counts too. */
function gameHalfBreaches(path: string, source: string): string[] {
  const breaches: string[] = [];
  eachImport(source, (specifier) => {
    const target = resolveImport(path, specifier);
    if (target === null) return;
    if (INTERPRETER.some((file) => target === file || target === file.replace(/\.tsx?$/, '')))
      breaches.push(`imports ${specifier}, the registry or the interpreter`);
  });
  return breaches;
}

/** The data halves the rule must find, so that an empty or moved folder cannot pass in silence. */
const EXPECTED = [
  'src/lib/instructions/destroy.ts',
  'src/lib/instructions/discard.ts',
  'src/lib/instructions/draw.ts',
  'src/lib/instructions/forbid.ts',
  'src/lib/instructions/kill.ts',
  'src/lib/instructions/lose.ts',
  'src/lib/instructions/stop.ts',
  'src/lib/instructions/unstop.ts',
  'src/lib/instructions/removeFromGame.ts',
  'src/lib/instructions/return.ts',
  'src/lib/instructions/score.ts',
  'src/lib/instructions/reveal.ts',
  'src/lib/instructions/examine.ts',
  'src/lib/instructions/shuffle.ts',
  'src/lib/instructions/combat.ts',
  'src/lib/instructions/join.ts',
  'src/lib/instructions/preventEngagement.ts',
  'src/lib/instructions/flipMission.ts',
  'src/lib/instructions/beginSegment.ts',
  'src/lib/instructions/flipPile.ts',
  'src/lib/instructions/restoreRange.ts',
  'src/lib/instructions/endAttempt.ts',
  'src/lib/instructions/unrevealedDilemma.ts',
  'src/lib/instructions/changeDraw.ts',
  'src/lib/instructions/changeSpend.ts',
  'src/lib/instructions/playAsIfInHand.ts',
  'src/lib/instructions/nameCard.ts',
  'src/lib/instructions/removeDamage.ts',
  'src/lib/instructions/chooseValue.ts',
  'src/lib/instructions/take.ts',
  'src/lib/instructions/modify.ts',
  'src/lib/instructions/download.ts',
  'src/lib/instructions/chooseOne.ts',
  'src/lib/instructions/searchDilemmaPile.ts',
  'src/lib/instructions/takeNamedDilemmas.ts',
  'src/lib/instructions/exchange.ts',
  'src/lib/instructions/place.ts',
];

/** The game halves the rule must find. */
const EXPECTED_GAME = [
  'src/app/decks/practice/game/instructions/destroy.ts',
  'src/app/decks/practice/game/instructions/discard.ts',
  'src/app/decks/practice/game/instructions/draw.ts',
  'src/app/decks/practice/game/instructions/forbid.ts',
  'src/app/decks/practice/game/instructions/kill.ts',
  'src/app/decks/practice/game/instructions/lose.ts',
  'src/app/decks/practice/game/instructions/stop.ts',
  'src/app/decks/practice/game/instructions/unstop.ts',
  'src/app/decks/practice/game/instructions/removeFromGame.ts',
  'src/app/decks/practice/game/instructions/return.ts',
  'src/app/decks/practice/game/instructions/score.ts',
  'src/app/decks/practice/game/instructions/reveal.ts',
  'src/app/decks/practice/game/instructions/examine.ts',
  'src/app/decks/practice/game/instructions/shuffle.ts',
  'src/app/decks/practice/game/instructions/combat.ts',
  'src/app/decks/practice/game/instructions/join.ts',
  'src/app/decks/practice/game/instructions/preventEngagement.ts',
  'src/app/decks/practice/game/instructions/flipMission.ts',
  'src/app/decks/practice/game/instructions/beginSegment.ts',
  'src/app/decks/practice/game/instructions/flipPile.ts',
  'src/app/decks/practice/game/instructions/restoreRange.ts',
  'src/app/decks/practice/game/instructions/endAttempt.ts',
  'src/app/decks/practice/game/instructions/unrevealedDilemma.ts',
  'src/app/decks/practice/game/instructions/changeDraw.ts',
  'src/app/decks/practice/game/instructions/changeSpend.ts',
  // The record `changeDraw` and `changeSpend` share (#3227), a module of the folder that is not a kind.
  'src/app/decks/practice/game/instructions/attemptChange.ts',
  'src/app/decks/practice/game/instructions/playAsIfInHand.ts',
  'src/app/decks/practice/game/instructions/nameCard.ts',
  'src/app/decks/practice/game/instructions/removeDamage.ts',
  'src/app/decks/practice/game/instructions/chooseValue.ts',
  'src/app/decks/practice/game/instructions/take.ts',
  'src/app/decks/practice/game/instructions/modify.ts',
  'src/app/decks/practice/game/instructions/download.ts',
  'src/app/decks/practice/game/instructions/chooseOne.ts',
  'src/app/decks/practice/game/instructions/searchDilemmaPile.ts',
  'src/app/decks/practice/game/instructions/takeNamedDilemmas.ts',
  // The game half of `exchange` is a folder (#3230): its `index.ts`, its run and its prompt.
  'src/app/decks/practice/game/instructions/exchange/index.ts',
  'src/app/decks/practice/game/instructions/exchange/run.ts',
  'src/app/decks/practice/game/instructions/exchange/prompt.ts',
  // The game half of `place` is a folder split by the place's selector (#3231): its `index.ts`, its run, the prompt of a
  // mission pick, and one module for each family of selectors.
  'src/app/decks/practice/game/instructions/place/index.ts',
  'src/app/decks/practice/game/instructions/place/run.ts',
  'src/app/decks/practice/game/instructions/place/missionPick.ts',
  'src/app/decks/practice/game/instructions/place/hand.ts',
  'src/app/decks/practice/game/instructions/place/source.ts',
  'src/app/decks/practice/game/instructions/place/inPlay.ts',
  'src/app/decks/practice/game/instructions/place/dilemmas.ts',
  'src/app/decks/practice/game/instructions/place/ships.ts',
  'src/app/decks/practice/game/instructions/place/deckTop.ts',
  'src/app/decks/practice/game/instructions/place/atOneMission.ts',
  'src/app/decks/practice/game/instructions/place/shipToShip.ts',
];

function missingHalves(files: string[], expected: string[] = EXPECTED): string[] {
  const found = new Set(files.map((path) => relative(ROOT, path)));
  return expected.filter((path) => !found.has(path));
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

const GAME_FILES = filesUnder(GAME_HALVES).filter((path) => path !== REGISTRY);

describe('the game halves of the instruction kinds (#3217)', () => {
  it('finds the game half of draw', () => {
    expect(missingHalves(GAME_FILES, EXPECTED_GAME)).toEqual([]);
  });

  it('reports a folder with no file', () => {
    expect(missingHalves(filesUnder(join(ROOT, 'src/app/no-such-folder')), EXPECTED_GAME)).toEqual(EXPECTED_GAME);
  });

  it.each(GAME_FILES.map((path) => relative(ROOT, path)))('%s imports neither the registry nor the interpreter', (path) => {
    expect(gameHalfBreaches(join(ROOT, path), readFileSync(join(ROOT, path), 'utf8'))).toEqual([]);
  });

  describe('the rule on synthetic sources', () => {
    const at = join(GAME_HALVES, 'invented.ts');

    it('allows the contracts, a sibling and the rest of the game', () => {
      const source = [
        "import type { InstructionRunner, StageRun } from './stage';",
        "import { drawCards } from './draw';",
        "import { moveCards } from '../move';",
        "import { isIndex } from '../record/entries';",
        "import type { DrawInstruction } from '../../../../../lib/effectSteps';",
      ].join('\n');
      expect(gameHalfBreaches(at, source)).toEqual([]);
    });

    it.each([
      ["import { runnerOf } from './index';", './index'],
      ["import type { InstructionRecord } from '.';", '.'],
      ["import type { InstructionRecord } from './';", './'],
      ["import { runStage } from '../runStage';", '../runStage'],
      ["import type { recordStepName } from '../runStage';", '../runStage'],
      ["export { applyUse } from '../uses';", '../uses'],
      ["import { useEffectStages } from '../../useEffectStages';", '../../useEffectStages'],
      ["const uses = require('../uses');", '../uses'],
      ["import '../runStage';", '../runStage'],
    ])('reports %s', (source, specifier) => {
      expect(gameHalfBreaches(at, source)).toEqual([`imports ${specifier}, the registry or the interpreter`]);
    });
  });
});
