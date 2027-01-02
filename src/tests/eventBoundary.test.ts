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
const EXPECTED = [
  'src/lib/triggers/events/index.ts',
  'src/lib/triggers/events/contract.ts',
  'src/lib/triggers/events/shipMoved.ts',
  'src/lib/triggers/events/combat.ts',
  'src/lib/triggers/events/turn.ts',
  'src/lib/triggers/events/play.ts',
  'src/lib/triggers/events/draw.ts',
  'src/lib/triggers/events/cardVerbs.ts',
  'src/lib/triggers/events/attemptStart.ts',
  'src/lib/triggers/events/missionCompleted.ts',
  'src/lib/triggers/events/attemptEnd.ts',
  'src/lib/triggers/events/personnelRemoved.ts',
  'src/lib/triggers/events/dilemmaOvercome.ts',
  'src/lib/triggers/events/dilemmaRevealed.ts',
  'src/lib/triggers/events/dilemmaFacing.ts',
];

function missingFiles(files: string[], expected: string[] = EXPECTED): string[] {
  const found = new Set(files.map((path) => relative(ROOT, path)));
  return expected.filter((path) => !found.has(path));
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

const PRACTICE = join(ROOT, 'src/app/decks/practice');
const GAME_EVENTS = join(PRACTICE, 'game/events');
const GAME_REGISTRY = join(GAME_EVENTS, 'index.ts');
const LOOP = [join(PRACTICE, 'gameEvents.ts'), join(PRACTICE, 'triggers.ts'), join(PRACTICE, 'timing.ts'), GAME_REGISTRY];
const INSTRUCTIONS = join(PRACTICE, 'game/instructions');

/** The game half rule's breaches in the source text of the file at `path`, one line each. */
function gameHalfBreaches(path: string, source: string): string[] {
  const found: string[] = [];
  eachImport(source, (specifier, typeClause) => {
    const target = resolveImport(path, specifier);
    if (target === null) return;
    // A type import included: the loop and the registry are on the other side of the contract.
    if (LOOP.some((file) => target === file || target === file.replace(/\.ts$/, '')))
      found.push(`imports ${specifier}, the loop or the registry`);
    else if ((target === INSTRUCTIONS || target.startsWith(INSTRUCTIONS + '/')) && !typeClause) {
      found.push(`imports a value from ${specifier}, a game half of an instruction`);
    }
  });
  return found;
}

/**
 * The files the rule must find: the contract and the game halves of `shipMoved`, of the combat family, of the turn family
 * of the play and draw families, of the card verbs, of the start, the completion and the end of an attempt, of
 * `personnelRemoved`, of the overcome of a dilemma, and of the reveal and the facing of a dilemma.
 */
const EXPECTED_GAME = [
  'src/app/decks/practice/game/events/shared.ts',
  'src/app/decks/practice/game/events/shipMoved.ts',
  'src/app/decks/practice/game/events/combat.ts',
  'src/app/decks/practice/game/events/turn.ts',
  'src/app/decks/practice/game/events/play.ts',
  'src/app/decks/practice/game/events/draw.ts',
  'src/app/decks/practice/game/events/cardVerbs.ts',
  'src/app/decks/practice/game/events/attemptStart.ts',
  'src/app/decks/practice/game/events/missionCompleted.ts',
  'src/app/decks/practice/game/events/attemptEnd.ts',
  'src/app/decks/practice/game/events/personnelRemoved.ts',
  'src/app/decks/practice/game/events/dilemmaOvercome.ts',
  'src/app/decks/practice/game/events/dilemmaRevealed.ts',
  'src/app/decks/practice/game/events/dilemmaFacing.ts',
];

const GAME_FILES = filesUnder(GAME_EVENTS).filter((path) => path !== GAME_REGISTRY);

describe('the boundary of the game halves of the event kinds (#3257)', () => {
  it('finds the contract and the game half of shipMoved', () => {
    expect(missingFiles(GAME_FILES, EXPECTED_GAME)).toEqual([]);
  });

  it('reports a folder with no file', () => {
    expect(missingFiles(filesUnder(join(ROOT, 'src/app/no-such-folder')), EXPECTED_GAME)).toEqual(EXPECTED_GAME);
  });

  it('finds the registry', () => {
    expect(existsSync(GAME_REGISTRY)).toBe(true);
  });

  it.each(GAME_FILES.map((path) => relative(ROOT, path)))('%s imports neither the loop nor the registry', (path) => {
    expect(gameHalfBreaches(join(ROOT, path), readFileSync(join(ROOT, path), 'utf8'))).toEqual([]);
  });

  describe('the rule on synthetic sources', () => {
    const at = join(GAME_EVENTS, 'invented.ts');

    it('allows the contract, a sibling, the rest of the game and a type of an instruction', () => {
      const source = [
        "import { locatedCards, type GameEventModule } from './shared';",
        "import { shipMovedEvents } from './shipMoved';",
        "import { entrySegment } from '../record/entries';",
        "import { findInstanceAnywhere } from '../../tableReducer';",
        "import type { DrawRecord } from '../instructions/draw';",
        "import type { GameEventOf } from '../../../../../lib/triggers/model';",
      ].join('\n');
      expect(gameHalfBreaches(at, source)).toEqual([]);
    });

    it.each([
      ["import { eventModules } from './index';", 'imports ./index, the loop or the registry'],
      ["import type { GameEventModule } from '.';", 'imports ., the loop or the registry'],
      ["import type { GameEventModule } from './';", 'imports ./, the loop or the registry'],
      ["import { playedEvents } from '../../gameEvents';", 'imports ../../gameEvents, the loop or the registry'],
      ["import type { Located } from '../../gameEvents';", 'imports ../../gameEvents, the loop or the registry'],
      ["import { triggerCostGroupOf } from '../../triggers';", 'imports ../../triggers, the loop or the registry'],
      ["import type { TriggerOffer } from '../../triggers';", 'imports ../../triggers, the loop or the registry'],
      ["export { stepOf } from '../../timing';", 'imports ../../timing, the loop or the registry'],
      ["const events = require('../../gameEvents');", 'imports ../../gameEvents, the loop or the registry'],
      ["import { drawRunner } from '../instructions/draw';", 'imports a value from ../instructions/draw, a game half of an instruction'],
      ["import { runnerOf } from '../instructions';", 'imports a value from ../instructions, a game half of an instruction'],
    ])('reports %s', (source, breach) => {
      expect(gameHalfBreaches(at, source)).toEqual([breach]);
    });
  });
});

// #3184's Decision, point 1: the loop of `gameEvents.ts` names no kind and lists no reader; the registry does.
describe('the loop over the event modules (#3257)', () => {
  const source = readFileSync(join(PRACTICE, 'gameEvents.ts'), 'utf8');

  it('holds no switch over the kind of an entry', () => {
    expect(source).not.toMatch(/switch\s*\(\s*entry\.kind\s*\)/);
  });

  // The records of an entry are `effectRecordsOf`'s, in `game/record/entries.ts` (#3304).
  it('names no entry kind that holds effect records', () => {
    expect(source).not.toMatch(/'(move|orderUsed|playEffect|orderEffect|triggerEffect|stateEffect|effectStep|triggerUsed)'/);
  });

  it('lists no reader of the records of an effect', () => {
    expect(source).not.toMatch(/\.\.\.(drewEventsOf|exchangedEventsOf|shownEventsOf|downloadedEventsOf|shuffledEventsOf)\(/);
  });

  it('names no moved kind nor its reader', () => {
    expect(source).not.toMatch(/shipMoved/);
    // The combat family (#3295): its reader, its window and its seven kinds.
    expect(source).not.toMatch(/combatEventsOf|inCombatEventOf/);
    expect(source).not.toMatch(/'(combatBegan|inCombat|combatResult|combatEnded|engagementBegan|engagementResult|engagementEnded)'/);
    // The play and draw families (#3296): their readers, the attempt stamp of the contract, and their four kinds.
    expect(source).not.toMatch(/playedEvents|aboutToPlayEvents|interruptPlayedEvents|drewEventsOf|function withAttemptInProgress/);
    expect(source).not.toMatch(/'(played|aboutToPlay|drew|aboutToDrawCard)'/);
    // The card verbs (#3302): an event of their fourteen kinds, and their readers. An overcome's `how: 'exchanged'` is no kind.
    expect(source).not.toMatch(
      /kind: '(exchanged|placed|taken|aboutToTake|cardsExamined|cardsRevealed|destroyed|discarded|returned|removedFromGame|damageRemoved|downloaded|shuffled|skillGained)'/,
    );
    expect(source).not.toMatch(
      /function (exchangedEventsOf|shownEventsOf|placedEventsOf|discardPileEventsOf|downloadedEventsOf|costTopDiscards)\b/,
    );
    // The start, the completion and the end of an attempt (#3298): their eight kinds, and their readers and windows.
    expect(source).not.toMatch(
      /'(attemptStarted|aboutToDrawDilemmas|dilemmasDrawn|dilemmasChosen|missionCompleted|checkingRequirements|aboutToFail|attemptFailed)'/,
    );
    expect(source).not.toMatch(
      /function (attemptEvent|chosenEvent|completedEvent|failedEvents|aboutToDrawEventOf|drawnDilemmasEventOf|checkingRequirementsEventOf|aboutToFailEventOf)\b/,
    );
    // The family `personnelRemoved` (#3297): its readers.
    expect(source).not.toMatch(/(function|const) (stoppedEventsOf|costKills|placedDilemmaKills|insteadStopped|insteadKilled)\b/);
    // The overcome of a dilemma (#3301): its three kinds, its readers, its windows and `underUnfacedOf`. An entry's
    // `overcome` field stays.
    expect(source).not.toMatch(/'(dilemmaOvercome|aboutToOvercome|aboutToReturn)'/);
    expect(source).not.toMatch(
      /(function|const) (overcomeEvent|underMissionRun|underUnfacedOf|aboutToOvercomeEventOf|aboutToReturnEventOf|exchangedOvercomeEvents|unrevealedOvercomeEvents|resolvedOvercomeEvents|movedOvercomeEvents|endedOvercomeEvents)\b/,
    );
    // The reveal and the facing of a dilemma (#3299): their five kinds, their readers and their windows, and the parts of
    // a Resolve.
    expect(source).not.toMatch(/kind: '(dilemmaRevealed|aboutToRevealDilemma|aboutToFaceDilemma|dilemmaResolved|facingDilemma)'/);
    expect(source).not.toMatch(
      /(function|const) (revealedEvent|dilemmaRevealedEventOf|facingPersonnelOf|revealedDilemmasOf|aboutToRevealEventOf|facingDilemmaEventOf|aboutToFaceEventOf|resolvedEvents|continuedEventsOf|partEvents)\b/,
    );
  });
});
