import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { removeDamageCandidates } from '../../../app/decks/practice/orders';
import { orderModelsOf } from '../../../lib/orderModels';
import { isDamageCard } from '../../../lib/effectSteps';
import { clauseUseLimit } from '../../../lib/useLimit';

// Issue #2019: the step "remove a Damage card from a ship", B'Elanna Torres Straightforward Engineer's order. The
// cards on the ships are invented; only B'Elanna's title is real, the key of the registry.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const deckCard = (id: string) => card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' }, { face: 'down' });
const person = (id: string, name: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '3', affiliation: 'federation' });
const ship = (id: string, name: string, crew: CardInstance[], placedOn?: CardInstance[]) => ({
  ...card(id, { type: 'ship', name: name.toLowerCase(), originalName: name, cost: '3', affiliation: 'federation' }),
  crew,
  ...(placedOn ? { placedOn } : {}),
});
const damage = (id: string, name: string, type: 'dilemma' | 'event') =>
  card(id, {
    type,
    name: name.toLowerCase(),
    originalName: name,
    gametext: 'Unless you have 2 Navigation, place this on your ship. Damage - This ship is Range -2.',
  });
const plain = (id: string, name: string) =>
  card(id, { type: 'event', name: name.toLowerCase(), originalName: name, gametext: 'Plays on your ship. That ship is Range +1.' });

const BELANNA = person('belanna', "B'Elanna Torres Straightforward Engineer");
const RIFT = damage('rift', 'Invented Rift', 'dilemma');
const SCORCH = damage('scorch', 'Invented Scorch', 'event');
const BOOST = plain('boost', 'Invented Boost');
const FAR = damage('far', 'Invented Far Damage', 'event');
const HAND = [deckCard('h1'), deckCard('h2')];

function table(ships: CardInstance[][], awayTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: HAND,
    drawDeck: Array.from({ length: 5 }, (_, i) => deckCard(`d${i + 1}`)),
    dilemmaPile: [card('p1', { type: 'dilemma', name: 'pile one', originalName: 'Pile One' }, { face: 'down' })],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 's' }),
      ships: ships[i] ?? [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}

// B'Elanna aboard Voyager at mission 1 with two Damage cards and a card that is not one; another ship at mission 2
// holds a Damage card too.
const full = () =>
  table([[], [ship('voyager', 'U.S.S. Invented', [BELANNA], [BOOST, RIFT, SCORCH])], [ship('other', 'U.S.S. Other', [], [FAR])]]);

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const placedOn = (t: TableState, slot: number) => t.missions[slot].ships[0].placedOn;

describe("the order (#2019): B'Elanna Torres Straightforward Engineer and Geordi La Forge Chief Engineer", () => {
  it('has a row for each, a card discarded and a Damage card removed, once each turn', () => {
    for (const name of ["B'Elanna Torres Straightforward Engineer *VP", 'Geordi La Forge Chief Engineer']) {
      const [model] = orderModelsOf(name);
      expect(model.cost).toEqual([{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }]);
      expect(model.steps).toEqual([{ kind: 'removeDamage' }]);
      expect(model.limit).toEqual({ per: 'turn', times: 1 });
    }
  });

  it('reads both wordings of the limit', () => {
    expect(clauseUseLimit('You may only do this once each turn.')).toEqual({ per: 'turn', times: 1 });
    expect(clauseUseLimit('You may do this only once each turn.')).toEqual({ per: 'turn', times: 1 });
  });
});

describe('a Damage card (#2019)', () => {
  it('is a card whose text holds a "Damage - " clause, not one that names Damage cards', () => {
    expect(isDamageCard(RIFT.card)).toBe(true);
    expect(isDamageCard(BOOST.card)).toBe(false);
    expect(isDamageCard({ gametext: 'Order - discard a card from hand to remove a Damage card from that ship.' })).toBe(false);
    expect(isDamageCard(undefined)).toBe(false);
    // The loaded card data is lowercase (useDataFetching).
    expect(isDamageCard({ gametext: 'damage - this ship is attributes -2.' })).toBe(true);
    expect(isDamageCard({ gametext: 'order - discard a card from hand to remove a damage card from that ship.' })).toBe(false);
  });

  it('offers only the Damage cards on the ship the source is aboard', () => {
    expect(removeDamageCandidates(full(), 'belanna').map((c) => c.id)).toEqual(['rift', 'scorch']);
    // In an away team, or aboard a ship with no Damage card, none.
    expect(removeDamageCandidates(table([[], [], [ship('other', 'U.S.S. Other', [], [FAR])]], [BELANNA]), 'belanna')).toEqual([]);
    expect(removeDamageCandidates(table([[ship('voyager', 'U.S.S. Invented', [BELANNA], [BOOST])]]), 'belanna')).toEqual([]);
  });
});

