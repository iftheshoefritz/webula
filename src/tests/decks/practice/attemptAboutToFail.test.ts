// Issue #2196 (part B of #2088): "about to fail", the pending stop of 5.c, Five of Twelve and Archer IV.
//
// "c. Active Player shows all requirements needed to complete the mission. If he or she cannot, all of the personnel
// involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails"
// triggers process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16)
import { attemptDoneFailsWithStop } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { aboutToFailEventOf } from '../../../app/decks/practice/game/events/attemptEnd';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToFailTriggersOf, pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import type { DeckList } from '../../../types';
import { eventMissionIndex, eventSubjects, STEP_OF_EVENT, type GameEvent } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const FIVE = 'Five of Twelve Secondary Adjunct of Trimatrix 942';
const FIVE_FOW = 'Five of Twelve Secondary Adjunct of Trimatrix 942 (FOW)';
const ARCHER = 'Archer IV Survey New World';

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
const person = (id: string, stopped = false): CardInstance => ({
  ...card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy' }),
  ...(stopped ? { stopped: true } : {}),
});
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};

// A solo table: an away team of Ann, Bob (already stopped) and `extra` at `mission` in slot 0, the rock in slot 1.
function soloTable(
  extra: CardInstance[] = [],
  mission: CardInstance = card('pit', 'mission', { missiontype: 'p', quadrant: 'a' }),
): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: [card('d1', 'event'), card('d2', 'event')].map((c) => ({ ...c, face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission : i === 1 ? card('rock', 'mission', { missiontype: 'p', quadrant: 'a' }) : null,
      ships: [],
      awayTeam: i === 0 ? [person('ann'), person('bob', true), ...extra] : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, actions: GameAction[]): GameState =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
const attempting = (extra: CardInstance[] = [], mission?: CardInstance): GameState =>
  run(initialGameState(soloTable(extra, mission)), [{ type: 'startAttempt', missionIndex: 0, personnel: 1 + extra.length, subtract: 0 }]);
const stoppedOf = (game: GameState) => Object.fromEntries(game.table.missions[0].awayTeam.map((c) => [c.id, !!c.stopped]));
const offerOf = (game: GameState, name: string) => aboutToFailTriggersOf(game).find((o) => o.name.startsWith(name));

describe('the aboutToFail event (#2196)', () => {
  it('is at step attempt.aboutToFail, before attempt.failed, about the personnel the stop would stop, at its mission', () => {
    const event: GameEvent = {
      kind: 'aboutToFail',
      missionIndex: 1,
      cards: [{ id: 'ann', name: 'ann' }],
      involved: [{ id: 'ann', name: 'ann' }],
    };
    expect(STEP_OF_EVENT.aboutToFail).toBe('attempt.aboutToFail');
    expect(eventSubjects(event)).toEqual([{ id: 'ann', name: 'ann' }]);
    expect(eventMissionIndex(event)).toBe(1);
  });

  it('holds only while the attempt is failing', () => {
    const game = attempting();
    expect(aboutToFailEventOf(game.table)).toBeNull();
    const failing = gameReducer(game, { type: 'failAttempt' });
    expect(aboutToFailEventOf(failing.table)).toMatchObject({
      kind: 'aboutToFail',
      missionIndex: 0,
      cards: [{ id: 'ann' }],
      involved: [{ id: 'ann' }],
    });
  });
});

describe('Attempt done with no "about to fail" row to answer it (#2196)', () => {
  it('fails at once, in one entry, as before', () => {
    const before = attempting();
    const failed = gameReducer(before, { type: 'endAttempt' });
    expect(failed.table.attempt).toBeUndefined();
    expect(failed.log).toHaveLength(before.log.length + 1);
    expect(failed.log.at(-1)).toMatchObject({ kind: 'attemptEnded', failed: true });
  });
});

describe('Five of Twelve Secondary Adjunct of Trimatrix 942 (#2196)', () => {
  // "When you fail a mission attempt involving this personnel, he is not stopped."
  it('first makes the attempt fail pending, with his prevent offered before the stop', () => {
    const before = attempting([real('five', FIVE)]);
    const failing = gameReducer(before, { type: 'endAttempt' });
    expect(failing.table.attempt?.failing).toEqual({});
    expect(failing.log.at(-1)).toEqual(expect.objectContaining({ kind: 'attemptFailing' }));
    expect(logEntryText(failing.log.at(-1)!)).toBe('About to fail the attempt at pit');
    // Nothing is stopped yet, and the pending stop gives no `stopped` event.
    expect(stoppedOf(failing)).toEqual({ ann: false, bob: true, five: false });
    expect(gameEventsOf(failing.log.at(-1)!, failing.table, failing.log.at(-2))).toEqual([]);
    expect(triggerWindowOf(failing)?.stage).toBe('prevent');
    expect(offerOf(failing, 'Five of Twelve')).toBeDefined();
    // Attempt done waits while the offer stands, and the confirm does not ask again.
    expect(gameReducer(failing, { type: 'endAttempt' })).toBe(failing);
    expect(attemptDoneFailsWithStop(failing.table)).toBe(false);
    // One undo takes the pending fail back.
    expect(gameReducer(failing, { type: 'undo' }).table).toEqual(before.table);
  });

  it('is not stopped by the fail, which stops the others and still involves him', () => {
    const failing = gameReducer(attempting([real('five', FIVE)]), { type: 'endAttempt' });
    const used = gameReducer(failing, { type: 'useTrigger', target: offerOf(failing, 'Five of Twelve')!.target });
    expect(used.table.attempt?.failing).toEqual({ notStopped: ['five'] });
    expect(logEntryText(used.log.at(-1)!)).toMatch(/prevented Five of Twelve.* from being stopped/);
    expect(aboutToFailTriggersOf(used)).toEqual([]);

    const failed = gameReducer(used, { type: 'endAttempt' });
    expect(failed.table.attempt).toBeUndefined();
    expect(stoppedOf(failed)).toEqual({ ann: true, bob: true, five: false });
    expect(failed.table.missions[0].involved).toEqual(['ann', 'five']);
    expect(failed.log.at(-1)).toMatchObject({ kind: 'attemptEnded', failed: true, involvedIds: ['ann', 'five'], stopped: ['ann'] });
    const events = gameEventsOf(failed.log.at(-1)!, failed.table, failed.log.at(-2));
    expect(events.map((e) => e.kind)).toEqual(['attemptFailed', 'stopped']);
    expect(events[1]).toMatchObject({ cards: [{ id: 'ann', name: 'ann' }] });
  });

  it('the FOW printing does the same', () => {
    const failing = gameReducer(attempting([real('five', FIVE_FOW)]), { type: 'endAttempt' });
    const used = gameReducer(failing, { type: 'useTrigger', target: offerOf(failing, 'Five of Twelve')!.target });
    expect(stoppedOf(gameReducer(used, { type: 'endAttempt' })).five).toBe(false);
  });

  it('is not offered when he is not involved', () => {
    const stopped = { ...real('five', FIVE), stopped: true };
    const failed = gameReducer(attempting([stopped]), { type: 'endAttempt' });
    expect(failed.table.attempt).toBeUndefined();
    expect(pendingTriggersOf(failed).some((o) => o.name.startsWith('Five of Twelve'))).toBe(false);
  });

  it('a save of the failing state survives the repair, and a malformed one drops alone', () => {
    const failing = gameReducer(attempting([real('five', FIVE)]), { type: 'endAttempt' });
    const used = gameReducer(failing, { type: 'useTrigger', target: offerOf(failing, 'Five of Twelve')!.target });
    const { table } = used;
    const cards = [...table.drawDeck, ...table.missions.flatMap((m) => [...(m.mission ? [m.mission] : []), ...m.awayTeam])];
    const deck: DeckList = Object.fromEntries(cards.map((c) => [c.id, { count: 1, row: c.card }]));
    const saved = toSavedGame(table, deck, 'builder', undefined, undefined, used.log);
    expect(fromSavedGame(JSON.stringify(saved), deck)!.table.attempt?.failing).toEqual({ notStopped: ['five'] });
    const broken = JSON.parse(JSON.stringify(saved));
    broken.table.attempt.failing = { notStopped: 3 };
    const repaired = fromSavedGame(JSON.stringify(broken), deck)!;
    expect(repaired.table.attempt).toBeDefined();
    expect(repaired.table.attempt?.failing).toBeUndefined();
  });
});

describe('Archer IV Survey New World (#2196)', () => {
  // "When you are about to fail a mission attempt here, randomly select a personnel involved to be placed on the
  // bottom of their owner's deck."
  const archer = () => real('archer', ARCHER);

  it('acts before the stop: one involved personnel at random to the bottom of the draw deck, the same after an undo and a redo', () => {
    const failing = gameReducer(attempting([person('cat')], archer()), { type: 'endAttempt' });
    const offer = offerOf(failing, 'Archer IV')!;
    expect(offer).toBeDefined();
    expect(offer.row.may).toBe(false);
    expect(triggerWindowOf(failing)?.stage).toBe('mandatory');
    expect(gameReducer(failing, { type: 'endAttempt' })).toBe(failing);

    const action = withShuffleOrders(failing.table, { type: 'useTrigger', target: offer.target }, failing.log);
    expect(action).toMatchObject({ ids: [expect.stringMatching(/^(ann|cat)$/)] });
    const picked = (action as { ids: string[] }).ids[0];
    const used = gameReducer(failing, action);
    expect(used.table.drawDeck.at(-1)?.id).toBe(picked);
    expect(used.table.missions[0].awayTeam.some((c) => c.id === picked)).toBe(false);
    expect(logEntryText(used.log.at(-1)!)).toMatch(new RegExp(`placed ${picked} on the bottom of the draw deck`));
    const redone = gameReducer(gameReducer(used, { type: 'undo' }), { type: 'redo' });
    expect(redone.table).toEqual(used.table);

    // Then the fail stops the one left, not the one placed on the deck.
    const failed = gameReducer(used, { type: 'endAttempt' });
    const left = picked === 'ann' ? 'cat' : 'ann';
    expect(failed.table.missions[0].involved).toEqual([left]);
    expect(stoppedOf(failed)[left]).toBe(true);
  });

  it('is not offered for a fail at another mission', () => {
    const table = soloTable([], card('pit', 'mission', { missiontype: 'p', quadrant: 'a' }));
    table.missions[1] = { ...table.missions[1], mission: archer() };
    const game = run(initialGameState(table), [{ type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 }]);
    const failed = gameReducer(game, { type: 'endAttempt' });
    expect(failed.table.attempt).toBeUndefined();
  });

  it('is not offered with no one involved', () => {
    const game = run(attempting([], archer()), [{ type: 'setStopped', ids: ['ann'], stopped: true }]);
    expect(gameReducer(game, { type: 'endAttempt' }).table.attempt).toBeUndefined();
  });
});
