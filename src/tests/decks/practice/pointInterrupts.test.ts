import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';

// Issue #2638 (17b-1 of #2361): two interrupts whose Order loses 5 points. An interrupt's order is used from the hand,
// and its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "If the cost to play a card or perform an action
// requires the player to lose points and that player does not have any points, that card cannot be played or that
// action cannot be taken." (Glossary › lose points, p. 17) The interrupts are the real cards; the other cards are
// invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const interrupt = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name });
const event = (id: string) => card(id, { type: 'event', name: `invented event ${id}`, originalName: `Invented Event ${id}` });
const mission = (id: string) => card(id, { type: 'mission', name: `mission ${id}`, originalName: `Mission ${id}`, missiontype: 'P' });

function table(over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(`m${i}`),
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (state: GameState) => availableOrdersOf(state).map((o) => [o.instance.id, o.model.index]);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);

describe('Kevin Uxbridge (#2638): "To play this interrupt, you must have 5 or more points. Order - Destroy an event. Lose 5 points."', () => {
  const KEVIN = interrupt('ku', 'Kevin Uxbridge');
  const start = (score: number, core = [event('e1'), event('e2')]) => initialGameState(table({ hand: [KEVIN], core, score }));

  it('models the play requirement and the order, the points lost an effect, not a cost', () => {
    expect(cardDefinitionOf('Kevin Uxbridge')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const [row] = MODIFIER_ROWS.filter((r) => r.title === 'Kevin Uxbridge');
    expect(row.changes.play).toBe('forbid');
    const [order] = orderModelsOf('Kevin Uxbridge');
    expect(order.text).toBe('Destroy an event. Lose 5 points.');
    expect(order.cost).toEqual([]);
    expect(order.steps.map((s) => s.kind)).toEqual(['destroy', 'score']);
  });

  it('destroys the event the player picks, then loses 5 points, and plays the interrupt to the discard pile', () => {
    const s = start(7);
    expect(offered(s)).toEqual([['ku', 0]]);
    const used = run(s, { type: 'useOrder', id: 'ku', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    const destroyed = run(used, { type: 'effectStep', ids: ['e2'] });
    expect(pendingOrderOf(destroyed)?.stage.lead).toEqual({ kind: 'score', points: -5 });
    const done = run(destroyed, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.core)).toEqual(['e1']);
    expect(ids(done.table.discard)).toEqual(['e2', 'ku']);
    expect(done.table.score).toBe(2);
    expect(logEntryText(done.log[0])).toMatch(/^Used Kevin Uxbridge's order: destroyed Invented Event e2/);
  });

  it('still loses the points with no event in play', () => {
    const used = run(start(5, []), { type: 'useOrder', id: 'ku', order: 0 });
    // The destroy has no event to pick and resolves with none; the loss of points follows.
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    const none = run(used, { type: 'effectStep', ids: [] });
    expect(pendingOrderOf(none)?.stage.lead.kind).toBe('score');
    const s = run(none, { type: 'effectStep' });
    expect(pendingOrderOf(s)).toBeNull();
    expect(s.table.score).toBe(0);
  });

  it('shows the play requirement as not met with fewer than 5 points, as the condition and as the rule check', () => {
    const used = run(start(4), { type: 'useOrder', id: 'ku', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
    expect(ruleWarningsOf(start(4).table, KEVIN, 'discard', true)).toEqual([
      { rule: 'playRequirement', title: 'Kevin Uxbridge', condition: 'you must have 5 or more points' },
    ]);
    expect(ruleWarningsOf(start(5).table, KEVIN, 'discard', true)).toEqual([]);
  });
});

describe('Quinn (#2638): "Order - Lose 5 points to make each player choose two events in play. All other events are destroyed."', () => {
  const QUINN = interrupt('qn', 'Quinn');
  const placed = event('placed');
  const start = (score: number, core = [event('e1'), event('e2'), event('e3')]) => {
    const t = table({ hand: [QUINN], core, score });
    t.missions[1] = { ...t.missions[1], mission: { ...t.missions[1].mission!, placedOn: [placed] } };
    return initialGameState(t);
  };

  it('models the loss of 5 points as the cost and keeps two events', () => {
    const [order] = orderModelsOf('Quinn');
    expect(order.cost).toEqual([{ kind: 'score', points: -5 }]);
    expect(order.steps).toEqual([{ kind: 'destroy', of: { kind: 'eventsInPlay', keep: 2 } }]);
  });

  it('is not offered with no points', () => {
    expect(offered(start(0))).toEqual([]);
    expect(offered(start(5))).toEqual([['qn', 0]]);
  });

  it('loses 5 points, keeps the two events picked and destroys every other event, one on a mission card too', () => {
    const used = run(start(10), { type: 'useOrder', id: 'qn', order: 0 });
    expect(used.table.score).toBe(5);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    // One kept, or three: refused.
    expect(run(used, { type: 'effectStep', ids: ['e1'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['e1', 'e2', 'e3'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['e1', 'e3'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.core)).toEqual(['e1', 'e3']);
    expect(done.table.missions[1].mission?.placedOn ?? []).toEqual([]);
    expect(ids(done.table.discard).sort()).toEqual(['e2', 'placed', 'qn']);
  });

  it('destroys no event with two or fewer in play', () => {
    const used = run(start(5, [event('e1')]), { type: 'useOrder', id: 'qn', order: 0 });
    const done = run(used, { type: 'effectStep', ids: ['e1', 'placed'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.core)).toEqual(['e1']);
    expect(ids(done.table.missions[1].mission?.placedOn ?? [])).toEqual(['placed']);
    expect(done.table.score).toBe(0);
  });
});
