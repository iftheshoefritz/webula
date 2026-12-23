// Issue #2195 (part A of #2088): a failed mission attempt, its stop, the `attemptFailed` event and Raakin.
//
// "c. Active Player shows all requirements needed to complete the mission. If he or she cannot, all of the personnel
// involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails"
// triggers process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16)
// "If you cannot meet the mission's requirements, your mission attempt has failed, and all your remaining personnel in
// that mission attempt are stopped." (Execute Orders › Checking Mission Requirements, p. 12)
import { attemptDoneFailsWithStop } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { eventMissionIndex, eventSubjects, STEP_OF_EVENT, type GameEvent } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RAAKIN = 'Raakin Dominant Augment';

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

// A solo table: an away team of Ann, Bob (already stopped) and `extra` at the rock, a planet mission.
function soloTable(extra: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    dilemmaPile: ['pit', 'wall'].map((id) => ({ ...card(id, 'dilemma', { dilemmatype: 'p' }), face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('rock', 'mission', { missiontype: 'p', quadrant: 'a' }) : null,
      ships: [],
      awayTeam: i === 0 ? [person('ann'), person('bob', true), ...extra] : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, actions: GameAction[]): GameState => actions.reduce((s, a) => gameReducer(s, a), state);
const attempting = (extra: CardInstance[] = []): GameState =>
  run(initialGameState(soloTable(extra)), [{ type: 'startAttempt', missionIndex: 0, personnel: 1 + extra.length, subtract: 0 }]);
const lastEvents = (game: GameState): GameEvent[] => gameEventsOf(game.log[game.log.length - 1], game.table, game.log[game.log.length - 2]);
const awayTeam = (game: GameState) => game.table.missions[0].awayTeam.map((c) => [c.id, !!c.stopped]);

describe('the attemptFailed event (#2195)', () => {
  it('is at step attempt.failed, about the personnel involved, at its mission', () => {
    const event: GameEvent = { kind: 'attemptFailed', missionIndex: 2, involved: [{ id: 'ann', name: 'ann' }] };
    expect(STEP_OF_EVENT.attemptFailed).toBe('attempt.failed');
    expect(eventSubjects(event)).toEqual([{ id: 'ann', name: 'ann' }]);
    expect(eventMissionIndex(event)).toBe(2);
  });
});

describe('Attempt done on a mission that is not completed fails the attempt (5.c, #2195)', () => {
  it('stops the remaining personnel and records them involved, in one log entry that one undo takes back', () => {
    const before = attempting();
    const failed = gameReducer(before, { type: 'endAttempt' });
    expect(failed.table.attempt).toBeUndefined();
    expect(awayTeam(failed)).toEqual([
      ['ann', true],
      ['bob', true],
    ]);
    // `involved` is taken before the stop: Ann, who was unstopped, not Bob.
    expect(failed.table.missions[0].involved).toEqual(['ann']);
    expect(failed.log).toHaveLength(before.log.length + 1);
    expect(failed.log.at(-1)).toMatchObject({
      kind: 'attemptEnded',
      failed: true,
      involved: ['ann'],
      involvedIds: ['ann'],
      stopped: ['ann'],
    });
    expect(logEntryText(failed.log.at(-1)!)).toBe('Failed the attempt at rock; stopped ann');

    const undone = gameReducer(failed, { type: 'undo' });
    expect(undone.table).toEqual(before.table);
    expect(undone.table.attempt).toBeDefined();
  });

  it('gives one attemptFailed with the slot and the involved, then the stop, not by a dilemma', () => {
    const failed = gameReducer(attempting(), { type: 'endAttempt' });
    expect(lastEvents(failed)).toEqual([
      // The personnel stopped during the attempt (#2671): ann, by the fail's own stop.
      {
        kind: 'attemptFailed',
        missionIndex: 0,
        involved: [{ id: 'ann', name: 'ann' }],
        began: 1,
        stoppedDuring: ['ann'],
        step: 'attempt.failed',
      },
      { kind: 'stopped', cards: [{ id: 'ann', name: 'ann' }], byDilemma: false, step: 'stopped' },
    ]);
  });

  it('fails with no one left: none involved, no one stopped, and still one attemptFailed', () => {
    const before = run(attempting(), [{ type: 'setStopped', ids: ['ann'], stopped: true }]);
    const failed = gameReducer(before, { type: 'endAttempt' });
    expect(failed.table.missions[0].involved).toEqual([]);
    expect(logEntryText(failed.log.at(-1)!)).toBe('Failed the attempt at rock');
    expect(lastEvents(failed)).toEqual([
      { kind: 'attemptFailed', missionIndex: 0, involved: [], began: 1, stoppedDuring: ['ann'], step: 'attempt.failed' },
    ]);
  });

  it('a completed mission ends the attempt with no fail, no stop and no attemptFailed', () => {
    const completed = run(attempting(), [{ type: 'setMissionCompleted', missionIndex: 0, completed: true }]);
    const ended = gameReducer(completed, { type: 'endAttempt' });
    expect(awayTeam(ended)).toEqual([
      ['ann', false],
      ['bob', true],
    ]);
    expect(ended.table.missions[0].involved).toEqual(['ann']);
    expect(ended.log.at(-1)).toEqual(expect.not.objectContaining({ failed: true }));
    expect(logEntryText(ended.log.at(-1)!)).toBe('Ended the attempt at rock');
    expect(lastEvents(ended).some((e) => e.kind === 'attemptFailed')).toBe(false);
  });
});

describe('the confirm before the fail (#2195, answer 1 of #2088)', () => {
  it('asks while the fail would stop someone, and not for a completed mission or with no one left', () => {
    const game = attempting();
    expect(attemptDoneFailsWithStop(game.table)).toBe(true);
    expect(attemptDoneFailsWithStop(run(game, [{ type: 'setMissionCompleted', missionIndex: 0, completed: true }]).table)).toBe(false);
    expect(attemptDoneFailsWithStop(run(game, [{ type: 'setStopped', ids: ['ann'], stopped: true }]).table)).toBe(false);
    expect(attemptDoneFailsWithStop(soloTable())).toBe(false);
  });
});

describe('Raakin Dominant Augment (#2195)', () => {
  // "When you fail a mission attempt involving this personnel, place him in his or her owner's discard pile."
  const raakinOffer = (game: GameState) => pendingTriggersOf(game).find((o) => o.name === RAAKIN);

  it('is placed in the discard pile when an attempt involving him fails', () => {
    const failed = gameReducer(attempting([real('raakin', RAAKIN)]), { type: 'endAttempt' });
    const offer = raakinOffer(failed)!;
    expect(offer).toBeDefined();
    expect(offer.event).toMatchObject({
      kind: 'attemptFailed',
      involved: expect.arrayContaining([{ id: 'raakin', name: expect.any(String) }]),
    });
    expect(offer.row.may).toBe(false);

    const used = gameReducer(failed, { type: 'useTrigger', target: offer.target });
    expect(used.table.discard.map((c) => c.id)).toEqual(['raakin']);
    expect(used.table.missions[0].awayTeam.some((c) => c.id === 'raakin')).toBe(false);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/discarded Raakin/);
    expect(raakinOffer(used)).toBeUndefined();
  });

  it('is not offered when he was not involved, or when the mission was completed', () => {
    const stopped = { ...real('raakin', RAAKIN), stopped: true };
    expect(raakinOffer(gameReducer(attempting([stopped]), { type: 'endAttempt' }))).toBeUndefined();
    const completed = run(attempting([real('raakin', RAAKIN)]), [
      { type: 'setMissionCompleted', missionIndex: 0, completed: true },
      { type: 'endAttempt' },
    ]);
    expect(raakinOffer(completed)).toBeUndefined();
  });
});
