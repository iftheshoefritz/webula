import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { runDraw } from '../../../app/decks/practice/game/instructions/draw';
import { removedCardsOf } from '../../../app/decks/practice/game/instructions/removeFromGame';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { drawPerDiscardCard, isAutomaticInstruction, removeEachFromDiscard } from '../../../lib/effectSteps';

// Issue #2639 (17b-2 of #2361): two interrupts whose Order reads the discard pile. An interrupt's order is used from the
// hand, and its use plays it: "You may execute only one order at a time. This includes playing interrupts" (Rulebook v4,
// 2. Execute Orders, p. 10). It stays in the resolving zone while its steps run (#2595), so neither touches itself.
// "Each player": the bot has no discard pile, deck or hand (#2242, #2443), so only the player's half is modelled. The
// interrupts are the real cards; the other cards are invented.

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const interrupt = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name });
const person = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name });
const shipCard = (id: string, cost: number) =>
  card(id, { type: 'ship', name: `invented ship ${id}`, originalName: `Invented Ship ${id}`, cost: String(cost) });
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'P', quadrant: 'A' });

function table(over: Partial<TableState> = {}, awayTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Planet') : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const removed = (t: TableState) => ids(t.discard.filter((c) => c.removedFromGame));
const holdsFor = (title: string) => {
  const [row] = MODIFIER_ROWS.filter((r) => r.title === title);
  expect(row.changes.play).toBe('forbid');
  return (t: TableState) => row.condition!.holds(costFactsSource(costFactsOf(t, [])));
};

describe('Cultist Attack (#2639): "To play this interrupt, you must command a [Baj] Treachery personnel. Order - Each player removes all interrupts in his or her discard pile from the game."', () => {
  const cultist = (id = 'b1', row: Record<string, unknown> = {}) =>
    person(id, `Invented Cultist ${id}`, { affiliation: 'bajoran', skills: 'Treachery', ...row });
  const pile = () => [
    interrupt('i1', 'Invented Interrupt One'),
    event('e1', 'Invented Event'),
    person('p1', 'Invented Dead'),
    interrupt('i2', 'Invented Interrupt Two'),
    { ...interrupt('i3', 'Invented Gone'), removedFromGame: true },
  ];
  const start = (crew = [cultist()], discard: CardInstance[] = pile()) =>
    initialGameState(table({ hand: [interrupt('cu', 'Cultist Attack')], discard }, crew));

  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('Cultist Attack')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const holds = holdsFor('Cultist Attack');
    expect([
      holds(start().table),
      // A [Baj] personnel with no Treachery, a Treachery personnel of another affiliation.
      holds(start([cultist('b1', { skills: 'Medical' })]).table),
      holds(start([cultist('b1', { affiliation: 'cardassian' })]).table),
    ]).toEqual([true, false, false]);
  });

  it('removes each interrupt of the discard pile from the game, never another card, and not itself', () => {
    const s = start();
    expect(availableOrdersOf(s).map((o) => o.instance.id)).toEqual(['cu']);
    const used = run(s, { type: 'useOrder', id: 'cu', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(pendingOrderOf(used)?.stage.lead).toMatchObject({ kind: 'removeFromGame', of: { kind: 'eachFromSource' } });
    expect(ids(used.table.resolving)).toEqual(['cu']);
    const done = run(used, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    // The interrupt removed already stays removed; Cultist Attack goes to the discard pile after its step, in the game.
    expect(removed(done.table).sort()).toEqual(['i1', 'i2', 'i3']);
    expect(done.table.discard.find((c) => c.id === 'cu')?.removedFromGame).toBeFalsy();
    expect(logEntryText(done.log[0])).toMatch(
      /removed Invented Interrupt One and Invented Interrupt Two of the discard pile from the game/,
    );
    expect(gameEventsOf(done.log[0], done.table)).toContainEqual(
      expect.objectContaining({ kind: 'removedFromGame', from: 'eachFromSource' }),
    );
  });

  it('removes nothing from an empty discard pile', () => {
    const done = run(start([cultist()], []), { type: 'useOrder', id: 'cu', order: 0 }, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(removed(done.table)).toEqual([]);
  });

  it('shows the play requirement as not met without a [Baj] Treachery personnel', () => {
    const used = run(start([cultist('b1', { skills: 'Medical' })]), { type: 'useOrder', id: 'cu', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
  });
});

describe('Rebuilding the Fleet (#2639): "To play this interrupt, you must command a personnel with 2 Engineer or a personnel with 2 Medical. Order - Each player counts the number of ships costs 6 or more in his or her discard pile. Then each player shuffles each personnel and ship from his or her discard pile into his or her deck and draws cards equal to the number of ships counted (limit 6)."', () => {
  const crewOf = (skills: string) => [person('c1', 'Invented Fixer', { skills })];
  const deck = Array.from({ length: 8 }, (_, i) => event(`d${i}`, `Invented Deck ${i}`));
  const start = (discard: CardInstance[], crew = crewOf('2 Engineer')) =>
    initialGameState(table({ hand: [interrupt('rf', 'Rebuilding the Fleet')], drawDeck: deck, discard }, crew));
  const order = (s: GameState) => {
    const used = run(s, { type: 'useOrder', id: 'rf', order: 0 });
    const ready = used.table.discard.filter((c) => !c.removedFromGame && (c.card.type === 'personnel' || c.card.type === 'ship'));
    return { used, done: run(used, { type: 'effectStep', ids: ids(ready), order: [...ids(ready), ...ids(used.table.drawDeck)] }) };
  };

  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('Rebuilding the Fleet')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const holds = holdsFor('Rebuilding the Fleet');
    const two = (a: string, b: string) => [person('c1', 'Invented A', { skills: a }), person('c2', 'Invented B', { skills: b })];
    expect([
      holds(start([]).table),
      holds(start([], crewOf('2 Medical')).table),
      // One Engineer and one Medical, on one personnel or on two, do not meet it.
      holds(start([], crewOf('Engineer Medical')).table),
      holds(start([], two('Engineer', 'Medical')).table),
      holds(start([], two('Engineer', 'Engineer')).table),
    ]).toEqual([true, true, false, false, false]);
  });

  it('shuffles each personnel and ship into the deck and draws one card per ship of cost 6 or more counted before', () => {
    const discard = [
      shipCard('s6', 6),
      shipCard('s7', 7),
      shipCard('s5', 5),
      person('p1', 'Invented Dead'),
      { ...person('p2', 'Invented Gone'), removedFromGame: true },
      event('e1', 'Invented Event'),
      interrupt('i1', 'Invented Interrupt'),
    ];
    const { used, done } = order(start(discard));
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(pendingOrderOf(used)?.stage.steps.map((s) => s.kind)).toEqual(['take', 'shuffle', 'draw']);
    expect(pendingOrderOf(done)).toBeNull();
    // The event, the interrupt and the removed personnel stay; Rebuilding the Fleet is discarded after its steps.
    expect(ids(done.table.discard).sort()).toEqual(['e1', 'i1', 'p2', 'rf']);
    // Two ships of cost 6 or more: two cards drawn from the shuffled deck, which held 8 + 4 cards.
    expect(done.table.hand).toHaveLength(2);
    expect(done.table.drawDeck.length + done.table.hand.length).toBe(12);
  });

  it('draws none with no ship of cost 6 or more, and at most six', () => {
    expect(order(start([shipCard('s5', 5), person('p1', 'Invented Dead')])).done.table.hand).toHaveLength(0);
    const seven = Array.from({ length: 7 }, (_, i) => shipCard(`b${i}`, 6));
    expect(order(start(seven)).done.table.hand).toHaveLength(6);
  });

  it('shows the play requirement as not met without 2 Engineer or 2 Medical', () => {
    const used = run(start([], crewOf('Engineer Medical')), { type: 'useOrder', id: 'rf', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
  });
});

describe('the engine options of #2639', () => {
  const t = table({
    discard: [interrupt('i1', 'Invented A'), event('e1', 'Invented B'), { ...interrupt('i2', 'Invented C'), removedFromGame: true }],
    drawDeck: [event('d1', 'Invented D'), event('d2', 'Invented E')],
  });

  it('removes each card of a source that passes the test, with no pick, an automatic step', () => {
    const step = removeEachFromDiscard('interrupt', [{ types: ['interrupt'] }]);
    expect(isAutomaticInstruction(step)).toBe(true);
    expect(ids(removedCardsOf(t, step, undefined, [])!)).toEqual(['i1']);
  });

  it('draws one card per card of a source as the stage started, capped at the limit', () => {
    const step = drawPerDiscardCard([{ types: ['interrupt', 'event'] }], 1);
    expect(isAutomaticInstruction(step)).toBe(true);
    // Counted on `start`, not on the table the draw runs on.
    const empty = { ...t, discard: [] };
    expect(runDraw(empty, step, {}, { start: t, anyCompleted: false })?.count).toBe(1);
    expect(runDraw(t, drawPerDiscardCard([{ types: ['interrupt', 'event'] }]), {}, { start: t, anyCompleted: false })?.count).toBe(2);
  });
});
