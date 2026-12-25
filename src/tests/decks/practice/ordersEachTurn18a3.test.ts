// Issue #3044 (18a-3 of #2834): three orders, once each turn: a removal of discard pile cards from the game, a Damage
// card removed from a ship, and a card of the hand on top of the deck. Dukat Pah-Wraith Puppet, Charles Tucker III
// Damaged Engineer and U.S.S. Defiant Stolen Warship are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { cardDefinitionOf } from '../../../lib/cards';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DUKAT = 'Dukat Pah-Wraith Puppet';
const TUCKER = 'Charles Tucker III Damaged Engineer';
const DEFIANT = 'U.S.S. Defiant Stolen Warship';

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    cost: '1',
    gametext: '',
    name: id,
    originalName: id,
    ...row,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, affiliation: string): CardInstance =>
  card(id, { type: 'personnel', affiliation, species: 'Human', skills: 'Physics', integrity: '5', cunning: '5', strength: '5' });
const event = (id: string, gametext = ''): CardInstance => card(id, { type: 'event', gametext });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};
const ship = (s: CardInstance, crew: CardInstance[], placedOn?: CardInstance[]) => ({
  ...s,
  crew,
  ...(placedOn ? { placedOn } : {}),
});
const DAMAGE = event('damage', 'Plays on your ship. Damage - This ship is Range -2.');
const BOOST = event('boost', 'Plays on your ship. That ship is Range +1.');

function table(over: Partial<TableState>, awayTeam: CardInstance[] = [], ships: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: [event('d0'), event('d1')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'S' }),
      ships: i === 1 ? ships : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (s: GameState, id: string) => availableOrdersOf(s).some((o) => o.instance.id === id);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current.orderStep;

describe.each([
  [DUKAT, "Order - Examine and remove two cards in a player's discard pile from the game. You may do this only once each turn."],
  [
    TUCKER,
    'Order - If this personnel is aboard your ship at a Region: Delphic Expanse mission, discard a card from hand to remove a Damage card from that ship. You may only do this once each turn.',
  ],
  [
    DEFIANT,
    "Order - If this ship is staffed and at a non-headquarters mission, this mission's owner places a card from hand on top of his or her deck. You may do this only once each turn.",
  ],
])('%s (#3044)', (title, clause) => {
  it('quotes its Order, once each turn', () => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'order')).toBe(true);
    expect(orderModelsOf(title).map((m) => m.limit)).toEqual([{ per: 'turn', times: 1 }]);
  });
});

describe('Dukat Pah-Wraith Puppet (#3044)', () => {
  const pile = () => [event('x1'), event('x2'), event('x3')];
  const start = (discard: CardInstance[]) => initialGameState(table({ discard }, [real(DUKAT, 'dk'), person('kira', 'Bajoran')]));

  it('has no cost, and removes two picked cards of the discard pile from the game', () => {
    const s = start(pile());
    expect(offered(s, 'dk')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'dk', order: 0 });
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', task: 'Remove 2 cards in your discard pile from the game', count: 2 });
    // Exactly two: one card or three are refused.
    expect(run(used, { type: 'effectStep', ids: ['x1'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['x1', 'x2', 'x3'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['x1', 'x3'] });
    expect(done.table.discard.filter((c) => c.removedFromGame).map((c) => c.id)).toEqual(['x1', 'x3']);
    expect(pendingOrderOf(done)).toBeNull();
    // Once each turn.
    expect(offered(done, 'dk')).toBe(false);
  });

  it('removes the one card of a pile that holds fewer than two, as much as it can', () => {
    const used = run(start([event('x1')]), { type: 'useOrder', id: 'dk', order: 0 });
    const step = panelOf(used);
    expect(step).toMatchObject({ step: 'orderCost', count: 1 });
    expect(step && 'accepts' in step && step.accepts?.(['x1'])).toBe(true);
    expect(run(used, { type: 'effectStep', ids: [] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['x1'] });
    expect(done.table.discard[0].removedFromGame).toBe(true);
    expect(pendingOrderOf(done)).toBeNull();
  });

  it('removes none from an empty discard pile', () => {
    const used = run(start([]), { type: 'useOrder', id: 'dk', order: 0 });
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(done).not.toBe(used);
    expect(pendingOrderOf(done)).toBeNull();
  });
});

describe('Charles Tucker III Damaged Engineer (#3044)', () => {
  const s = () =>
    initialGameState(
      table(
        { hand: [event('h1'), event('h2')] },
        [],
        [ship(card('nx', { type: 'ship', affiliation: 'Starfleet' }), [real(TUCKER, 'trip')], [BOOST, DAMAGE])],
      ),
    );

  it('shows the region in its condition, unchecked', () => {
    expect(orderModelsOf(TUCKER)[0].condition).toMatchObject({
      kind: 'unchecked',
      text: 'this personnel is aboard your ship at a Region: Delphic Expanse mission',
    });
  });

  it('discards a card of the hand, then removes a Damage card from his ship', () => {
    expect(offered(s(), 'trip')).toBe(true);
    const used = run(s(), { type: 'useOrder', id: 'trip', order: 0, ids: ['h1'] });
    expect(ids(used.table.discard)).toEqual(['h1']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('removeDamage');
    expect(run(used, { type: 'effectStep', ids: ['boost'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['damage'] });
    expect(ids(done.table.missions[1].ships[0].placedOn ?? [])).toEqual(['boost']);
    expect(ids(done.table.discard)).toEqual(['h1', 'damage']);
    expect(offered(done, 'trip')).toBe(false);
  });
});

describe('U.S.S. Defiant Stolen Warship (#3044)', () => {
  const s = (hand: CardInstance[]) =>
    initialGameState(table({ hand }, [], [ship(real(DEFIANT, 'def'), [person('ro', 'Federation'), person('sisko', 'Federation')])]));

  it('has no cost, and places the picked card of the hand on top of the deck', () => {
    const start = s([event('h1'), event('h2')]);
    expect(offered(start, 'def')).toBe(true);
    const used = run(start, { type: 'useOrder', id: 'def', order: 0 });
    // The page asks for the card of the hand.
    expect(panelOf(used)).toBeTruthy();
    expect(run(used, { type: 'effectStep', ids: [] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['h2'] });
    expect(ids(done.table.drawDeck)).toEqual(['h2', 'd0', 'd1']);
    expect(ids(done.table.hand)).toEqual(['h1']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(offered(done, 'def')).toBe(false);
  });

  it('places none with an empty hand', () => {
    const used = run(s([]), { type: 'useOrder', id: 'def', order: 0 });
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(ids(done.table.drawDeck)).toEqual(['d0', 'd1']);
    expect(pendingOrderOf(done)).toBeNull();
  });
});
