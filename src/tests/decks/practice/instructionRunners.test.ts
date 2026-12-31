// The registry of the game halves (#3217): a stored record of a moved kind loads and reads as before, and a kind or a
// record name that the code does not know, such as one of an old saved game, gets the result it got before the move.

import { isEffectStepRecord, type EffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { playEffectText } from '../../../app/decks/practice/gameLogText';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { isKnownRecordName, stageRollOf, stageRolls } from '../../../app/decks/practice/game/instructions';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { RULE_TRIGGER_ROWS } from '../../../lib/triggers/rules';
import {
  addToCombatTotal,
  download,
  stagesOf,
  beginCombat,
  beginDiscardKeepingAnyHand,
  changeDraw,
  changeSpend,
  drawToSpend,
  endAttemptReturningStack,
  flipDilemmaPile,
  flipThisMission,
  maySpendIfCommands,
  preventAndOvercomeUnrevealed,
  shuffleAndReplaceStack,
  unrevealedToStackBottom,
  type RestoreRangeInstruction,
  chooseAffiliation,
  chooseOne,
  chooseSkill,
  searchDilemmaPile,
  takeNamedDilemmas,
  fromDiscardToHand,
  nameCard,
  playFromDiscardAsIfInHand,
  removeDamage,
  beginEngagement,
  cannotAttemptEventMissionThisTurn,
  cannotBeginCombatThisTurn,
  destroyThis,
  discardFromHand,
  draw,
  examineCards,
  examineReplace,
  joinEngagement,
  killRandom,
  killThis,
  losePoints,
  namedCannotUseUntilTurnEnd,
  preventEngagement,
  removeDilemmaFromGame,
  removeFromDiscardUpTo,
  returnEvent,
  returnRandomPresent,
  revealCards,
  score,
  scorePerPick,
  shuffle,
  shuffleDilemmaPile,
  shuffleHandIntoDeck,
  stopEachUser,
  stopRandomPresent,
  stopThis,
  subtractRequirementSkill,
  unstop,
  exchangeDiscardWithDeck,
  exchangeHandWithDiscard,
  exchangePersonnelFromHand,
  exchangePresentWithDiscard,
  exchangeThisWithDiscard,
  exchangeTopForBeneath,
  exchangeWithDualUnder,
  exchangeWithPileTop,
  exchangeWithTop,
  bottomFromHand,
  fromHandOnThis,
  overcomeDilemmaToPile,
  facedDilemmaBeneathMission,
  unchosenOnThis,
  fromBotBrigPerUser,
  eventInPlayToDeck,
  discardAwayTeamHere,
  topOnThis,
  beneathMission,
  placeShip,
  type CombatInstruction,
  type ExchangeInstruction,
  type Instruction,
  type RemoveFromGameInstruction,
} from '../../../lib/effectSteps';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';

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
    const rolled = stageRollOf([step], initialTableState, action);
    expect(typeof rolled?.roll).toBe('number');
    expect(stageRollOf([step], initialTableState, { ...action, order: ['c1'] })).toEqual({
      ...action,
      order: ['c1'],
      roll: expect.any(Number),
    });
    expect(stageRollOf([step], initialTableState, { ...action, roll: 0.5 })).toBeUndefined();
    expect(stageRollOf([returnEvent('Rule', []), removeDilemmaFromGame(), score(5)], initialTableState, action)).toBeUndefined();
  });
});

describe('the records of a moved reveal, examine and shuffle (#3225)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'revealHand', cards: ['Data', 'Worf'] }, 'Revealed the hand: Data and Worf'],
    [{ step: 'revealHand', cards: [] }, 'Revealed an empty hand'],
    [{ step: 'revealHand', cards: ['Data'], toDeckTop: ['Data'] }, 'Put Data on the top of the draw deck'],
    [{ step: 'revealTop', cards: ['Kurn'] }, 'Revealed the top of the draw deck: Kurn'],
    [{ step: 'revealTop', cards: [] }, 'Revealed no card: the draw deck is empty'],
    [
      { step: 'revealTop', cards: ['Kurn', 'Data'], byCostOf: 'Invented Event', taken: ['Kurn'] },
      'Revealed the top of the draw deck for the cost of Invented Event: Kurn and Data, took Kurn into hand',
    ],
    [{ step: 'revealTop', cards: ['Kurn'], discarded: [] }, 'Revealed the top of the draw deck: Kurn, discarded none'],
    [
      { step: 'revealDilemmas', cards: ['Invented Wall'], removed: ['Invented Wall'] },
      "Revealed Invented Wall, removed Invented Wall from the game, shuffled the bot's dilemma pile",
    ],
    [{ step: 'revealDilemmas', cards: ['Invented Wall'], removed: [], inPlace: true }, "Left it on top of the bot's dilemma pile"],
    [
      { step: 'revealDilemmas', cards: ['Invented Wall', 'Invented Pit'], removed: [], beneath: ['Invented Wall'], mission: 'Moab IV' },
      'Placed Invented Wall beneath Moab IV',
    ],
    [{ step: 'examine', taken: ['Data'], bottom: 2 }, 'Took Data, placed 2 on the bottom'],
    [{ step: 'examine', taken: [], bottom: 0, top: 2 }, 'Examined 2 cards, put 2 back on top'],
    [{ step: 'examine', taken: [], top: 1, bottom: 2, dilemmaPile: 'bottom' }, 'Examined the bottom 3 cards of the dilemma pile'],
    [{ step: 'examine', taken: ['Kurn'], bottom: 0, top: 2, shuffledIn: true }, 'Examined 3 cards, took Kurn into hand'],
    [{ step: 'examine', taken: [], bottom: 0, top: 4, andBottom: true }, 'Examined 4 cards of the top and the bottom of the draw deck'],
    [{ step: 'examine', taken: ['Kurn'], bottom: 1, revealed: ['Kurn', 'Data'] }, 'Revealed Kurn and Data'],
    [{ step: 'examineUnchosen', count: 2 }, 'Examined 2 unchosen dilemmas'],
    [{ step: 'examineUnchosen', count: 1 }, 'Examined the unchosen dilemma'],
    [{ step: 'examineStack', count: 3 }, 'Examined the dilemma stack (3 dilemmas)'],
    [{ step: 'shuffle', hand: 3 }, 'Shuffled 3 cards of the hand into the draw deck'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it.each([
    { step: 'revealHand' },
    { step: 'revealHand', cards: ['Data'], toDeckTop: 'Data' },
    { step: 'revealTop', cards: ['Kurn'], byCostOf: 3 },
    { step: 'revealDilemmas', cards: ['Invented Wall'] },
    { step: 'revealDilemmas', cards: ['Invented Wall'], removed: ['Invented Pit'] },
    { step: 'revealDilemmas', cards: ['Invented Wall'], removed: [], beneath: [], inPlace: true },
    { step: 'examine', taken: [], bottom: -1 },
    { step: 'examine', taken: [], bottom: 0, dilemmaPile: 'middle' },
    { step: 'examineUnchosen', count: -1 },
    { step: 'examineStack', count: 1.5 },
    { step: 'shuffle', hand: 'two' },
    { step: 'shuffle', hand: -1 },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    expect(recordStepName(examineReplace(3, 'topOrdered'))).toBe('examine');
    expect(recordStepName(examineCards({ kind: 'dilemmaStack' }))).toBe('examineStack');
    expect(recordStepName(examineCards({ kind: 'unchosenDilemmas' }))).toBe('examineUnchosen');
    expect(recordStepName(revealCards({ kind: 'hand' }))).toBe('revealHand');
    expect(recordStepName(revealCards({ kind: 'drawDeckTop', count: 1 }))).toBe('revealTop');
    expect(recordStepName(revealCards({ kind: 'dilemmaPileTop', count: 2 }))).toBe('revealDilemmas');
    expect(recordStepName(shuffle())).toBe('shuffle');
    expect(recordStepName(shuffleHandIntoDeck())).toBe('shuffle');
  });

  // An examine of the draw deck leads its stage (#3238's review): a stage that holds one after another instruction is
  // refused whole, as `runStage` refused it before the move.
  it('refuses an examine of the draw deck that does not lead its stage', () => {
    const run = (steps: Instruction[]) => {
      const stage = { index: 0, lead: steps[0], steps, may: false };
      const subject = { kind: 'trigger', pending: { entry: 0, name: 'src', target: { source: 'src', index: 0 }, stage }, stage };
      return runStage(initialGameState(initialTableState), subject as unknown as Parameters<typeof runStage>[1], { take: [], top: [] });
    };
    const step = examineReplace(1, 'topOrdered');
    expect(run([step])).not.toBeNull();
    expect(run([draw(1)])).not.toBeNull();
    expect(run([draw(1), step])).toBeNull();
  });
});

