// The registry of the game halves (#3217): a stored record of a moved kind loads and reads as before, and a kind or a
// record name that the code does not know, such as one of an old saved game, gets the result it got before the move.

import { isEffectStepRecord, type EffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { playEffectText } from '../../../app/decks/practice/gameLogText';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { isMovedRecordName, movedRollOf } from '../../../app/decks/practice/game/instructions';
import {
  destroyThis,
  discardFromHand,
  draw,
  killRandom,
  killThis,
  losePoints,
  removeDilemmaFromGame,
  removeFromDiscardUpTo,
  returnEvent,
  returnRandomPresent,
  score,
  scorePerPick,
  type Instruction,
  type RemoveFromGameInstruction,
} from '../../../lib/effectSteps';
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

describe('the records of a moved score, return and removeFromGame (#3223)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'score', points: 5 }, 'Scored 5 points'],
    [{ step: 'score', points: 1 }, 'Scored 1 point'],
    [{ step: 'score', points: -5 }, 'Lost 5 points'],
    [{ step: 'return', cards: ['Rule of Acquisition #76'] }, 'Returned Rule of Acquisition #76 to hand'],
    [{ step: 'return', cards: [] }, 'Returned no event'],
    [{ step: 'return', cards: ['Invented Officer'], atRandom: true }, 'Returned Invented Officer to hand'],
    [{ step: 'return', cards: [], atRandom: true }, 'Returned no personnel'],
    [{ step: 'remove', removed: 'Invented Wall' }, 'Removed Invented Wall from the game'],
    [{ step: 'remove', removed: 'Invented Wall', eventDilemma: true }, 'Removed Invented Wall from the game'],
    [{ step: 'remove', cards: ['Invented Wall'] }, 'Removed Invented Wall, the top of the dilemma pile, from the game'],
    [{ step: 'remove', cards: [] }, 'Removed no dilemma from the game'],
    [{ step: 'remove', fromDiscard: ['Tricorder'] }, 'Removed Tricorder of the discard pile from the game'],
    [{ step: 'remove', fromDiscard: ['Invented Wall'], drawn: true }, 'Removed Invented Wall of the dilemmas drawn from the game'],
    [{ step: 'remove', fromDiscard: ['Kurn'], atRandom: true }, 'Removed Kurn at random of the discard pile from the game'],
    [{ step: 'remove', fromDiscard: [], each: true }, 'Removed no card of the discard pile from the game'],
    [{ step: 'remove', ownCard: ['Annexation Drone'] }, 'Removed Annexation Drone from the game'],
    [{ step: 'remove', ownCard: [] }, 'Removed no card from the game'],
    [{ step: 'remove', cards: ['Invented Wall'], scored: 5 }, 'Removed Invented Wall'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it("loads the resolving event's own removal, which adds no clause of its own", () => {
    expect(isEffectStepRecord({ step: 'remove', thisEvent: true })).toBe(true);
    expect(text({ step: 'remove', thisEvent: true, drew: 1 }).toLowerCase()).toBe('drew 1 card');
  });

  // A return checks only its cards, as before the move: one refused record empties a saved game's whole log.
  it('loads a return with any atRandom or another field, as before', () => {
    expect(isEffectStepRecord({ step: 'return', cards: ['Data'], atRandom: 'yes', other: 1 })).toBe(true);
  });

  it.each([
    { step: 'score' },
    { step: 'score', points: 1.5 },
    { step: 'score', points: '5' },
    { step: 'return' },
    { step: 'return', cards: 'Data' },
    { step: 'remove' },
    { step: 'remove', removed: '' },
    { step: 'remove', thisEvent: false },
    { step: 'remove', fromDiscard: 'Kurn' },
    { step: 'remove', fromDiscard: [], atRandom: 'yes' },
    { step: 'remove', ownCard: 'Annexation Drone' },
    { step: 'remove', cards: [1] },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    expect(recordStepName(score(5))).toBe('score');
    expect(recordStepName(losePoints(5))).toBe('score');
    expect(recordStepName(scorePerPick(5))).toBe('score');
    expect(recordStepName(returnEvent('Rule', []))).toBe('return');
    expect(recordStepName(returnRandomPresent())).toBe('return');
    expect(recordStepName(removeDilemmaFromGame())).toBe('remove');
    expect(recordStepName(removeFromDiscardUpTo(4))).toBe('remove');
  });

  // Rachel Garrett's random return (#2784) and Warrior's Resolve's random removal (#2689): the page rolls before the
  // dispatch (`withShuffleOrders`), and keeps a roll the action has.
  it.each<[string, Instruction]>([
    ['a random return', returnRandomPresent()],
    [
      'a random removal',
      { kind: 'removeFromGame', of: { kind: 'randomFromSource', source: { kind: 'discardPile' } } } as RemoveFromGameInstruction,
    ],
  ])('rolls %s once, with or without an order', (_, step) => {
    const action = { type: 'effectStep' as const };
    const rolled = movedRollOf([step], initialTableState, action);
    expect(typeof rolled?.roll).toBe('number');
    expect(movedRollOf([step], initialTableState, { ...action, order: ['c1'] })).toEqual({
      ...action,
      order: ['c1'],
      roll: expect.any(Number),
    });
    expect(movedRollOf([step], initialTableState, { ...action, roll: 0.5 })).toBeUndefined();
    expect(movedRollOf([returnEvent('Rule', []), removeDilemmaFromGame(), score(5)], initialTableState, action)).toBeUndefined();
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
