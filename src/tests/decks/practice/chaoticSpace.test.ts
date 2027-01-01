import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { actionWarned, GameAction, initialGameState } from '../../../app/decks/practice/game/state';
import { entryRuleWarnings } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ruleWarningsIn, ruleWarningsOf, ruleWarningText } from '../../../app/decks/practice/playRules';
import { modifierRowsOf } from '../../../lib/modifiers';

// Issue #3283: Chaotic Space's Damage, "This ship cannot move to (or be placed at) a different mission", warns of a
// move of its ship to another mission under "Check uniqueness and limits", and the move lands.

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const named = (id: string, name: string, type: string) => card(id, { type, name: name.toLowerCase(), originalName: name });
const mission = (id: string) => named(id, `Mission ${id}`, 'mission');
const chaotic = named('cs', 'Chaotic Space', 'dilemma');
const WORDS = 'Chaotic Space: this ship cannot move to (or be placed at) a different mission';

function table(ships: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 2 ? mission(`m${i}`) : null,
      ships: i === 0 ? ships : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const damaged = { ...named('s1', 'Invented Ship', 'ship'), placedOn: [chaotic] };
const other = named('s2', 'Invented Ship Two', 'ship');
const toSlot = (id: string, missionIndex: number): GameAction => ({ type: 'move', id, to: { zone: 'shipRow', missionIndex } });

const run = (start: TableState, action: GameAction, checkRules = true) => {
  const chosen = withShuffleOrders(start, action, [], checkRules);
  return { state: gameReducer(initialGameState(start), chosen), chosen };
};

describe('Chaotic Space on a ship (#3283)', () => {
  it('is a row on its ship that forbids the move', () => {
    expect(modifierRowsOf('chaotic space').map((r) => [r.source, r.target, r.changes])).toEqual([
      ['placedOnShip', 'itsShip', { move: 'forbid' }],
    ]);
  });

  it('warns of a move of its ship to a different mission, and the move lands', () => {
    const t = table([damaged, other]);
    const { state, chosen } = run(t, toSlot('s1', 1));
    expect(actionWarned(chosen)).toBe(true);
    expect(entryRuleWarnings(state.log[0]).map(ruleWarningText)).toEqual([WORDS]);
    expect(logEntryText(state.log[0])).toContain(WORDS);
    expect(state.table.missions[1].ships.map((s) => s.id)).toEqual(['s1']);
  });

  it('warns of nothing with the setting off, and the move lands', () => {
    const { state, chosen } = run(table([damaged]), toSlot('s1', 1), false);
    expect(actionWarned(chosen)).toBe(false);
    expect(state.table.missions[1].ships.map((s) => s.id)).toEqual(['s1']);
  });

  it('warns of nothing for a ship without it, a move within the same mission, or a move out of play', () => {
    const t = table([damaged, other]);
    expect(actionWarned(run(t, toSlot('s2', 1)).chosen)).toBe(false);
    expect(ruleWarningsOf(t, damaged, { zone: 'shipRow', missionIndex: 0 }, false)).toEqual([]);
    expect(ruleWarningsOf(t, damaged, 'discard', false)).toEqual([]);
  });

  it('keeps the warning through a save and a reload', () => {
    const { state } = run(table([damaged]), toSlot('s1', 1));
    const saved = JSON.parse(JSON.stringify(entryRuleWarnings(state.log[0])));
    expect(ruleWarningsIn(saved).map(ruleWarningText)).toEqual([WORDS]);
  });
});