describe('the roll of a moved shuffle (#3225)', () => {
  const card = (id: string): CardInstance => ({ id, card: { name: id } as CardInstance['card'] }) as CardInstance;
  const table: TableState = {
    ...initialTableState,
    drawDeck: ['d1', 'd2', 'd3'].map(card),
    hand: ['h1'].map(card),
    dilemmaPile: ['p1', 'p2'].map(card),
  };
  const action = { type: 'effectStep' as const };

  it('rolls the draw deck with the cards that join it and without those that leave it, and goes on', () => {
    const rolled = stageRolls([shuffleHandIntoDeck(), returnRandomPresent()], table, action);
    expect(rolled.ends).toBe(false);
    expect([...rolled.action!.order!].sort()).toEqual(['d1', 'd2', 'd3', 'h1']);
    expect(typeof rolled.action!.roll).toBe('number');
    const taken = stageRollOf([examineReplace(3, 'topOrdered'), shuffle()], table, { ...action, take: ['d2'] });
    expect([...taken!.order!].sort()).toEqual(['d1', 'd3']);
  });

  it('rolls the dilemma pile, which ends the rolls', () => {
    const rolled = stageRolls([shuffleDilemmaPile(), returnRandomPresent()], table, action);
    expect(rolled.ends).toBe(true);
    expect([...rolled.action!.order!].sort()).toEqual(['p1', 'p2']);
    expect(rolled.action!.roll).toBeUndefined();
  });

  it('keeps the order an action holds', () => {
    expect(stageRollOf([shuffle()], table, { ...action, order: ['d3', 'd1', 'd2'] })).toBeUndefined();
    expect(stageRollOf([shuffleDilemmaPile()], table, { ...action, order: ['p2', 'p1'] })).toBeUndefined();
  });
});

describe('the records of a moved combat, join and preventEngagement (#3226)', () => {
  const begin: EffectStepRecord = {
    step: 'combat',
    missionIndex: 0,
    mission: 'Invented Nebula',
    involved: ['ac'],
    cards: ['Invented Officer'],
  };
  const engagement: EffectStepRecord = {
    step: 'combat',
    missionIndex: 0,
    mission: 'Invented Nebula',
    ship: 'Invented Ship',
    involved: ['ac', 'as'],
    cards: ['Invented Officer', 'Invented Medic'],
    ships: ['k1'],
    weapons: 1,
  };

  it.each<[EffectStepRecord, string]>([
    [begin, 'Began combat at Invented Nebula, involving Invented Officer'],
    [
      { ...begin, ship: 'Invented Ship', compare: 'cost' },
      'Began combat at Invented Nebula with the crew of Invented Ship, involving Invented Officer',
    ],
    [engagement, 'Began an engagement at Invented Nebula with Invented Ship (Weapons +1), involving Invented Officer and Invented Medic'],
    [{ step: 'combatResult', missionIndex: 0, total: 12, opponent: 9, result: 'won' }, 'Won the combat, 12 to 9'],
    [
      { step: 'combatResult', missionIndex: 0, total: 11, opponent: 9, result: 'won', added: 6, byHand: 'kill one' },
      'Won the combat, 11 to 9 (6 added to the total): by hand, kill one',
    ],
    [
      { step: 'combatResult', engagement: true, missionIndex: 0, total: 7, opponent: 7, result: 'tied' },
      'Tied the engagement, 7 to 7: no winner',
    ],
    [
      { step: 'combatResult', engagement: true, missionIndex: 0, total: 9, opponent: 0, result: 'prevented', by: 'Invented Guard' },
      'Invented Guard prevented the engagement',
    ],
    [
      { step: 'combatResult', missionIndex: 0, total: 9, opponent: 3, result: 'prevented', returned: ['Invented Officer'] },
      'The opponent prevented the combat, 9 to 3: no winner; returned Invented Officer to hand',
    ],
    [{ step: 'combatEnd', missionIndex: 0, cards: ['Invented Officer'] }, 'Combat ended: stopped Invented Officer'],
    [{ step: 'combatEnd', engagement: true, missionIndex: 0, cards: [] }, 'Engagement ended: stopped no one'],
    [
      { step: 'join', missionIndex: 0, mission: 'Invented Nebula', ship: 'Invented Ship', cards: ['Invented Officer'] },
      'Invented Ship joined the engagement at Invented Nebula, with Invented Officer aboard',
    ],
    [
      { step: 'join', missionIndex: 0, mission: 'Invented Nebula', ship: 'Invented Ship', cards: [] },
      'Invented Ship joined the engagement at Invented Nebula',
    ],
    [{ step: 'preventEngagement', missionIndex: 0, mission: 'Invented Nebula' }, 'Prevented the engagement at Invented Nebula'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it.each([
    { ...begin, missionIndex: -1 },
    { ...begin, involved: [1] },
    { ...begin, compare: 'strength' },
    { ...engagement, weapons: 'one' },
    { step: 'combatResult', missionIndex: 0, total: 1, opponent: 0, result: 'draw' },
    { step: 'combatResult', missionIndex: 0, total: -1, opponent: 0, result: 'won' },
    { step: 'combatResult', engagement: false, missionIndex: 0, total: 1, opponent: 0, result: 'won' },
    { step: 'combatEnd', missionIndex: 0, cards: [1] },
    { step: 'join', missionIndex: 0, mission: 'Invented Nebula', ship: 'Invented Ship', cards: [1] },
    { step: 'join', missionIndex: 0, mission: 'Invented Nebula', cards: [] },
    { step: 'preventEngagement', missionIndex: -1, mission: 'Invented Nebula' },
    { step: 'preventEngagement', missionIndex: 0 },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    const combat = beginCombat('personnel', [], []);
    expect(recordStepName(combat)).toBe('combat');
    expect(recordStepName({ ...combat, stage: 'result' } as CombatInstruction)).toBe('combatResult');
    expect(recordStepName({ ...combat, stage: 'end' } as CombatInstruction)).toBe('combatEnd');
    expect(recordStepName(beginEngagement('ship', [], []))).toBe('combat');
    expect(recordStepName(joinEngagement('another'))).toBe('join');
    expect(recordStepName(preventEngagement())).toBe('preventEngagement');
  });

  // Each of the three leads its stage, as it did below the guard of `runStage` before the move: a stage that holds one
  // after another instruction is refused whole. The table has an engagement in progress in the order, with a second
  // staffed ship at its mission, so each runs as the lead.
  const person = (id: string, icons: string): CardInstance => ({
    id,
    card: {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation: 'klingon',
      icons,
      strength: '5',
    } as CardInstance['card'],
    face: 'up',
  });
  const ship = (id: string): CardInstance => ({
    id,
    card: {
      type: 'ship',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      staff: '[Cmd][Stf]',
      affiliation: 'klingon',
      weapons: '6',
    } as CardInstance['card'],
    face: 'up',
    crew: [person(`${id}c`, '[Cmd]'), person(`${id}s`, '[Stf]')],
  });
  const inProgress = {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0
          ? ({ id: 'm0', card: { type: 'mission', name: 'invented nebula', originalName: 'Invented Nebula' }, face: 'up' } as CardInstance)
          : null,
      ships: i === 0 ? [ship('k1'), ship('k2')] : [],
      awayTeam: [],
      underMission: [],
    })),
    effect: { order: { steps: [{ ...engagement, involved: ['k1c', 'k1s'] }] } },
  } as unknown as TableState;

  it.each<[string, Instruction, Record<string, unknown>]>([
    ['combat', { ...beginCombat('personnel', [], []), stage: 'end' } as CombatInstruction, {}],
    ['join', joinEngagement('another'), { shipId: 'k2' }],
    ['preventEngagement', preventEngagement(), {}],
  ])('refuses a %s that does not lead its stage', (_, step, input) => {
    const run = (steps: Instruction[]) => {
      const stage = { index: 0, lead: steps[0], steps, may: false };
      const pending = { entry: 0, name: 'src', target: { source: 'src', index: 0 }, stage, steps: [begin] };
      const subject = { kind: 'trigger', pending, stage };
      return runStage(initialGameState(inProgress), subject as unknown as Parameters<typeof runStage>[1], input);
    };
    expect(run([step])).not.toBeNull();
    expect(run([draw(1)])).not.toBeNull();
    expect(run([draw(1), step])).toBeNull();
  });
});

