// Issue #2624 (17a of #2361): the interrupts whose order makes a ship Range +N until the end of the turn, by the effect
// step `modify` (#2557), kept on the table's `turnTimed` until `nextTurn`.
// - Full Throttle: "Order - Choose your ship with its corresponding Commander aboard. That ship is Range +5 until the end
//   of this turn."
// - Quantum Slipstream Drive: "To play this interrupt, you must command a ship with your Engineer personnel aboard.
//   Order - That ship is Range +4 until the end of this turn."
// - Hidden Resource: "Order - Each of your [Baj] ships is Range +5 until the end of this turn." Its "When an opponent
//   plays a ship" response is not modelled (#2440).
// - Opportunity Seized: "To play this interrupt, discard a card from beneath your {Ferenginar}. … Order - Your [Fer] ship
//   is Range +4 until the end of the turn." Its "When an opponent plays an interrupt" response is not modelled (#2440).
// The interrupts are the published cards; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { forbiddenBy } from '../../../lib/modifiers';
import { abilityOfClause } from '../../../lib/modelCoverage';
import { cardDefinitionOf } from '../../../lib/cards';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const interrupt = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name });
const person = (id: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const ship = (id: string, crew: CardInstance[], row: Record<string, unknown> = {}): CardInstance => ({
  ...card(id, {
    type: 'ship',
    name: `invented ship ${id}`,
    originalName: `Invented Ship ${id}`,
    range: '7',
    weapons: '6',
    shields: '6',
    ...row,
  }),
  crew,
});

function table(over: Partial<TableState> = {}, slot0: Partial<TableState['missions'][number]> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'S' }),
      ships: [],
      awayTeam: [],
      underMission: [],
      ...(i === 0 ? slot0 : {}),
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (state: GameState, id: string) => availableOrdersOf(state).some((o) => o.instance.id === id);
const shipOf = (state: GameState, id: string) => state.table.missions.flatMap((s) => s.ships).find((c) => c.id === id)!;
const range = (state: GameState, id: string) => shipRangeOnTable(state.table, shipOf(state, id));
const nextTurn = (state: GameState): GameState => ({ ...state, table: tableReducer(state.table, { type: 'nextTurn' }) });
const playWarnings = (t: TableState, c: CardInstance) => forbiddenBy(tableViewOf(t), c.card, 'played', 'play');

