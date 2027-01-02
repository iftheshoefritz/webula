// Issue #3055 (18c-2 of #2836): two orders, one on a captive and one on the whole hand. Markus Forbes Extraction
// Specialist and Yelgrun Blunt Negotiator are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { exchangedEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  createCardInstances,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { isEffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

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
const person = (id: string, affiliation: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, {
    type: 'personnel',
    affiliation,
    species: 'Human',
    skills: 'Physics',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...extra,
  });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};
const SHIP = card('ship', { type: 'ship', affiliation: 'Starfleet' });

// Slot 0 a headquarters mission, the others planet missions; `awayTeam` at `at`, and `crew` aboard a ship at slot 1.
function table(awayTeam: CardInstance[], over: Partial<TableState> = {}, at = 2, crew?: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 0 ? 'H' : 'P' }),
      ships: i === 1 && crew ? [{ ...SHIP, crew }] : [],
      awayTeam: i === at ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (s: GameState, id: string) => availableOrdersOf(s).some((o) => o.instance.id === id);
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
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('Markus Forbes Extraction Specialist (#3055)', () => {
  const MARKUS = 'Markus Forbes Extraction Specialist';
  const sf = (id: string) => person(id, 'Starfleet');
  const maco = (id: string) => person(id, 'Starfleet', { keywords: 'MACO.' });
  const captive = person('captive', 'Romulan', { species: 'Romulan' });

  it('quotes the Order', () => {
    expect(orderModelsOf(MARKUS).map((m) => m.text)).toEqual([
      'If this personnel is at a non-headquarters mission, discard three [SF] cards (or two MACO personnel) from hand to place a captive you command present with this personnel.',
    ]);
  });

  it('is offered only at a non-headquarters mission', () => {
    const hand = [sf('a'), sf('b'), sf('c')];
    expect(offered(initialGameState(table([real(MARKUS, 'mf')], { hand, brig: [captive] })), 'mf')).toBe(true);
    expect(offered(initialGameState(table([real(MARKUS, 'mf')], { hand, brig: [captive] }, 0)), 'mf')).toBe(false);
  });

  it('discards three [SF] cards, then places the captive the player picks in his away team', () => {
    const s = initialGameState(table([real(MARKUS, 'mf')], { hand: [sf('a'), sf('b'), sf('c'), maco('d')], brig: [captive] }));
    // A non-[SF] card does not pay the first option.
    const klingon = initialGameState(table([real(MARKUS, 'mf')], { hand: [sf('a'), sf('b'), person('k', 'Klingon')], brig: [captive] }));
    expect(run(klingon, { type: 'useOrder', id: 'mf', order: 0, ids: ['a', 'b', 'k'], option: 0 })).toBe(klingon);
    const used = run(s, { type: 'useOrder', id: 'mf', order: 0, ids: ['a', 'b', 'c'], option: 0 });
    expect(ids(used.table.discard).sort()).toEqual(['a', 'b', 'c']);
    const step = panelOf(used);
    expect(step).toMatchObject({ step: 'orderCost', action: 'Place', count: 1 });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.task).toMatch(/present with this personnel/);
    expect(ids(step.cards)).toEqual(['captive']);
    // A captive is placed while there is one.
    expect(run(used, { type: 'effectStep', ids: [] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['captive'] });
    expect(ids(done.table.missions[2].awayTeam)).toEqual(['mf', 'captive']);
    expect(done.table.brig).toEqual([]);
    expect(gameLogText(done.log)).toMatch(/placed captive from the brig at Mission 2/);
  });

  it('pays with two MACO personnel, and places the captive aboard his ship', () => {
    const s = initialGameState(table([], { hand: [maco('d'), maco('e')], brig: [captive] }, 2, [real(MARKUS, 'mf')]));
    const used = run(s, { type: 'useOrder', id: 'mf', order: 0, ids: ['d', 'e'], option: 1 });
    expect(ids(used.table.discard).sort()).toEqual(['d', 'e']);
    const done = run(used, { type: 'effectStep', ids: ['captive'] });
    expect(ids(done.table.missions[1].ships[0].crew ?? [])).toEqual(['mf', 'captive']);
    expect(gameLogText(done.log)).toMatch(/placed captive from the brig aboard ship at Mission 1/);
  });

  it('has no effect with no captive', () => {
    const s = initialGameState(table([real(MARKUS, 'mf')], { hand: [maco('d'), maco('e')] }));
    const used = run(s, { type: 'useOrder', id: 'mf', order: 0, ids: ['d', 'e'], option: 1 });
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', count: 0, upTo: true });
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(done).not.toBe(used);
    expect(gameLogText(done.log)).toMatch(/placed no card from the brig/);
  });
});