describe('the step "remove a Damage card from a ship" (#2019)', () => {
  const start = initialGameState(full());
  const used = dispatch(start, { type: 'useOrder', id: 'belanna', order: 0, ids: ['h1'] });

  it('is offered from the crew and waits for the pick after the discard', () => {
    expect(availableOrdersOf(start).map((o) => o.name)).toEqual(["B'Elanna Torres Straightforward Engineer"]);
    expect(used.table.discard.map((c) => c.id)).toEqual(['h1']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('removeDamage');
  });

  it('puts a dilemma face up on the bottom of the dilemma pile, in one entry and one undo', () => {
    const done = dispatch(used, { type: 'effectStep', ids: ['rift'] });
    expect(placedOn(done.table, 1)?.map((c) => c.id)).toEqual(['boost', 'scorch']);
    expect(done.table.dilemmaPile.map((c) => [c.id, c.face])).toEqual([
      ['p1', 'down'],
      ['rift', 'up'],
    ]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['h1']);
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe(
      "Used B'Elanna Torres Straightforward Engineer's order: discarded Card h1, removed Invented Rift from U.S.S. Invented to the bottom of the dilemma pile",
    );
    expect(pendingOrderOf(done)).toBeNull();
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
  });

  it('puts an event in the discard pile', () => {
    const done = dispatch(used, { type: 'effectStep', ids: ['scorch'] });
    expect(placedOn(done.table, 1)?.map((c) => c.id)).toEqual(['boost', 'rift']);
    expect(done.table.discard.map((c) => c.id)).toEqual(['h1', 'scorch']);
    expect(lastText(done)).toContain('Card h1, removed Invented Scorch from U.S.S. Invented to the discard pile');
  });

  it('leaves the ship with no placed cards once it removes the last one', () => {
    const only = initialGameState(table([[ship('voyager', 'U.S.S. Invented', [BELANNA], [RIFT])]]));
    const paid = dispatch(only, { type: 'useOrder', id: 'belanna', order: 0, ids: ['h1'] });
    expect(placedOn(dispatch(paid, { type: 'effectStep', ids: ['rift'] }).table, 0)).toBeUndefined();
  });

  it('refuses a card that is no candidate, two cards, and no pick', () => {
    for (const ids of [['boost'], ['far'], ['rift', 'scorch'], []]) expect(dispatch(used, { type: 'effectStep', ids })).toBe(used);
    expect(dispatch(used, { type: 'effectStep' })).toBe(used);
  });

  it('with no Damage card, or not aboard a ship, completes with no effect but the discard', () => {
    const cases: [TableState, string][] = [
      [table([[ship('voyager', 'U.S.S. Invented', [BELANNA], [BOOST])]]), 'found no Damage card on U.S.S. Invented'],
      [table([], [BELANNA]), 'removed no Damage card (not aboard a ship)'],
    ];
    for (const [t, text] of cases) {
      const paid = dispatch(initialGameState(t), { type: 'useOrder', id: 'belanna', order: 0, ids: ['h1'] });
      expect(dispatch(paid, { type: 'effectStep', ids: ['boost'] })).toBe(paid);
      const done = dispatch(paid, { type: 'effectStep', ids: [] });
      expect(pendingOrderOf(done)).toBeNull();
      expect({ ...done.table, discard: [] }).toEqual({ ...t, hand: [HAND[1]], discard: [] });
      expect(lastText(done)).toBe(`Used B'Elanna Torres Straightforward Engineer's order: discarded Card h1, ${text}`);
    }
  });

  it('offers no second use that turn', () => {
    const done = dispatch(used, { type: 'effectStep', ids: ['rift'] });
    expect(availableOrdersOf(done)).toEqual([]);
  });

  it('restores its record from a saved log, and drops a malformed one', () => {
    const done = dispatch(used, { type: 'effectStep', ids: ['rift'] });
    const saved = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(saved)).toBe(true);
    expect(isPlayEffectRecord(saved.effect)).toBe(true);
    expect(logEntryText(saved)).toBe(lastText(done));
    const step = saved.effect.steps[0];
    expect(isPlayEffectRecord({ steps: [{ step: 'removeDamage' }] })).toBe(true);
    expect(isPlayEffectRecord({ steps: [{ step: 'removeDamage', ship: 'U.S.S. Invented' }] })).toBe(true);
    for (const bad of [
      { ...step, to: 'hand' },
      { ...step, ship: undefined },
      { ...step, card: 3 },
      { step: 'removeDamage', to: 'discard' },
      { step: 'removeDamage', ship: '' },
    ])
      expect(isPlayEffectRecord({ steps: [bad] })).toBe(false);
  });
});
