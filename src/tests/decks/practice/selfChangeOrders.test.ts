// Issue #3051 (18b-1 of #2835): orders that change their own card, and an examine count. Four of Twelve
// Standardization Drone and I.S.S. Avenger Admiral's Ship are their real rows of the card data; every other card is
// invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import {
  createCardInstances,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { extractDilemmas, extractDrawDeck, extractMissions } from '../../../app/decks/deckBuilderUtils';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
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
const equipment = (id: string) => card(id, { type: 'equipment', affiliation: '' });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};

function table(awayTeam: CardInstance[], over: Partial<TableState> = {}, ship?: CardInstance): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: i === 1 && ship ? [ship] : [],
      awayTeam: i === 0 ? awayTeam : [],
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

describe('Four of Twelve Standardization Drone (#3051)', () => {
  const FOUR = 'Four of Twelve Standardization Drone';

  it('quotes the Order', () => {
    expect(orderModelsOf(FOUR).map((m) => m.text)).toEqual([
      'Destroy one of your equipment present to make this personnel attributes +2 until the end of this turn.',
    ]);
  });

  it('destroys an equipment present to make her attributes +2 until the end of the turn', () => {
    const s = initialGameState(
      table(
        [real(FOUR, 'four'), person('seven', 'Borg'), equipment('eq')],
        {},
        card('ship', { type: 'ship', affiliation: 'Borg', crew: [] }),
      ),
    );
    expect(offered(s, 'four')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'four', order: 0, ids: ['eq'] });
    expect(used).not.toBe(s);
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['four', 'seven']);
    expect(used.table.discard.map((c) => c.id)).toEqual(['eq']);
    const done = run(used, { type: 'effectStep' });
    expect(done.table.turnTimed).toEqual([
      expect.objectContaining({ sourceId: 'four', targetId: 'four', changes: { integrity: 2, cunning: 2, strength: 2 } }),
    ]);
    expect(gameLogText(done.log)).toMatch(/Four of Twelve/);
  });

  // An order is offered before its pick (`costPayable` checks a pick only for an attempt ability), so the use is refused.
  it('cannot be used with no equipment present: one elsewhere does not count', () => {
    const elsewhere = equipment('far');
    const base = table([real(FOUR, 'four'), person('seven', 'Borg')]);
    const s = initialGameState({
      ...base,
      missions: base.missions.map((m, i) => (i === 2 ? { ...m, awayTeam: [elsewhere] } : m)),
    });
    expect(run(s, { type: 'useOrder', id: 'four', order: 0, ids: ['far'] })).toBe(s);
    expect(run(s, { type: 'useOrder', id: 'four', order: 0, ids: [] })).toBe(s);
  });
});

describe("I.S.S. Avenger Admiral's Ship (#3051)", () => {
  const AVENGER = "I.S.S. Avenger Admiral's Ship";
  const ship = () => ({ ...real(AVENGER, 'avenger'), crew: [person('kirk', 'Starfleet', { icons: '[AU]' })] });

  it('quotes the Order', () => {
    expect(orderModelsOf(AVENGER).map((m) => m.text)).toEqual([
      'Discard a card from hand to make this ship attributes +1 (limit +2) until the end of the turn.',
    ]);
  });

  it('discards a card from hand to make the ship +1, at most twice each turn', () => {
    const hand = [card('h1', { type: 'event' }), card('h2', { type: 'event' }), card('h3', { type: 'event' })];
    const s = initialGameState(table([], { hand }, ship()));
    expect(offered(s, 'avenger')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'avenger', order: 0, ids: ['h1'] });
    expect(used.table.hand.map((c) => c.id)).toEqual(['h2', 'h3']);
    expect(used.table.discard.map((c) => c.id)).toEqual(['h1']);
    // The change needs no pick: the panel confirms it.
    expect(panelOf(used)).toBeTruthy();
    const once = run(used, { type: 'effectStep' });
    expect(once.table.turnTimed).toEqual([
      expect.objectContaining({ sourceId: 'avenger', targetId: 'avenger', changes: { range: 1, weapons: 1, shields: 1 } }),
    ]);
    const twice = run(once, { type: 'useOrder', id: 'avenger', order: 0, ids: ['h2'] }, { type: 'effectStep' });
    expect(twice.table.turnTimed).toHaveLength(2);
    // "(limit +2)": a third use is not offered this turn.
    expect(offered(twice, 'avenger')).toBe(false);
  });

  it('cannot be used with an empty hand', () => {
    const s = initialGameState(table([], { hand: [] }, ship()));
    expect(run(s, { type: 'useOrder', id: 'avenger', order: 0, ids: [] })).toBe(s);
  });
});

