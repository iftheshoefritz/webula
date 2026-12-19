// Issue #2198 (part D of #2088): The Clown: Celebration, the first `attempt.failed` hook of a placed dilemma (#2102).
//
// "c. … If he or she cannot, all of the personnel involved are stopped and all "When . . . fail a mission attempt"
// triggers and "When . . . mission attempt fails" triggers process." (Rulebook v4, Glossary › attempting missions, 5.c,
// p. 16). The Clown: Celebration: "When you fail a mission attempt at this mission, begin your Discard Excess Cards
// segment."
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { placedFailOf } from '../../../lib/dilemmaBot/pile/placedFail';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CELEBRATION = 'The Clown: Celebration';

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
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};

// A bot table: an away team of Ann at the rock (mission 0) and the hill (mission 1), and `placed` on mission `at`.
function botTable(placed: CardInstance[], at = 0, opponent: 'bot' | null = 'bot'): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    ...(opponent ? { opponent } : {}),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i < 2
          ? { ...card(['rock', 'hill'][i], 'mission', { missiontype: 'p', quadrant: 'a' }), ...(i === at ? { placedOn: placed } : {}) }
          : null,
      ships: [],
      awayTeam: i < 2 ? [card(`ann${i}`, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy' })] : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, actions: GameAction[]): GameState => actions.reduce((s, a) => gameReducer(s, a), state);
const failAt = (table: TableState, missionIndex = 0, before: GameAction[] = []): { before: GameState; after: GameState } => {
  const started = run(initialGameState(table), [{ type: 'startAttempt', missionIndex, personnel: 1, subtract: 0 }, ...before]);
  return { before: started, after: gameReducer(started, { type: 'endAttempt' }) };
};

describe('The Clown: Celebration (#2198)', () => {
  it('is placed on the mission, so it is there when an attempt fails', () => {
    expect(REGISTRY.get(CELEBRATION)).toMatchObject({ placement: 'placedOn', goesUnder: false });
    expect(placedFailOf([CELEBRATION])).toEqual({ beginDiscard: true });
    expect(placedFailOf(['The Clown: Fear Incarnate', 'Not A Dilemma'])).toEqual({ beginDiscard: false });
  });

  it('with its real card, a failed attempt at its mission begins the discard segment, in the fail entry that one undo takes back', () => {
    const { before, after } = failAt(botTable([real('clown', CELEBRATION)]));
    expect(after.table.segment).toBe('discard');
    expect(after.table.missions[0].awayTeam[0].stopped).toBe(true);
    expect(after.log).toHaveLength(before.log.length + 1);
    expect(after.log.at(-1)).toMatchObject({ kind: 'attemptEnded', failed: true, discardSegment: true });
    expect(logEntryText(after.log.at(-1)!)).toBe('Failed the attempt at rock; stopped ann0; began the Discard Excess Cards segment');
    expect(gameReducer(after, { type: 'undo' }).table).toEqual(before.table);
  });

  it('does nothing for a fail at another mission', () => {
    const { after } = failAt(botTable([real('clown', CELEBRATION)], 0), 1);
    expect(after.table.segment).toBe('orders');
    expect(after.log.at(-1)).toEqual(expect.not.objectContaining({ discardSegment: true }));
  });

  it('does nothing when the attempt completes the mission', () => {
    const { after } = failAt(botTable([real('clown', CELEBRATION)]), 0, [
      { type: 'setMissionCompleted', missionIndex: 0, completed: true },
    ]);
    expect(after.table.segment).toBe('orders');
  });

  it("acts only in a bot game, where the dilemmas on the mission are the bot pile's", () => {
    const { after } = failAt(botTable([real('clown', CELEBRATION)], 0, null));
    expect(after.table.segment).toBe('orders');
  });
});