describe("Full Throttle's order (#2624)", () => {
  const commander = person('cmd', { keywords: 'Commander: Invented Ship A.' });
  const start = (crewA: CardInstance[] = [commander]) =>
    initialGameState(
      table(
        { hand: [interrupt('ft', 'Full Throttle')] },
        { ships: [ship('a', crewA), ship('b', [person('other', { keywords: 'Commander: Invented Ship A.' })])] },
      ),
    );

  it('quotes its order', () => {
    const clause = 'Order - Choose your ship with its corresponding Commander aboard. That ship is Range +5 until the end of this turn.';
    expect(abilityOfClause(cardDefinitionOf('Full Throttle'), clause)?.model?.concern).toBe('order');
  });

  it('makes the picked ship with its Commander aboard Range +5 until the next turn; a ship without its Commander is no candidate', () => {
    const s = start();
    expect(offered(s, 'ft')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'ft', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('modify');
    // Ship B's crew holds a Commander of another ship.
    expect(run(used, { type: 'effectStep', ids: ['b'] })).toBe(used);
    expect(run(used, { type: 'effectStep' })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['a'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.discard.map((c) => c.id)).toEqual(['ft']);
    expect([range(done, 'a'), range(done, 'b')]).toEqual([12, 7]);
    expect(logEntryText(done.log[0])).toContain('made Invented Ship a Range +5');
    expect(range(nextTurn(done), 'a')).toBe(7);
  });

  it('shows its condition as not met with no ship with its Commander aboard, and the order changes no ship', () => {
    const used = run(start([person('crew')]), { type: 'useOrder', id: 'ft', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(done)).toBeNull();
    expect([range(done, 'a'), range(done, 'b')]).toEqual([7, 7]);
  });
});

describe("Quantum Slipstream Drive's order (#2624)", () => {
  const qsd = interrupt('qsd', 'Quantum Slipstream Drive');
  const start = (engineer = true) =>
    initialGameState(
      table(
        { hand: [qsd] },
        { ships: [ship('a', [person('e', { skills: engineer ? 'Engineer' : 'Medical' })]), ship('b', [person('m')])] },
      ),
    );

  it('warns on a play with no ship with an Engineer aboard, and the order shows it as its condition', () => {
    expect(playWarnings(start().table, qsd)).toEqual([]);
    const [warned] = playWarnings(start(false).table, qsd);
    expect(warned.condition?.text(tableViewOf(start(false).table))).toBe('you command a ship with your Engineer personnel aboard');
    expect(pendingOrderOf(run(start(false), { type: 'useOrder', id: 'qsd', order: 0 }))?.condition?.status).toBe('notMet');
    expect(pendingOrderOf(run(start(), { type: 'useOrder', id: 'qsd', order: 0 }))?.condition?.status).toBe('met');
  });

  it('makes the picked ship with an Engineer aboard Range +4 until the next turn', () => {
    const used = run(start(), { type: 'useOrder', id: 'qsd', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['b'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['a'] });
    expect([range(done, 'a'), range(done, 'b')]).toEqual([11, 7]);
    expect(range(nextTurn(done), 'a')).toBe(7);
  });
});

describe("Hidden Resource's order (#2624)", () => {
  const start = () =>
    initialGameState(
      table(
        { hand: [interrupt('hr', 'Hidden Resource')] },
        { ships: [ship('baj', [], { affiliation: 'Bajoran' }), ship('fed', [], { affiliation: 'Federation' })] },
      ),
    );

  it('makes each [Baj] ship Range +5, a non-[Baj] ship none, and a ship played after the use none', () => {
    const used = run(start(), { type: 'useOrder', id: 'hr', order: 0 });
    const done = run(used, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect([range(done, 'baj'), range(done, 'fed')]).toEqual([12, 7]);
    const late = ship('late', [], { affiliation: 'Bajoran' });
    const withLate = {
      ...done,
      table: { ...done.table, missions: done.table.missions.map((s, i) => (i === 0 ? { ...s, ships: [...s.ships, late] } : s)) },
    };
    expect(range(withLate, 'late')).toBe(7);
    expect(range(nextTurn(done), 'baj')).toBe(7);
  });
});

describe("Opportunity Seized's order (#2624)", () => {
  const os = interrupt('os', 'Opportunity Seized');
  const ferenginar = card('fer', { type: 'mission', name: 'ferenginar', originalName: 'Ferenginar', missiontype: 'H' });
  const beneath = [card('mine', { type: 'event', name: 'invented event', originalName: 'Invented Event' })];
  const botDilemma: CardInstance = {
    ...card('dil', { type: 'dilemma', name: 'invented dilemma', originalName: 'Invented Dilemma' }),
    owner: 'bot',
  };
  const start = (under: CardInstance[] = beneath, mission: CardInstance | null = ferenginar) =>
    initialGameState(
      table(
        { hand: [os] },
        {
          mission,
          underMission: under,
          ships: [
            ship('fe1', [], { affiliation: 'Ferengi' }),
            ship('fe2', [], { affiliation: 'Ferengi' }),
            ship('fed', [], { affiliation: 'Federation' }),
          ],
        },
      ),
    );

  it('is not offered with no Ferenginar, or with only a dilemma of the bot beneath it, and the rule check warns', () => {
    expect(offered(start(), 'os')).toBe(true);
    expect(offered(start([]), 'os')).toBe(false);
    expect(offered(start([botDilemma]), 'os')).toBe(false);
    expect(offered(start(beneath, card('m', { type: 'mission', name: 'other', originalName: 'Other' })), 'os')).toBe(false);
    expect(playWarnings(start().table, os)).toEqual([]);
    expect(playWarnings(start([botDilemma]).table, os)).toHaveLength(1);
  });

  it('discards the picked card from beneath Ferenginar, and makes the picked [Fer] ship Range +4 until the next turn', () => {
    const s = start([...beneath, botDilemma]);
    expect(run(s, { type: 'useOrder', id: 'os', order: 0, ids: ['dil'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'os', order: 0, ids: ['mine'] });
    expect(used.table.missions[0].underMission.map((c) => c.id)).toEqual(['dil']);
    expect(used.table.discard.map((c) => c.id)).toContain('mine');
    expect(run(used, { type: 'effectStep', ids: ['fed'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['fe2'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect([range(done, 'fe1'), range(done, 'fe2'), range(done, 'fed')]).toEqual([7, 11, 7]);
    expect(range(nextTurn(done), 'fe2')).toBe(7);
  });
});