describe('the records of the moved small kinds (#3227)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'flipMission', mission: 'Meridian', flipped: true }, 'Flipped Meridian to its back'],
    [{ step: 'flipMission', mission: 'Meridian', flipped: false }, 'Flipped Meridian to its front'],
    [
      { step: 'beginSegment', segment: 'discard', handLimit: 'any' },
      'Began the Discard Excess Cards segment, keeping any number of cards in hand',
    ],
    [{ step: 'beginSegment', segment: 'discard' }, 'Began the Discard Excess Cards segment'],
    [{ step: 'flipPile', count: 4 }, 'Flipped the dilemma pile over (4 cards)'],
    [{ step: 'restoreRange', ships: ['Invented Cruiser'] }, 'Restored the Range Invented Cruiser used this turn'],
    [{ step: 'restoreRange', ships: [] }, 'Restored no Range: no ship used any this turn'],
    [
      { step: 'endAttempt', mission: 'Moab IV', returned: ['Invented Wall'] },
      'Ended the mission attempt at Moab IV, returning Invented Wall to the dilemma pile',
    ],
    [{ step: 'endAttempt', mission: 'Moab IV', returned: [] }, 'Ended the mission attempt at Moab IV'],
    [{ step: 'endAttempt', returned: [] }, 'Ended no mission attempt'],
    [
      { step: 'unrevealedDilemma', to: 'overcome', card: 'Invented Wall', mission: 'Moab IV' },
      'Prevented and overcame Invented Wall before it was revealed; it goes under Moab IV',
    ],
    [{ step: 'unrevealedDilemma', to: 'stackBottom' }, 'Placed the dilemma about to be revealed on the bottom of the dilemma stack'],
    [{ step: 'unrevealedDilemma', to: 'shuffleStack' }, 'Shuffled and replaced the dilemma stack'],
    [{ step: 'unrevealedDilemma' }, 'Found no dilemma about to be revealed'],
    [{ step: 'attemptChange' }, 'Changed no attempt'],
    [{ step: 'attemptChange', drawChange: -1 }, 'Draw −1'],
    [{ step: 'attemptChange', spendChange: 1 }, 'Spend +1'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it('writes no clause of its own for a change of the attempt', () => {
    expect(text({ step: 'attemptChange', drawChange: -1 }).toLowerCase()).not.toContain('changed no attempt');
  });

  it.each([
    { step: 'flipMission', mission: '', flipped: true },
    { step: 'flipMission', mission: 'Meridian' },
    { step: 'beginSegment', segment: 'orders' },
    { step: 'beginSegment', segment: 'discard', handLimit: 9 },
    { step: 'flipPile', count: -1 },
    { step: 'restoreRange', ships: 'Invented Cruiser' },
    { step: 'endAttempt', mission: 'Moab IV' },
    { step: 'endAttempt', mission: 3, returned: [] },
    { step: 'unrevealedDilemma', to: 'overcome' },
    { step: 'unrevealedDilemma', to: 'stackBottom', card: 'Invented Wall' },
    { step: 'unrevealedDilemma', to: 'elsewhere' },
    { step: 'attemptChange', drawChange: 0.5 },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    const restore: RestoreRangeInstruction = { kind: 'restoreRange', of: { kind: 'eventInvolved' } };
    expect(recordStepName(flipThisMission())).toBe('flipMission');
    expect(recordStepName(beginDiscardKeepingAnyHand())).toBe('beginSegment');
    expect(recordStepName(flipDilemmaPile())).toBe('flipPile');
    expect(recordStepName(restore)).toBe('restoreRange');
    expect(recordStepName(endAttemptReturningStack())).toBe('endAttempt');
    expect(recordStepName(preventAndOvercomeUnrevealed())).toBe('unrevealedDilemma');
    expect(recordStepName(unrevealedToStackBottom())).toBe('unrevealedDilemma');
    expect(recordStepName(shuffleAndReplaceStack())).toBe('unrevealedDilemma');
    const [upTo, perDrawLost] = drawToSpend(3);
    expect(recordStepName(changeDraw(-1))).toBe('attemptChange');
    expect(recordStepName(upTo)).toBe('attemptChange');
    expect(recordStepName(changeSpend(1))).toBe('attemptChange');
    expect(recordStepName(perDrawLost)).toBe('attemptChange');
    expect(recordStepName(maySpendIfCommands(1, []))).toBe('attemptChange');
  });

  // Each of the four leads its stage, as it did below the guard of `runStage` before the move: a stage that holds one
  // after another instruction is refused whole.
  it.each<[string, Instruction]>([
    ['beginSegment', beginDiscardKeepingAnyHand()],
    ['flipPile', flipDilemmaPile()],
    ['endAttempt', endAttemptReturningStack()],
    ['unrevealedDilemma', unrevealedToStackBottom()],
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

describe('the records of a moved playAsIfInHand, nameCard, removeDamage, chooseValue and take (#3228)', () => {
  it.each<[EffectStepRecord, string]>([
    [
      { step: 'playAsIfInHand', cards: ['Worf', 'Kurn'], ids: ['a', 'b'], upTo: 2, testText: 'Klingon personnel' },
      'may play up to 2 Klingon personnel from the discard pile as if in hand: Worf and Kurn',
    ],
    [{ step: 'playAsIfInHand', cards: [], ids: [], upTo: 1, testText: 'Artifact' }, 'has no Artifact in the discard pile to play'],
    [{ step: 'name', named: 'Invented Dilemma' }, 'named Invented Dilemma'],
    [
      { step: 'removeDamage', card: 'Invented Damage', ship: 'Invented Ship', to: 'dilemmaPile' },
      'removed Invented Damage from Invented Ship to the bottom of the dilemma pile',
    ],
    [
      { step: 'removeDamage', card: 'Invented Damage', ship: 'Invented Ship', to: 'removed' },
      'removed Invented Damage from Invented Ship from the game',
    ],
    [{ step: 'removeDamage', from: 'one of your ships' }, 'removed no Damage card from one of your ships'],
    [{ step: 'removeDamage', ship: 'Invented Ship' }, 'found no Damage card on Invented Ship'],
    [{ step: 'removeDamage' }, 'removed no Damage card (not aboard a ship)'],
    [{ step: 'choose', skill: 'Medical' }, 'chose Medical'],
    [{ step: 'choose', skill: 'Medical', forOpponent: true }, 'named Medical for the opponent'],
    [{ step: 'affiliation', card: 'Invented Observer', affiliation: 'bajoran' }, 'Invented Observer became Bajoran'],
    [{ step: 'affiliation', card: 'Invented Observer' }, 'Invented Observer became no other affiliation'],
    [{ step: 'fromDiscard', cards: ['Invented Card'], to: 'hand' }, 'took Invented Card from the discard pile into hand'],
    [
      { step: 'fromDiscard', cards: [], to: 'hand', prevented: { by: 'Invented Prevent', cards: ['Invented Card'] } },
      'took no card from the discard pile into hand, Invented Prevent prevented the take of Invented Card and placed it on the bottom of the draw deck',
    ],
    [
      { step: 'fromDiscard', cards: ['Invented Card'], fromBotBrig: ['Invented Card'] },
      "took Invented Card from the opponent's brig into hand",
    ],
    // The shapes a place (`to: 'attempt'`, `fromShip`) and an exchange (`fromDeck`) write.
    [
      { step: 'fromDiscard', cards: ['Invented Crew'], to: 'attempt', fromShip: 'Invented Ship' },
      'placed Invented Crew from Invented Ship in the mission attempt',
    ],
    [
      { step: 'fromDiscard', cards: ['Invented A'], fromDeck: ['Invented B'] },
      'exchanged Invented A of the discard pile with Invented B of the draw deck',
    ],
  ])('loads %j and reads it as before', (record, expected) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record)).toBe(expected);
  });

  it.each([
    { step: 'playAsIfInHand', cards: ['Worf'], ids: [], upTo: 1, testText: 'Klingon personnel' },
    { step: 'name', named: '' },
    { step: 'removeDamage', card: 'Invented Damage', ship: 'Invented Ship', to: 'hand' },
    { step: 'removeDamage', from: 'one of your ships', card: 'Invented Damage' },
    { step: 'choose', skill: '' },
    { step: 'affiliation', card: '' },
    { step: 'fromDiscard', cards: 'Invented Card' },
    { step: 'fromDiscard', cards: [], prevented: { by: 1, cards: [] } },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    expect(recordStepName(playFromDiscardAsIfInHand(2, 'Klingon personnel', []))).toBe('playAsIfInHand');
    expect(recordStepName(nameCard({ kind: 'dilemma' }))).toBe('name');
    expect(recordStepName(removeDamage())).toBe('removeDamage');
    expect(recordStepName(chooseSkill([]))).toBe('choose');
    expect(recordStepName(chooseAffiliation(3))).toBe('affiliation');
    expect(recordStepName(fromDiscardToHand(1, 'card', []))).toBe('fromDiscard');
  });

  // Each of the five leads its stage, as it did below the guard of `runStage` before the move: a stage that holds one
  // after another instruction is refused whole.
  it.each<[string, Instruction, 'order' | 'trigger', Record<string, unknown>]>([
    ['playAsIfInHand', playFromDiscardAsIfInHand(1, 'Artifact', []), 'trigger', {}],
    ['nameCard', nameCard({ kind: 'dilemma' }), 'trigger', { name: 'Invented Dilemma' }],
    ['removeDamage', removeDamage(), 'trigger', { ids: [] }],
    ['chooseValue', chooseAffiliation(3), 'order', {}],
    ['take', fromDiscardToHand(1, 'card', []), 'trigger', { ids: [] }],
  ])('refuses a %s that does not lead its stage', (_, step, kind, input) => {
    const run = (steps: Instruction[]) => {
      const stage = { index: 0, lead: steps[0], steps, may: false };
      const pending =
        kind === 'order'
          ? { entry: 0, id: 'src', name: 'src', stage, steps: [] }
          : { entry: 0, name: 'src', target: { source: 'src', index: 0 }, stage };
      const subject = { kind, pending, stage };
      return runStage(initialGameState(initialTableState), subject as unknown as Parameters<typeof runStage>[1], input);
    };
    expect(run([step])).not.toBeNull();
    expect(run([draw(1)])).not.toBeNull();
    expect(run([draw(1), step])).toBeNull();
  });
});

describe('the records of a moved chooseOne, searchDilemmaPile and takeNamedDilemmas (#3239)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'option', option: 1, text: 'draw three cards' }, 'chose to draw three cards'],
    [
      { step: 'option', option: 0, text: 'examine the dilemma pile', stopped: ['Invented Officer'] },
      'chose to examine the dilemma pile, stopped Invented Officer',
    ],
    [
      { step: 'option', option: 0, text: 'keep this personnel', revealed: ['Invented A', 'Invented B'] },
      'chose to keep this personnel, revealed Invented A and Invented B from the hand',
    ],
    [{ step: 'option', option: 1, text: 'kill this personnel', killed: ['Invented C'] }, 'chose to kill this personnel, killed Invented C'],
    [
      { step: 'option', option: 0, text: 'remove a ship', removed: ['Invented Ship'] },
      'chose to remove a ship, removed Invented Ship from the game',
    ],
    [
      { step: 'searchDilemmas', card: 'Invented Dilemma' },
      'chose Invented Dilemma, shuffled the dilemma pile, placed Invented Dilemma on top',
    ],
    [
      { step: 'searchDilemmas', card: 'Invented Dilemma', toStack: true },
      'chose Invented Dilemma, shuffled the dilemma pile, placed Invented Dilemma on top of the dilemma stack',
    ],
    [{ step: 'searchDilemmas' }, 'found no dilemma, shuffled the dilemma pile'],
    [
      { step: 'takeDilemmas', named: 'Invented Dilemma', cards: ['Invented Dilemma'], mission: 'Invented Mission' },
      "named Invented Dilemma, placed Invented Dilemma beneath Invented Mission, shuffled the bot's dilemma pile",
    ],
    [
      { step: 'takeDilemmas', named: 'Invented Dilemma', cards: [] },
      "named Invented Dilemma, took no copy, shuffled the bot's dilemma pile",
    ],
    [
      { step: 'takeDilemmas', named: 'Invented Dilemma', cards: ['Invented Dilemma'], removed: true },
      "named Invented Dilemma, removed Invented Dilemma from the game, shuffled the bot's dilemma pile",
    ],
    [
      {
        step: 'takeDilemmas',
        named: 'Invented Dilemma',
        cards: ['Invented Dilemma', 'Invented Dilemma'],
        removed: true,
        revealed: 2,
        points: -5,
      },
      "named Invented Dilemma, revealed 2 copies in the bot's dilemma pile, removed Invented Dilemma and Invented Dilemma from the game, lost 5 points, shuffled the bot's dilemma pile",
    ],
    [
      { step: 'takeDilemmas', named: 'Invented Dilemma', cards: [], removed: true, revealed: 1 },
      "named Invented Dilemma, revealed 1 copy in the bot's dilemma pile, removed no copy, shuffled the bot's dilemma pile",
    ],
  ])('loads %j and reads it as before', (record, expected) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record)).toBe(expected);
  });

  it.each([
    { step: 'option', option: -1, text: 'draw three cards' },
    { step: 'option', option: 0, text: '' },
    { step: 'option', option: 0, text: 'stop one', stopped: 'Invented Officer' },
    { step: 'searchDilemmas', card: '' },
    { step: 'searchDilemmas', toStack: false },
    { step: 'takeDilemmas', named: '', cards: [] },
    { step: 'takeDilemmas', named: 'Invented Dilemma', cards: ['Invented Dilemma'] },
    { step: 'takeDilemmas', named: 'Invented Dilemma', cards: ['A', 'B'], removed: true },
    { step: 'takeDilemmas', named: 'Invented Dilemma', cards: [], removed: true, revealed: 1, points: 2 },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    expect(recordStepName(chooseOne({ text: 'draw a card', steps: [draw(1)] }))).toBe('option');
    expect(recordStepName(searchDilemmaPile())).toBe('searchDilemmas');
    expect(recordStepName(takeNamedDilemmas())).toBe('takeDilemmas');
  });

  // Each of the three leads its stage, as it did below the guard of `runStage` before the move.
  it.each<[string, Instruction, 'order' | 'trigger', Record<string, unknown>]>([
    ['chooseOne', chooseOne({ text: 'draw a card', steps: [draw(1)] }), 'order', { option: 0 }],
    ['searchDilemmaPile', searchDilemmaPile(), 'order', { ids: [] }],
    ['takeNamedDilemmas', takeNamedDilemmas({ removeOne: true }), 'trigger', { name: 'Invented Dilemma' }],
  ])('refuses a %s that does not lead its stage', (_, step, kind, input) => {
    const run = (steps: Instruction[]) => {
      const stage = { index: 0, lead: steps[0], steps, may: false };
      const pending =
        kind === 'order'
          ? { entry: 0, id: 'src', name: 'src', stage, steps: [] }
          : { entry: 0, name: 'src', target: { source: 'src', index: 0 }, stage };
      const subject = { kind, pending, stage };
      return runStage(initialGameState(initialTableState), subject as unknown as Parameters<typeof runStage>[1], input);
    };
    expect(run([step])).not.toBeNull();
    expect(run([draw(1), step])).toBeNull();
  });

  describe('the rolls', () => {
    const card = (id: string, name = id): CardInstance => ({ id, card: { name } as CardInstance['card'] }) as CardInstance;
    const table: TableState = { ...initialTableState, dilemmaPile: [card('p1'), card('p2', 'Invented Dilemma'), card('p3')] };
    const action = { type: 'effectStep' as const };

    it('rolls the dilemma pile less the chosen dilemma of a search, which ends the rolls', () => {
      const rolled = stageRolls([searchDilemmaPile()], table, { ...action, ids: ['p2'] });
      expect(rolled.ends).toBe(true);
      expect([...rolled.action!.order!].sort()).toEqual(['p1', 'p3']);
    });

    it('rolls the dilemma pile less the copy a take of a name removes, which ends the rolls', () => {
      const rolled = stageRolls([takeNamedDilemmas({ removeOne: true })], table, { ...action, name: 'Invented Dilemma' });
      expect(rolled.ends).toBe(true);
      expect([...rolled.action!.order!].sort()).toEqual(['p1', 'p3']);
    });

    it('keeps the order an action holds', () => {
      expect(stageRollOf([searchDilemmaPile()], table, { ...action, order: ['p3', 'p1', 'p2'] })).toBeUndefined();
      expect(stageRollOf([takeNamedDilemmas()], table, { ...action, name: 'Invented Dilemma', order: ['p3', 'p1', 'p2'] })).toBeUndefined();
    });
  });
});

