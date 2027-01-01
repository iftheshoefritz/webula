import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { actionWarned, GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { entryRuleWarnings, isRecordEntry } from '../../../app/decks/practice/game/record/entries';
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

// The place of a ship by a card's effect (#3283): "cannot … be placed at a different mission". Geordi La Forge Battleship
// Engineer places the ship his cost named (`costShip`), Exceed Engine Output the player's ship with an Engineer aboard
// (`yourShip`); each place lands, and the warning rides on the order's entry.
describe("Chaotic Space on a ship placed by a card's effect (#3283)", () => {
  const person = (id: string, name: string, skills = '') =>
    card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, skills, affiliation: 'federation' });
  const GEORDI = person('geordi', 'Geordi La Forge Battleship Engineer');
  const MATE = person('mate', 'Invented Engineer', 'Engineer');
  const EXCEED = card('eeo', {
    type: 'event',
    name: 'exceed engine output',
    originalName: 'Exceed Engine Output',
    gametext:
      'Plays in your core. Order - Move your ship with your Engineer aboard to a space mission, then place this event on that ship. Damage - This ship is Weapons -2 and Shields -2.',
  });
  const spaceMission = (i: number) =>
    card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'S', quadrant: 'a', span: '2' });
  const shipWith = (crew: CardInstance[], placedOn: CardInstance[] = [chaotic]): CardInstance => ({
    ...named('s1', 'Invented Ship', 'ship'),
    crew,
    placedOn,
  });
  const startOf = (ship: CardInstance, core: CardInstance[] = []): GameState =>
    initialGameState({
      ...initialTableState,
      segment: 'orders',
      core,
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission: i < 3 ? spaceMission(i) : null,
        ships: i === 0 ? [ship] : [],
        awayTeam: [],
        underMission: [],
      })),
    });
  const dispatch = (game: GameState, action: GameAction, checkRules = true) =>
    gameReducer(game, withShuffleOrders(game.table, action, game.log, checkRules));
  const slotOf = (game: GameState) => game.table.missions.findIndex((m) => m.ships.some((s) => s.id === 's1'));

  const geordiPlace = (ship: CardInstance, missionIndex: number, checkRules = true) => {
    const used = dispatch(startOf(ship), { type: 'useOrder', id: 'geordi', order: 0 }, checkRules);
    const action = withShuffleOrders(used.table, { type: 'effectStep', missionIndex }, used.log, checkRules);
    return { action, done: gameReducer(used, action) };
  };
  const exceedPlace = (ship: CardInstance, missionIndex: number, checkRules = true) => {
    const used = dispatch(startOf(ship, [EXCEED]), { type: 'useOrder', id: 'eeo', order: 0 }, checkRules);
    const action = withShuffleOrders(used.table, { type: 'effectStep', shipId: 's1', missionIndex }, used.log, checkRules);
    return { action, done: gameReducer(used, action) };
  };

  it.each([
    ['Geordi La Forge Battleship Engineer', () => geordiPlace(shipWith([GEORDI, MATE]), 2)],
    ['Exceed Engine Output', () => exceedPlace(shipWith([MATE]), 2)],
  ])('%s: warns of the place at a different mission, and the place lands', (_, place) => {
    const { action, done } = place();
    expect(actionWarned(action)).toBe(true);
    expect(slotOf(done)).toBe(2);
    expect(done.log).toHaveLength(1);
    expect(entryRuleWarnings(done.log[0]).map(ruleWarningText)).toEqual([WORDS]);
    expect(logEntryText(done.log[0])).toContain(`placed Invented Ship at Mission 2; ${WORDS}`);
    // A save and a reload keep it.
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(entryRuleWarnings(restored).map(ruleWarningText)).toEqual([WORDS]);
    expect(logEntryText(restored)).toBe(logEntryText(done.log[0]));
  });

  it.each([
    ['Geordi La Forge Battleship Engineer', (ship: CardInstance, on?: boolean) => geordiPlace({ ...ship, crew: [GEORDI, MATE] }, 2, on)],
    ['Exceed Engine Output', (ship: CardInstance, on?: boolean) => exceedPlace({ ...ship, crew: [MATE] }, 2, on)],
  ])('%s: warns of nothing with the setting off, or for a ship without it', (_, place) => {
    const off = place(shipWith([]), false);
    expect(actionWarned(off.action)).toBe(false);
    expect(slotOf(off.done)).toBe(2);
    expect(entryRuleWarnings(off.done.log[0])).toEqual([]);
    const without = place(shipWith([], []));
    expect(actionWarned(without.action)).toBe(false);
    expect(slotOf(without.done)).toBe(2);
    expect(entryRuleWarnings(without.done.log[0])).toEqual([]);
  });
});
