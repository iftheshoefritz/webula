// The registry of the game halves (#3217): a stored record of a moved kind loads and reads as before, and a kind or a
// record name that the code does not know, such as one of an old saved game, gets the result it got before the move.

import { isEffectStepRecord, type EffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { playEffectText } from '../../../app/decks/practice/gameLogText';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { isMovedRecordName, movedRollOf } from '../../../app/decks/practice/game/instructions';
import {
  cannotAttemptEventMissionThisTurn,
  cannotBeginCombatThisTurn,
  destroyThis,
  discardFromHand,
  draw,
  killRandom,
  killThis,
  namedCannotUseUntilTurnEnd,
  stopEachUser,
  stopRandomPresent,
  stopThis,
  subtractRequirementSkill,
  unstop,
  type Instruction,
} from '../../../lib/effectSteps';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { initialTableState } from '../../../app/decks/practice/tableReducer';

const text = (s: EffectStepRecord) => playEffectText({ steps: [s] });

describe('the records of a moved draw (#3217)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'draw', count: 3 }, 'Drew 3 cards'],
    [{ step: 'draw', count: 1, personnel: 'Data', personnelCost: 3 }, 'Drew 1 card (Data cost 3)'],
    [{ step: 'draw', count: 0, noneChosen: true }, 'Chose no card'],
    [{ step: 'draw', count: 2, setAside: 2 }, 'Set aside 2 cards, drew 2 cards, put the cards set aside on top of the draw deck'],
    [{ step: 'draw', count: 0, setAside: 0 }, 'Set aside no card'],
    [{ step: 'draw', count: 1, botNoEffect: true }, "Drew 1 card, the bot's draw has no effect"],
    [{ step: 'shuffle', drew: 2 }, 'Drew 2 cards'],
    [{ step: 'draw', skipped: true }, 'Skipped its play text'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it.each([{ step: 'draw' }, { step: 'draw', count: -1 }, { step: 'draw', count: 1, setAside: 'two' }])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });
});

describe('the records of a moved discard, kill and destroy (#3222)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'discard', cards: ['Data', 'Worf'] }, 'Discarded Data and Worf'],
    [{ step: 'discard', cards: [] }, 'Discarded no card'],
    [{ step: 'discard', cards: ['Data'], ids: ['c1'], fromTop: true }, 'Discarded Data'],
    [{ step: 'discard', cards: ['Data'], discardedTop: 2 }, 'Discarded Data'],
    [{ step: 'kill', cards: ['Invented Officer', 'Invented Medic'] }, 'Killed Invented Officer and Invented Medic'],
    [{ step: 'kill', cards: [] }, 'Killed no one'],
    [{ step: 'killRandom', cards: ['Invented Officer'] }, 'Killed Invented Officer at random'],
    [{ step: 'killRandom', cards: [] }, 'Killed no one at random'],
    [{ step: 'destroy', cards: ['Sickbay'] }, 'Destroyed Sickbay'],
    [{ step: 'destroy', cards: [] }, 'Destroyed no event'],
    [{ step: 'destroy', cards: ['Medical Teams'], placedOn: [['Data']] }, 'Destroyed Medical Teams'],
    [{ step: 'destroy', skipped: true }, 'Skipped'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it("loads the resolving event's own destroy, which adds no clause of its own", () => {
    const record: EffectStepRecord = { step: 'destroy', thisEvent: true };
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text({ step: 'destroy', thisEvent: true, drew: 1 }).toLowerCase()).toBe('drew 1 card');
  });

  // A discard checks only its cards, as before the move: a record of an older shape still loads, since one refused
  // record empties a saved game's whole log.
  it('loads a discard with any ids or fromTop, as before', () => {
    expect(isEffectStepRecord({ step: 'discard', cards: ['Data'], ids: 'c1', fromTop: 'yes' })).toBe(true);
  });

  it.each([
    { step: 'discard' },
    { step: 'discard', cards: 'Data' },
    { step: 'discard', cards: [1] },
    { step: 'kill', cards: 'Data' },
    { step: 'killRandom' },
    { step: 'destroy', thisEvent: false },
    { step: 'destroy', cards: ['Medical Teams'], placedOn: [['Data'], ['Worf']] },
    { step: 'destroy', cards: ['Medical Teams'], placedOn: 'Data' },
    { step: 'destroy', cards: [2] },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    expect(recordStepName(discardFromHand(1))).toBe('discard');
    expect(recordStepName(killRandom())).toBe('killRandom');
    expect(recordStepName(killThis())).toBe('kill');
    expect(recordStepName(destroyThis())).toBe('destroy');
  });
});