describe('the records of a moved modify and download (#3229)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'modify', cards: ['Invented Ship'], changes: { range: 2 } }, 'made Invented Ship Range +2'],
    [
      { step: 'modify', cards: ['Invented A'], changes: {}, skills: ['Medical', 'Medical'], from: 'Invented B' },
      'made Invented A gain Medical and Medical from Invented B',
    ],
    [
      { step: 'modify', cards: [], changes: { strength: 5 }, total: true, from: 'Invented B' },
      'added 5 Strength of Invented B to the total of the combat',
    ],
    [
      { step: 'modify', cards: ['Invented Mission'], changes: {}, requirementAttributes: -3 },
      'reduced each attribute requirement of Invented Mission by 3',
    ],
    [{ step: 'download', cards: ['Invented Card'] }, 'downloaded Invented Card, shuffled the draw deck'],
    [{ step: 'download', cards: [] }, 'downloaded no card, shuffled the draw deck'],
    [
      { step: 'download', cards: ['Invented Card'], placed: 'aboard Invented Ship', shipId: 'card-1' },
      'downloaded Invented Card, shuffled the draw deck, placed it aboard Invented Ship',
    ],
    [{ step: 'download', cards: ['Invented Card'], copyOf: 'Invented Personnel' }, 'downloaded Invented Personnel, shuffled the draw deck'],
    [
      { step: 'download', cards: ['Invented A', 'Invented B'], placed: 'in the core', discarded: 'Invented B' },
      'downloaded Invented A and Invented B, shuffled the draw deck, placed Invented A in the core, discarded Invented B',
    ],
    [
      {
        step: 'download',
        cards: ['Invented A', 'Invented B'],
        placeEach: ['beneath Invented Mission', 'into the hand'],
        forOpponent: true,
      },
      'downloaded Invented A and Invented B, shuffled the draw deck, selected for the opponent, placed Invented A beneath Invented Mission, placed Invented B into the hand',
    ],
  ])('loads %j and reads it as before', (record, expected) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record)).toBe(expected);
  });

  it('reads a download as shuffled unless the stage says that it did not shuffle', () => {
    const record: EffectStepRecord = { step: 'download', cards: ['Invented Card'], shuffled: false };
    expect(isEffectStepRecord(record)).toBe(true);
    expect(text(record)).toBe('downloaded Invented Card');
  });

  it.each([
    { step: 'modify', cards: ['Invented Ship'], changes: { range: null } },
    { step: 'modify', cards: 'Invented Ship', changes: {} },
    { step: 'modify', cards: ['Invented Mission'], changes: {}, requirementAttributes: 0 },
    { step: 'modify', cards: [], changes: { strength: 5 }, total: true, skills: ['Medical'] },
    { step: 'download', cards: 'Invented Card' },
    { step: 'download', cards: ['Invented Card'], shipId: 1 },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it('names the stage of each kind as before', () => {
    expect(recordStepName(addToCombatTotal('strength', { own: 'strength' }, 'add its Strength'))).toBe('modify');
    expect(recordStepName(download(1, 'card', []))).toBe('download');
  });

  // A download leads its stage, as it did below the guard of `runStage` before the move: a stage that holds one after
  // another instruction is refused whole.
  it('refuses a download that does not lead its stage', () => {
    const run = (steps: Instruction[]) => {
      const stage = { index: 0, lead: steps[0], steps, may: false };
      const pending = { entry: 0, name: 'src', target: { source: 'src', index: 0 }, stage };
      const subject = { kind: 'trigger', pending, stage };
      const cards = ['d1', 'd2'].map((id) => ({ id, face: 'down', card: { name: id, type: 'personnel' } }) as unknown as CardInstance);
      const table: TableState = { ...initialTableState, drawDeck: cards };
      return runStage(initialGameState(table), subject as unknown as Parameters<typeof runStage>[1], { ids: ['d2'] });
    };
    const step = download(1, 'personnel', [{ types: ['personnel'] }]);
    expect(run([step])).not.toBeNull();
    expect(run([draw(1)])).not.toBeNull();
    expect(run([draw(1), step])).toBeNull();
  });
});

