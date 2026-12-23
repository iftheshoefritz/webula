// Issue #2671 (part 19a-2 of #2608, a batch of #2361): Indomitable, an interrupt of the hand that answers the end of a
// mission attempt, its fail or its completion.
//
// "c. Active Player shows all requirements needed to complete the mission. If he or she cannot, all of the personnel
// involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails"
// triggers process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16)
//
// Indomitable is a real row of the card data; every other card is invented.
import { attemptWarningsOf } from '../../../app/decks/practice/attemptRules';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const INDOMITABLE = 'Indomitable';
// "To play this interrupt, you must command three [Bor] personnel. When your mission attempt ends, lose 5 points to
// unstop each of your personnel who became stopped during that mission attempt. You cannot attempt that same mission
// again this turn."
const TEXT =
  'When your mission attempt ends, lose 5 points to unstop each of your personnel who became stopped during that mission attempt. You cannot attempt that same mission again this turn.';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, affiliation: string, stopped = false): CardInstance => ({
  ...card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy', affiliation }),
  ...(stopped ? { stopped: true } : {}),
});
const borg = (id: string, stopped = false) => person(id, 'Borg', stopped);
const fed = (id: string, stopped = false) => person(id, 'Federation', stopped);
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string) => card(id, 'mission', { missiontype: 'p', quadrant: 'a' });

// The attempting away team at Rock (slot 0): f0 stopped before the attempt. The three unstopped Borg the play needs
// stand at Far (slot 1): the involved personnel the fail stops cannot count, "You cannot use the game text, attributes,
// icons … of any of your personnel or ships that are stopped" (Glossary › stopped, p. 20).
function table(borgAtFar = 3, extra: Partial<TableState> = {}): TableState {
  const slots: Partial<MissionSlot>[] = [
    { mission: planet('rock'), awayTeam: [fed('f0', true), fed('f1'), fed('f2'), fed('f3')] },
    { mission: planet('far'), awayTeam: Array.from({ length: borgAtFar }, (_, i) => borg(`b${i + 1}`)) },
  ];
  return {
    ...initialTableState,
    segment: 'orders',
    score: 10,
    hand: [real('ind', INDOMITABLE)],
    drawDeck: [card('top', 'event')],
    dilemmaPile: [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const stoppedIds = (game: GameState, slot = 0): string[] => game.table.missions[slot].awayTeam.filter((c) => c.stopped).map((c) => c.id);
const attempt: GameAction = { type: 'startAttempt', missionIndex: 0, personnel: 3, subtract: 0 };
const stop = (...ids: string[]): GameAction => ({ type: 'setStopped', ids, stopped: true });
const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };
const end: GameAction = { type: 'endAttempt' };

// Uses the offer, then runs its stages to the end.
function useIndomitable(game: GameState): GameState {
  const offer = offerOf(game, INDOMITABLE);
  if (!offer) throw new Error('no offer of Indomitable');
  let next = dispatch(game, { type: 'useTrigger', target: offer.target } as GameAction);
  for (let i = 0; i < 5 && pendingTriggerOf(next); i++) next = dispatch(next, { type: 'effectStep' });
  return next;
}

describe('Indomitable (#2671)', () => {
  it('is offered from the hand, as a may, at the fail of an attempt, quoting the card', () => {
    const failed = run(initialGameState(table()), attempt, stop('f1'), end);
    const offer = offerOf(failed, INDOMITABLE)!;
    expect(offer).toBeDefined();
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
    // The fail's event names the personnel stopped during the attempt, those 5.c stopped too, never f0.
    expect(offer.event).toMatchObject({ kind: 'attemptFailed', missionIndex: 0 });
    expect(offer.event.kind === 'attemptFailed' && [...(offer.event.stoppedDuring ?? [])].sort()).toEqual(['f1', 'f2', 'f3']);
  });

  it('is not offered with fewer than three [Bor] personnel', () => {
    expect(offerOf(run(initialGameState(table(2)), attempt, end), INDOMITABLE)).toBeUndefined();
  });

  it('is not offered at a completion outside an attempt', () => {
    expect(offerOf(run(initialGameState(table()), complete), INDOMITABLE)).toBeUndefined();
  });

  it('at a fail, loses 5 points and unstops each personnel stopped during the attempt, and no one stopped before it', () => {
    const failed = run(initialGameState(table()), attempt, stop('f1'), end);
    expect(stoppedIds(failed)).toEqual(['f0', 'f1', 'f2', 'f3']);
    const offer = offerOf(failed, INDOMITABLE)!;
    const used = dispatch(failed, { type: 'useTrigger', target: offer.target } as GameAction);
    expect(used.table.score).toBe(5);
    // "Each": no pick, so the use unstops them at once.
    expect(stoppedIds(used)).toEqual(['f0']);
    const done = useIndomitable(failed);
    expect(stoppedIds(done)).toEqual(['f0']);
    expect(done.table.score).toBe(5);
    expect(done.table.discard.map((c) => c.id)).toContain('ind');
  });

  it('at a completion, unstops each personnel stopped during the attempt, and no one stopped before it', () => {
    const completed = run(initialGameState(table()), attempt, stop('f2'), complete);
    expect(offerOf(completed, INDOMITABLE)?.event).toMatchObject({ kind: 'missionCompleted', stoppedDuring: ['f2'] });
    const done = useIndomitable(completed);
    expect(stoppedIds(done)).toEqual(['f0']);
    expect(done.table.score).toBe(5);
  });

  it('forbids a second attempt at that mission this turn: the attempt warns, and the log says so', () => {
    const done = useIndomitable(run(initialGameState(table()), attempt, end));
    expect(attemptWarningsOf(done.table, { missionIndex: 0, personnel: 3 })).toEqual([
      { rule: 'attempt', title: 'Indomitable', condition: 'You cannot attempt that same mission again this turn.' },
    ]);
    // Another mission is not forbidden.
    expect(attemptWarningsOf(done.table, { missionIndex: 1, personnel: 3 })).toEqual([]);
    const texts = done.log.map((e) => logEntryText(e));
    expect(texts.some((t) => t.includes('rock cannot be attempted again this turn'))).toBe(true);
    // The next turn clears it.
    const next = dispatch(done, { type: 'nextTurn' } as GameAction);
    expect(attemptWarningsOf(next.table, { missionIndex: 0, personnel: 3 })).toEqual([]);
  });

  it('records nothing of the attempt stopped list in an attempt saved before #2671, and gives no offer', () => {
    const started = run(initialGameState(table()), attempt);
    const { stoppedAtStart: _dropped, ...old } = started.table.attempt!;
    const failed = run({ ...started, table: { ...started.table, attempt: old } }, end);
    expect(offerOf(failed, INDOMITABLE)).toBeUndefined();
  });
});