describe('Yelgrun Blunt Negotiator (#3055)', () => {
  const YELGRUN = 'Yelgrun Blunt Negotiator';
  const jem = person('jem', 'Dominion', { species: "Jem'Hadar" });
  const odo = person('odo', 'Dominion', { species: 'Changeling' });
  const hand = () => [card('h1', { type: 'event' }), card('h2', { type: 'event' }), card('h3', { type: 'interrupt' })];
  const deck = () => ['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => card(id, { type: 'event' }));

  it('quotes the Order', () => {
    expect(orderModelsOf(YELGRUN).map((m) => m.text)).toEqual([
      'Kill your [Dom] non-Changeling present to make each player shuffle his or her hand and exchange it for an equal number of cards from the bottom of his or her deck.',
    ]);
  });

  it('kills a [Dom] non-Changeling present, never a Changeling', () => {
    const s = initialGameState(table([real(YELGRUN, 'y'), jem, odo], { hand: hand(), drawDeck: deck() }));
    expect(offered(s, 'y')).toBe(true);
    expect(run(s, { type: 'useOrder', id: 'y', order: 0, ids: ['odo'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'y', order: 0, ids: ['jem'] });
    expect(ids(used.table.missions[2].awayTeam)).toEqual(['y', 'odo']);
    expect(ids(used.table.discard)).toEqual(['jem']);
  });

  it('exchanges the shuffled hand for as many cards of the bottom of the deck', () => {
    const s = initialGameState(table([real(YELGRUN, 'y'), jem], { hand: hand(), drawDeck: deck() }));
    const used = run(s, { type: 'useOrder', id: 'y', order: 0, ids: ['jem'] });
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', action: 'Exchange', noPick: true });
    // The page rolls the hand's order.
    const rolled = withShuffleOrders(used.table, { type: 'effectStep' }, used.log);
    expect(rolled.type === 'effectStep' && [...(rolled.order ?? [])].sort()).toEqual(['h1', 'h2', 'h3']);
    // An order that is not the hand's is refused.
    expect(run(used, { type: 'effectStep', order: ['h1', 'h2'] })).toBe(used);
    const done = run(used, { type: 'effectStep', order: ['h3', 'h1', 'h2'] });
    // No card of the hand comes back: the three of the bottom are in hand, the hand at the bottom in its shuffled order.
    expect(ids(done.table.hand).sort()).toEqual(['d3', 'd4', 'd5']);
    expect(ids(done.table.drawDeck)).toEqual(['d1', 'd2', 'h3', 'h1', 'h2']);
    expect(gameLogText(done.log)).toMatch(/shuffled the hand and put h3, h1 and h2 on the bottom of the draw deck/);
    const entry = done.log[done.log.length - 1];
    const steps = entry.kind === 'orderUsed' ? (entry.effect?.steps ?? []) : [];
    expect(steps.every(isEffectStepRecord)).toBe(true);
    const events = entry.kind === 'orderUsed' ? exchangedEventsOf(done.table, entry.effect) : [];
    expect(events).toMatchObject([{ kind: 'exchanged', originalPlace: 'hand', replacementPlace: 'drawDeckBottom' }]);
  });

  it('exchanges only as many cards as the deck holds, and none with an empty hand', () => {
    const short = initialGameState(table([real(YELGRUN, 'y'), jem], { hand: hand(), drawDeck: deck().slice(0, 2) }));
    const done = run(short, { type: 'useOrder', id: 'y', order: 0, ids: ['jem'] }, { type: 'effectStep', order: ['h2', 'h3', 'h1'] });
    expect(ids(done.table.hand).sort()).toEqual(['d1', 'd2', 'h1']);
    expect(ids(done.table.drawDeck)).toEqual(['h2', 'h3']);
    const empty = initialGameState(table([real(YELGRUN, 'y'), jem], { drawDeck: deck() }));
    const used = run(empty, { type: 'useOrder', id: 'y', order: 0, ids: ['jem'] });
    expect(panelOf(used)).toMatchObject({ action: 'Done' });
    const none = run(used, { type: 'effectStep' });
    expect(ids(none.table.drawDeck)).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
    expect(gameLogText(none.log)).toMatch(/exchanged no card/);
  });
});

// `?fixture=captive-orders`, dealt as `useDeckLoad` deals a piles fixture: Yelgrun and Markus Forbes at the end of the
// crew at Bilana System.
describe('`?fixture=captive-orders` (#3055)', () => {
  const fixture = practiceFixtureOf('captive-orders')!;
  const deck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const extraKeys = new Set([...extras.crew, ...extras.core, ...extras.lateHand].map((r: any) => r.collectorsinfo));
  const cards = extractDrawDeck(deck).filter((r: any) => !extraKeys.has(r.collectorsinfo));
  const dealt = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances([...cards, ...cards.filter((r: any) => r.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    extraCrew: createCardInstances(extras.crew),
    extraCore: createCardInstances(extras.core),
    extraHand: createCardInstances(extras.lateHand),
  });

  it("deals Yelgrun and Markus Forbes into the crew, and offers Yelgrun's order", () => {
    const s = initialGameState({ ...dealt, segment: 'orders' });
    const crew = s.table.missions.flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? []));
    const yelgrun = crew.find((c) => c.card.originalName === 'Yelgrun Blunt Negotiator')!;
    expect(crew.map((c) => c.card.originalName)).toContain('Markus Forbes Extraction Specialist');
    expect(offered(s, yelgrun.id)).toBe(true);
  });
});