describe('Kilana Dissembling Envoy (#3051)', () => {
  const KILANA = 'Kilana Dissembling Envoy';
  const changeling = (id: string, extra: Record<string, unknown> = {}) => person(id, 'Dominion', { species: 'Changeling', ...extra });
  const deck = ['d1', 'd2', 'd3', 'd4'].map((id) => card(id, { type: 'event' }));

  it('quotes the Order', () => {
    expect(orderModelsOf(KILANA).map((m) => m.text)).toEqual([
      'Examine a number of cards from the top of your deck equal to the number of your Changelings present. Replace those cards in any order. You may do this only once each turn.',
    ]);
  });

  it('examines one card for each unstopped Changeling present, and replaces them in any order, once each turn', () => {
    const elsewhere = changeling('far');
    const base = table(
      [real(KILANA, 'kilana'), changeling('odo'), changeling('laas'), changeling('stopped', {}), person('weyoun', 'Dominion')],
      {
        drawDeck: deck,
      },
    );
    const s = initialGameState({
      ...base,
      missions: base.missions.map((m, i) =>
        i === 0
          ? { ...m, awayTeam: m.awayTeam.map((c) => (c.id === 'stopped' ? { ...c, stopped: true } : c)) }
          : i === 2
            ? { ...m, awayTeam: [elsewhere] }
            : m,
      ),
    });
    expect(offered(s, 'kilana')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'kilana', order: 0 });
    // Two: odo and laas. A stopped Changeling, one at another mission and a Vorta are not counted.
    const step = panelOf(used);
    expect(step).toMatchObject({ step: 'examineReplace', rest: 'topOrdered' });
    if (step?.step !== 'examineReplace') throw new Error('no examineReplace');
    expect(step.examined.map((c) => c.id)).toEqual(['d1', 'd2']);
    // The whole top of three is refused: only two are examined.
    expect(run(used, { type: 'effectStep', take: [], top: ['d3', 'd2', 'd1'], bottom: [] })).toBe(used);
    const done = run(used, { type: 'effectStep', take: [], top: ['d2', 'd1'], bottom: [] });
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['d2', 'd1', 'd3', 'd4']);
    expect(offered(done, 'kilana')).toBe(false);
  });

  it('counts herself when she is a Changeling, and examines none with no Changeling present', () => {
    const kilana = real(KILANA, 'kilana');
    const self = { ...kilana, card: { ...kilana.card, species: 'Changeling' } as CardInstance['card'] };
    const one = run(initialGameState(table([self], { drawDeck: deck })), { type: 'useOrder', id: 'kilana', order: 0 });
    const step = panelOf(one);
    if (step?.step !== 'examineReplace') throw new Error('no examineReplace');
    expect(step.examined.map((c) => c.id)).toEqual(['d1']);

    const none = run(initialGameState(table([kilana], { drawDeck: deck })), { type: 'useOrder', id: 'kilana', order: 0 });
    const empty = panelOf(none);
    if (empty?.step !== 'examineReplace') throw new Error('no examineReplace');
    expect(empty.examined).toEqual([]);
    const done = run(none, { type: 'effectStep', take: [], top: [], bottom: [] });
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['d1', 'd2', 'd3', 'd4']);
  });
});

// `?fixture=self-change-orders`, dealt as `useDeckLoad` deals a piles fixture: Kilana, a Changeling, Four of Twelve and
// an equipment at the end of the crew at Bilana System.
describe('`?fixture=self-change-orders` (#3051)', () => {
  const fixture = practiceFixtureOf('self-change-orders')!;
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
  const crewCard = (s: GameState, title: string) =>
    s.table.missions.flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? [])).find((c) => c.card.originalName === title)!;

  it('offers both orders; Kilana examines one card, and Four of Twelve destroys the equipment for attributes +2', () => {
    const s = initialGameState({ ...dealt, segment: 'orders' });
    const kilana = crewCard(s, 'Kilana Dissembling Envoy');
    const four = crewCard(s, 'Four of Twelve Standardization Drone');
    const kit = crewCard(s, 'Engineering Kit');
    expect(offered(s, kilana.id)).toBe(true);
    expect(offered(s, four.id)).toBe(true);
    const step = panelOf(run(s, { type: 'useOrder', id: kilana.id, order: 0 }));
    if (step?.step !== 'examineReplace') throw new Error('no examineReplace');
    expect(step.examined).toHaveLength(1);
    const done = run(s, { type: 'useOrder', id: four.id, order: 0, ids: [kit.id] }, { type: 'effectStep' });
    expect(done.table.discard.map((c) => c.id)).toContain(kit.id);
    expect(done.table.turnTimed).toEqual([
      expect.objectContaining({ targetId: four.id, changes: { integrity: 2, cunning: 2, strength: 2 } }),
    ]);
  });
});