describe('the roll of a moved download (#3229)', () => {
  const card = (id: string, row: Record<string, unknown> = {}): CardInstance =>
    ({ id, face: 'up', card: { name: id, originalName: id, type: 'personnel', unique: 'n', ...row } }) as unknown as CardInstance;
  const table: TableState = { ...initialTableState, drawDeck: ['d1', 'd2', 'd3'].map((id) => card(id)) };
  const action = { type: 'effectStep' as const };
  const stage = [download(2, 'card', []), shuffle()];

  it('rolls the draw deck less the cards it takes, and goes on', () => {
    const rolled = stageRolls([...stage, returnRandomPresent()], table, { ...action, ids: ['d2'] });
    expect(rolled.ends).toBe(false);
    expect([...rolled.action!.order!].sort()).toEqual(['d1', 'd3']);
    expect(typeof rolled.action!.roll).toBe('number');
  });

  it('keeps the order an action holds, and rolls none for a stage that does not shuffle', () => {
    expect(stageRollOf(stage, table, { ...action, ids: ['d2'], order: ['d3', 'd1'] })).toBeUndefined();
    expect(stageRollOf([download(1, 'card', [])], table, { ...action, ids: ['d2'] })).toBeUndefined();
  });

  it('warns of a second copy aboard a ship, only with the setting of the rules on', () => {
    const row = { name: 'invented one', originalName: 'Invented One', unique: 'y' };
    const ship = { ...card('s1', { type: 'ship' }), crew: [card('c1', row)] } as CardInstance;
    const missions = table.missions.map((m, i) => (i === 0 ? { ...m, ships: [ship] } : m));
    const withCopy: TableState = { ...table, missions, drawDeck: [card('d9', row)] };
    const aboard = { ...action, ids: ['d9'], shipId: 's1' };
    const only = [download(1, 'card', [])];
    expect(stageRollOf(only, withCopy, aboard, undefined, true)?.ruleWarnings).toHaveLength(1);
    expect(stageRollOf(only, withCopy, aboard)).toBeUndefined();
  });

  // The download's roll orders the deck as it is, so a stage that also brings a card into the deck would lose that card.
  it('leads no stage of a card that brings a card into the deck before its shuffle', () => {
    const adds = (s: Instruction) =>
      s.kind === 'take' || s.kind === 'place' || s.kind === 'exchange' || s.kind === 'examine' || (s.kind === 'shuffle' && !!s.withHand);
    const seen = new Set<unknown>();
    let found = 0;
    const bad: Instruction[][] = [];
    const walk = (v: unknown): void => {
      if (!v || typeof v !== 'object' || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v) && v.some((x) => (x as Instruction | null)?.kind === 'download' && 'upTo' in (x as object))) {
        for (const s of stagesOf(v as Instruction[])) {
          if (s.lead.kind !== 'download') continue;
          found += 1;
          if (s.steps.some((x) => x.kind === 'shuffle') && s.steps.some(adds)) bad.push(s.steps);
        }
      }
      Object.values(v).forEach(walk);
    };
    walk(CARD_DEFINITIONS);
    walk(RULE_TRIGGER_ROWS);
    expect(found).toBeGreaterThan(50);
    expect(bad).toEqual([]);
  });
});