describe('the records of a moved stop, unstop, lose and forbid (#3224)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'stopUsers', cards: ['Invented Officer', 'Invented Medic'] }, 'Stopped Invented Officer and Invented Medic'],
    [{ step: 'stopUsers', cards: [] }, 'Stopped no one'],
    [{ step: 'stopUsers', skipped: true }, 'Skipped'],
    [{ step: 'unstop', cards: ['Invented Officer'] }, 'Unstopped Invented Officer'],
    [{ step: 'unstop', cards: [] }, 'Unstopped no one'],
    [{ step: 'unstop', skipped: true }, 'Skipped'],
    [
      { step: 'lose', cards: ['Invented Officer'] },
      'Invented Officer cannot use abilities, attributes and skills until the end of the turn',
    ],
    [{ step: 'lose', cards: [] }, 'Named no personnel in play'],
    [{ step: 'lose', subtract: 'Honor', mission: 'Invented Planet' }, 'Subtracted Honor from the requirements of Invented Planet'],
    [{ step: 'lose', skipped: true }, 'Skipped'],
    [{ step: 'forbid', cards: ['Invented Officer'] }, 'Invented Officer cannot be stopped by dilemmas until the end of the turn'],
    [
      { step: 'forbid', cards: ['Invented Officer'], kill: true },
      'Invented Officer cannot be killed or stopped by dilemmas until the end of the turn',
    ],
    [{ step: 'forbid', cards: ['Invented Officer'], byAnything: true }, 'Invented Officer cannot be stopped until the end of the turn'],
    [
      { step: 'forbid', cards: ['Invented Officer'], randomSelection: true },
      'Invented Officer excluded from random selections until the end of the mission attempt',
    ],
    [{ step: 'forbid', cards: [], beginCombat: true }, 'No other combat or engagement can begin this turn'],
    [{ step: 'forbid', mission: 'Invented Planet' }, 'Invented Planet cannot be attempted again this turn'],
    [{ step: 'forbid', cards: [] }, 'Named no personnel in play'],
    [{ step: 'forbid', skipped: true }, 'Skipped'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  // An unstop has no check of its own, as before the move: only its cards are checked.
  it('loads an unstop with other fields, as before', () => {
    expect(isEffectStepRecord({ step: 'unstop', cards: ['Data'], upTo: 'two' })).toBe(true);
  });

  it.each([
    { step: 'stopUsers' },
    { step: 'unstop', cards: 'x' },
    { step: 'lose', subtract: '', mission: 'M' },
    { step: 'lose', cards: 'Data' },
    { step: 'forbid', mission: '' },
    { step: 'forbid', cards: [], kill: false },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    expect(recordStepName(stopEachUser())).toBe('stopUsers');
    expect(recordStepName(stopRandomPresent())).toBe('stopUsers');
    expect(recordStepName(unstop(2, 'stopped personnel', []))).toBe('unstop');
    expect(recordStepName(namedCannotUseUntilTurnEnd())).toBe('lose');
    expect(recordStepName(subtractRequirementSkill())).toBe('lose');
    expect(recordStepName(cannotAttemptEventMissionThisTurn())).toBe('forbid');
  });

  // Each of the four leads its stage: a stage that holds one after another instruction is refused whole, as `runStage`
  // refused it before the move.
  it.each<[string, Instruction]>([
    ['stop', stopThis()],
    ['unstop', unstop(0, 'stopped personnel', [], { each: true })],
    ['lose', namedCannotUseUntilTurnEnd()],
    ['forbid', cannotBeginCombatThisTurn()],
  ])('refuses a %s that does not lead its stage', (_, step) => {
    const run = (steps: Instruction[]) => {
      const stage = { index: 0, lead: steps[0], steps, may: false };
      const subject = { kind: 'trigger', pending: { entry: 0, name: 'src', target: { source: 'src', index: 0 }, stage }, stage };
      return runStage(initialGameState(initialTableState), subject as unknown as Parameters<typeof runStage>[1], {});
    };
    expect(run([step])).not.toBeNull();
    expect(run([draw(1)])).not.toBeNull();
    expect(run([draw(1), step])).toBeNull();
  });
});

describe('a kind the code does not know (#3217)', () => {
  it.each(['noSuchStep', 'toString', 'constructor', '__proto__'])('refuses the record name %s', (step) => {
    expect(isMovedRecordName(step)).toBe(false);
    expect(isEffectStepRecord({ step, count: 1 })).toBe(false);
  });

  it('names the stage by its kind and rolls nothing for it', () => {
    const unknown = { kind: 'noSuchKind' } as unknown as Instruction;
    expect(recordStepName(unknown)).toBe('noSuchKind');
    expect(recordStepName(draw(1))).toBe('draw');
    const action = { type: 'effectStep' as const };
    expect(movedRollOf([unknown, draw(1)], initialTableState, action)).toBeUndefined();
  });
});