describe('the records of a moved exchange (#3230)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'exchange', fromHand: 'Invented A', fromTable: 'Invented B' }, 'exchanged Invented A for Invented B'],
    [
      { step: 'exchange', fromHand: 'Invented A', fromTable: 'Invented B', replaced: true },
      'replaced Invented B with Invented A, Invented B went to the discard pile',
    ],
    [{ step: 'exchangeTop', card: 'Invented A' }, 'put Invented A on top of the draw deck and took the top card into hand'],
    [{ step: 'exchangeTop' }, 'exchanged no card'],
    [
      { step: 'exchangeTop', hand: ['Invented A', 'Invented B'] },
      'shuffled the hand and put Invented A and Invented B on the bottom of the draw deck for as many cards from its bottom',
    ],
    [
      { step: 'exchangeDilemma', card: 'Invented D', took: 'Invented E', mission: 'Invented M' },
      'exchanged Invented D with Invented E from the top of the dilemma pile; Invented E is overcome beneath Invented M',
    ],
    [{ step: 'exchangeDilemma' }, 'exchanged no dilemma'],
    [
      { step: 'exchangeFacedDilemma', card: 'Invented D', took: 'Invented E', mission: 'Invented M' },
      'exchanged Invented D with Invented E from beneath Invented M; Invented D goes beneath it',
    ],
    [
      { step: 'exchangeBeneath', card: 'Invented A', took: 'Invented B', mission: 'Invented M' },
      'exchanged Invented A from beneath Invented M with Invented B from the core; Invented B goes beneath it',
    ],
    [
      { step: 'exchangeBeneath', card: 'Invented A', took: 'Invented B', mission: 'Invented M', from: 'drawDeckTop' },
      'exchanged Invented A from the top of the draw deck with Invented B from beneath Invented M; Invented B goes on top of the draw deck',
    ],
    [
      { step: 'exchangeDiscard', card: 'Invented A', took: 'Invented B', mission: 'Invented M' },
      'exchanged Invented A with Invented B from the discard pile; Invented B joins the attempt at Invented M',
    ],
    [
      { step: 'exchangeDiscard', card: 'Invented A', took: 'Invented B', into: 'hand' },
      'exchanged Invented A from hand with Invented B from the discard pile; Invented B goes into hand',
    ],
    [
      { step: 'exchangeDiscard', card: 'Invented A', took: 'Invented B', mission: 'Invented M', into: 'play', removed: ['Invented A'] },
      'exchanged Invented A with Invented B from the discard pile; Invented B takes that place at Invented M, removed Invented A from the game',
    ],
    [{ step: 'exchangeDiscard', into: 'play' }, 'exchanged no personnel'],
    // `take`'s record, which an exchange of the discard pile with the draw deck writes (#2303).
    [
      { step: 'fromDiscard', cards: ['Invented A'], fromDeck: ['Invented B'] },
      'exchanged Invented A of the discard pile with Invented B of the draw deck',
    ],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it.each([
    { step: 'exchange', fromHand: 'Invented A' },
    { step: 'exchangeBeneath', from: 'hand' },
    { step: 'exchangeDiscard', into: 'hand', removed: ['Invented A'] },
    { step: 'exchangeDiscard', into: 'library' },
    { step: 'exchangeDiscard', card: 'Invented A', took: 'Invented B', into: 'hand', mission: 'Invented M' },
    { step: 'exchangeTop', card: 'Invented A', hand: ['Invented B'] },
    { step: 'exchangeTop', card: '' },
    { step: 'exchangeDilemma', card: 'Invented D' },
    { step: 'exchangeFacedDilemma', took: 'Invented E' },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  // Yelgrun Blunt Negotiator's exchange (#3055), which has no builder.
  const wholeHand: ExchangeInstruction = {
    kind: 'exchange',
    original: { place: { kind: 'hand' }, all: true },
    replacement: { place: { kind: 'drawDeckBottom' } },
  };

  it.each<[Instruction, string]>([
    [exchangeWithPileTop(), 'exchangeDilemma'],
    [exchangeWithDualUnder(), 'exchangeFacedDilemma'],
    [exchangeDiscardWithDeck(3), 'fromDiscard'],
    [exchangeWithTop(), 'exchangeTop'],
    [wholeHand, 'exchangeTop'],
    [exchangePersonnelFromHand({ affiliation: 'vidiian' }), 'exchange'],
    [exchangePresentWithDiscard(), 'exchangeDiscard'],
    [exchangeHandWithDiscard('an Orb', [], 'a personnel', []), 'exchangeDiscard'],
    [exchangeThisWithDiscard('a personnel', []), 'exchangeDiscard'],
    [exchangeTopForBeneath('Invented Mission'), 'exchangeBeneath'],
  ])('names the stage of %j as before', (step, name) => {
    expect(recordStepName(step)).toBe(name);
  });

  const card = (id: string): CardInstance => ({ id, face: 'up', card: { name: id, type: 'personnel' } }) as unknown as CardInstance;
  const table: TableState = { ...initialTableState, hand: [card('h1'), card('h2')], drawDeck: ['d1', 'd2', 'd3'].map(card) };
  const run = (steps: Instruction[], input: Record<string, unknown> = {}) => {
    const stage = { index: 0, lead: steps[0], steps, may: false };
    const pending = { entry: 0, name: 'src', target: { source: 'src', index: 0 }, stage };
    const subject = { kind: 'trigger', pending, stage };
    return runStage(initialGameState(table), subject as unknown as Parameters<typeof runStage>[1], input);
  };

  // A pick is the stage's lead: an exchange with one, after another instruction, refuses the stage, as it did above the
  // guard of `runStage` before the move.
  it('refuses an exchange with a pick that does not lead its stage', () => {
    expect(run([exchangeWithTop()], { handId: 'h1' })).not.toBeNull();
    expect(run([draw(1), exchangeWithTop()], { handId: 'h1' })).toBeNull();
  });

  // An exchange with no pick may follow another instruction, and writes no record then: the lead's record stands.
  it('runs an exchange with no pick after the instruction that leads its stage', () => {
    const ran = run([draw(1), wholeHand]);
    expect(ran?.record.step).toBe('draw');
    // The draw leaves h1, h2 and d1 in the hand and two cards in the deck: the first two of the hand go for those two.
    expect(ran?.table.hand.map((c) => c.id).sort()).toEqual(['d1', 'd2', 'd3']);
    expect(ran?.table.drawDeck.map((c) => c.id)).toEqual(['h1', 'h2']);
  });

  it("rolls the hand's order, which ends the stage's rolls, and keeps the order an action holds", () => {
    const action = { type: 'effectStep' as const };
    const rolled = stageRolls([wholeHand, shuffle()], table, action);
    expect(rolled.ends).toBe(true);
    expect([...rolled.action!.order!].sort()).toEqual(['h1', 'h2']);
    expect(stageRollOf([wholeHand], table, { ...action, order: ['h2', 'h1'] })).toBeUndefined();
    expect(stageRollOf([exchangeWithTop()], table, action)).toBeUndefined();
  });

  it('owns its six record names, and not the fromDiscard it writes', () => {
    for (const name of ['exchange', 'exchangeTop', 'exchangeDilemma', 'exchangeFacedDilemma', 'exchangeBeneath', 'exchangeDiscard'])
      expect(isKnownRecordName(name)).toBe(true);
  });
});

describe('the records of a moved place (#3231)', () => {
  it.each<[EffectStepRecord, string]>([
    [{ step: 'bottom', count: 2 }, 'put 2 cards on the bottom of the draw deck'],
    [{ step: 'bottom', count: 1, top: true }, 'put 1 card on the top of the draw deck'],
    [{ step: 'handOnThis', cards: ['Invented A'], on: 'Invented W' }, 'placed Invented A from hand on Invented W'],
    [{ step: 'handOnThis', cards: [] }, 'placed no card from hand'],
    [{ step: 'atHeadquarters', cards: ['Invented A'], mission: 'Invented M' }, 'placed Invented A from hand at Invented M'],
    [
      { step: 'atHeadquarters', cards: ['Invented A'], ship: 'Invented S', mission: 'Invented M', from: 'play' },
      'placed Invented A from play aboard Invented S at Invented M',
    ],
    [{ step: 'atHeadquarters', cards: [], from: 'brig' }, 'placed no card from the brig'],
    [{ step: 'cardsBeneath', cards: ['Invented A'], mission: 'Invented M' }, 'placed Invented A beneath Invented M'],
    [{ step: 'cardsBeneath', cards: [] }, 'placed no card, with no mission of that title to place it beneath'],
    [{ step: 'fromBotBrig', cards: ['Invented A'], ship: 'Invented S' }, "took Invented A from the opponent's brig aboard Invented S"],
    [{ step: 'fromBotBrig', cards: [] }, "took no one from the opponent's brig"],
    [{ step: 'inPlayOnThis', cards: ['Invented A'], on: 'Invented W' }, 'placed Invented A from play on Invented W'],
    [{ step: 'inPlayToDiscard', cards: ['Invented A'] }, 'placed Invented A in the discard pile'],
    [{ step: 'inPlayToDeck', cards: ['Invented A'] }, 'placed Invented A in the draw deck'],
    [{ step: 'inPlayToDeck', cards: ['Invented A'], bottom: true }, 'placed Invented A on the bottom of the draw deck'],
    [{ step: 'dilemmasBeneath', cards: ['Invented D'], mission: 'Invented M' }, 'placed Invented D beneath Invented M'],
    [{ step: 'dilemmasBeneath', cards: [] }, 'placed no dilemma beneath that mission'],
    [
      { step: 'overcomeToPile', card: 'Invented D', mission: 'Invented M' },
      'placed Invented D from beneath Invented M on the bottom of the dilemma pile, face up',
    ],
    [{ step: 'overcomeToPile' }, 'found no overcome dilemma'],
    [{ step: 'unchosenOnThis', cards: ['Invented D'] }, 'placed Invented D on this event instead of beneath the dilemma pile'],
    [{ step: 'unchosenOnThis', cards: [] }, 'placed no dilemma on this event'],
    [
      { step: 'place', ship: 'Invented S', mission: 'Invented M', eventOnShip: 'Invented E', shipId: 's1' },
      'placed Invented S at Invented M, placed Invented E on Invented S',
    ],
    [{ step: 'place' }, 'placed no ship'],
    [{ step: 'beneath', card: 'Invented E', mission: 'Invented M' }, 'placed Invented E beneath Invented M'],
    [{ step: 'beneath', card: 'Invented E' }, 'kept Invented E where it was, with no mission of that title to place it beneath'],
    [{ step: 'topOnThis', cards: ['Invented A'] }, 'placed Invented A from the top of the draw deck on this card'],
    [{ step: 'topOnThis', cards: [] }, 'placed no card from the draw deck'],
  ])('loads %j and reads it as before', (record, words) => {
    expect(isEffectStepRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(text(record).toLowerCase()).toContain(words.toLowerCase());
  });

  it.each([
    { step: 'bottom', count: -1 },
    { step: 'bottom', count: 1, top: false },
    { step: 'handOnThis', cards: ['Invented A'], on: '' },
    { step: 'atHeadquarters', cards: ['Invented A'], from: 'library' },
    { step: 'cardsBeneath', cards: ['Invented A'], mission: '' },
    { step: 'fromBotBrig', cards: ['Invented A'], ship: 1 },
    { step: 'inPlayOnThis', cards: [1] },
    { step: 'inPlayToDiscard' },
    { step: 'inPlayToDeck', cards: [], bottom: false },
    { step: 'dilemmasBeneath', cards: ['Invented D'], mission: '' },
    { step: 'overcomeToPile', card: 'Invented D' },
    { step: 'unchosenOnThis' },
    { step: 'place', mission: 'Invented M' },
    { step: 'place', ship: 'Invented S', mission: 'Invented M', becomes: '' },
    { step: 'beneath', card: '' },
    { step: 'topOnThis', cards: 'Invented A' },
  ])('refuses %j', (record) => {
    expect(isEffectStepRecord(record)).toBe(false);
  });

  it.each<[Instruction, string]>([
    [bottomFromHand(1), 'bottom'],
    [fromHandOnThis(1, 'an interrupt', []), 'handOnThis'],
    [overcomeDilemmaToPile(), 'overcomeToPile'],
    [facedDilemmaBeneathMission(), 'beneath'],
    [unchosenOnThis(1, 'dilemma'), 'unchosenOnThis'],
    [fromBotBrigPerUser(), 'fromBotBrig'],
    [eventInPlayToDeck(), 'fromDiscard'],
    [discardAwayTeamHere(), 'inPlayToDiscard'],
    [topOnThis(1), 'topOnThis'],
    [beneathMission('Invented Mission'), 'beneath'],
    [placeShip('a mission'), 'place'],
  ])('names the stage of %j as before', (step, name) => {
    expect(recordStepName(step)).toBe(name);
  });

  it('owns its fourteen record names', () => {
    for (const name of [
      'beneath',
      'overcomeToPile',
      'topOnThis',
      'handOnThis',
      'unchosenOnThis',
      'fromBotBrig',
      'place',
      'bottom',
      'atHeadquarters',
      'inPlayOnThis',
      'inPlayToDiscard',
      'inPlayToDeck',
      'dilemmasBeneath',
      'cardsBeneath',
    ])
      expect(isKnownRecordName(name)).toBe(true);
  });
});

describe('a kind the code does not know (#3217)', () => {
  it.each(['noSuchStep', 'toString', 'constructor', '__proto__'])('refuses the record name %s', (step) => {
    expect(isKnownRecordName(step)).toBe(false);
    expect(isEffectStepRecord({ step, count: 1 })).toBe(false);
  });

  it('names the stage by its kind and rolls nothing for it', () => {
    const unknown = { kind: 'noSuchKind' } as unknown as Instruction;
    expect(recordStepName(unknown)).toBe('noSuchKind');
    expect(recordStepName(draw(1))).toBe('draw');
    const action = { type: 'effectStep' as const };
    expect(stageRollOf([unknown, draw(1)], initialTableState, action)).toBeUndefined();
  });
});
