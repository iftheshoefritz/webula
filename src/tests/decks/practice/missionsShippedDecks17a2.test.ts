import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState, type GameAction } from '../../../app/decks/practice/game/state';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { isEffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { turnCharges, turnMissionFactsOf } from '../../../app/decks/practice/game/record/facts';
import { discardPileEventsOf, placedEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { playPlacesOf } from '../../../app/decks/practice/playPlaces';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2857, part 2 of #2800: three missions of the shipped decks. The missions are real rows of the card data; the
// ships, the personnel, the hand and the deck are invented.

const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const instance = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: row(name),
  face: 'up',
  ...extra,
});
const invented = (id: string, card: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { name: id, originalName: id, collectorsinfo: id, imagefile: id, ...card } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const filler = (id: string): CardInstance => invented(id, { type: 'event', name: `card ${id}`, cost: '1' }, { face: 'down' });
// A [Fed] ship staffed by one [Cmd] personnel of its affiliation.
const officer = (id: string, extra: Partial<CardInstance> = {}) =>
  invented(id, { type: 'personnel', affiliation: 'Federation', icons: '[Cmd]', cost: '2' }, extra);
const ship = (id: string, crew: CardInstance[]) =>
  invented(id, { type: 'ship', affiliation: 'Federation', staff: '[Cmd]', cost: '3' }, { crew });

const SHERMAN = "Sherman's Planet Agricultural Assessment";
const EARTH = 'Earth Cradle of the Federation';

function table(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    turn: 2,
    score: 10,
    hand: [],
    drawDeck: Array.from({ length: 6 }, (_, i) => filler(`d${i}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const nextTurn = (game: GameState) => send(game, { type: 'nextTurn' });
const offerOf = (game: GameState, source: string) => pendingTriggersOf(game).find((o) => o.target.source === source);
const take = (game: GameState, source: string) => send(game, { type: 'useTrigger', target: offerOf(game, source)!.target });

describe("Sherman's Planet Agricultural Assessment (#2857)", () => {
  it('quotes its clause, a "may" of the mission at the start of the turn', () => {
    const [r] = triggerRowsOf(SHERMAN);
    expect(r.text).toBe("At the start of each player's turn, that player may draw a card for each staffed ship they command here.");
    expect([r.source, r.event.kind, r.may]).toEqual(['mission', 'turnStarted', true]);
  });

  // Two staffed ships here, one ship here whose only personnel has no [Cmd] icon, and a staffed ship at another mission.
  const shermanTable = () =>
    table([
      { mission: instance('earth', EARTH), ships: [ship('far', [officer('p-far')])] },
      {
        mission: instance('sherman', SHERMAN),
        ships: [
          ship('s1', [officer('p1')]),
          ship('s2', [officer('p2')]),
          ship('s3', [invented('p3', { type: 'personnel', affiliation: 'Federation', icons: '', cost: '1' })]),
        ],
      },
    ]);

  it('draws a card for each staffed ship the player commands here', () => {
    const game = nextTurn(initialGameState(shermanTable()));
    expect(offerOf(game, 'sherman')).toBeDefined();
    const hand = game.table.hand.length;
    const drawn = send(take(game, 'sherman'), { type: 'effectStep' });
    expect(drawn.table.hand.length).toBe(hand + 2);
    expect(offerOf(drawn, 'sherman')).toBeUndefined();
  });

  it('draws none with no staffed ship here', () => {
    const empty = table([
      { mission: instance('earth', EARTH), ships: [ship('far', [officer('p-far')])] },
      { mission: instance('sherman', SHERMAN) },
    ]);
    const game = nextTurn(initialGameState(empty));
    const hand = game.table.hand.length;
    const drawn = send(take(game, 'sherman'), { type: 'effectStep' });
    expect(drawn.table.hand.length).toBe(hand);
  });
});

const GENESIS = 'Genesis Planet Analyze Unstable World';
// The rows of `cardData` hold no split image, which the app's loader gives a double-sided card.
const genesisCard = (extra: Partial<CardInstance> = {}): CardInstance => ({
  ...instance('genesis', GENESIS, extra),
  card: { ...row(GENESIS), backimagefile: 'back' } as CardInstance['card'],
});
const orderOf = (game: GameState, id: string) => availableOrdersOf(game).filter((o) => o.instance.id === id);
const inOrders = (slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}) =>
  initialGameState(table(slots, { segment: 'orders', ...extra }));

describe('Genesis Planet Analyze Unstable World (#2857)', () => {
  const genesis = (extra: Partial<MissionSlot> = {}): Partial<MissionSlot> => ({
    mission: genesisCard(),
    completed: true,
    awayTeam: [officer('a1'), officer('a2', { stopped: true }), invented('kit', { type: 'equipment', name: 'Invented Kit' })],
    ships: [ship('s1', [officer('p1')])],
    ...extra,
  });

  it('costs 5 points, places the away team in the discard pile, and flips the mission, in one step', () => {
    const start = inOrders([{ awayTeam: [officer('far')] }, genesis()]);
    const [order] = orderOf(start, 'genesis');
    expect(order.name).toBe(GENESIS);
    const used = send(start, { type: 'useOrder', id: 'genesis', order: 0 });
    expect(used.table.score).toBe(5);
    const done = send(used, { type: 'effectStep' } as GameAction);
    expect(done.table.discard.map((c) => c.id).sort()).toEqual(['a1', 'a2', 'kit']);
    expect(done.table.missions[1].awayTeam).toEqual([]);
    // The ship and its crew are at the mission, not on the planet.
    expect(done.table.missions[1].ships.map((s) => s.crew?.map((c) => c.id))).toEqual([['p1']]);
    expect(done.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['far']);
    expect(done.table.missions[1].mission?.flipped).toBe(true);
    expect(pendingOrderOf(done)).toBeNull();
    expect(orderOf(done, 'genesis')).toEqual([]);
  });

  it('logs the cards and the flip, and gives the game the place, not a kill', () => {
    const start = inOrders([genesis()]);
    const used = send(start, { type: 'useOrder', id: 'genesis', order: 0 });
    const done = send(used, { type: 'effectStep' } as GameAction);
    const entry = done.log[done.log.length - 1];
    expect(entry.kind).toBe('orderUsed');
    expect(logEntryText(entry)).toMatch(/lost 5 points, placed a1, a2 and kit in the discard pile, flipped Genesis Planet .* to its back/);
    const effect = (entry as Extract<typeof entry, { kind: 'orderUsed' }>).effect;
    expect(effect.steps.every(isEffectStepRecord)).toBe(true);
    expect(placedEventsOf(done.table, effect)).toEqual([
      expect.objectContaining({
        kind: 'placed',
        to: 'discardPile',
        cards: expect.arrayContaining([expect.objectContaining({ id: 'kit' })]),
      }),
    ]);
    expect(discardPileEventsOf(done.table, effect)).toEqual([]);
    expect(turnMissionFactsOf(done.log, done.table).flipped).toEqual([0]);
  });

  it('flips the mission with no one on the planet', () => {
    const start = inOrders([genesis({ awayTeam: [] })]);
    const used = send(start, { type: 'useOrder', id: 'genesis', order: 0 });
    const done = send(used, { type: 'effectStep' } as GameAction);
    expect(done.table.missions[0].mission?.flipped).toBe(true);
    expect(done.table.discard).toEqual([]);
  });

  it('is not offered before the mission is complete, on its back, with no points, or outside the orders segment', () => {
    expect(orderOf(inOrders([genesis({ completed: false })]), 'genesis')).toEqual([]);
    expect(orderOf(inOrders([genesis({ mission: genesisCard({ flipped: true }) })]), 'genesis')).toEqual([]);
    expect(orderOf(inOrders([genesis()], { score: 0 }), 'genesis')).toEqual([]);
    expect(orderOf(initialGameState(table([genesis()], { segment: 'playAndDraw' })), 'genesis')).toEqual([]);
  });
});

describe('Obatta Cluster Stage Covert Fleet (#2857)', () => {
  const homeworld = instance('home', "Founders' Homeworld Home of the Great Link");
  const domShip = (id: string) => invented(id, { type: 'ship', affiliation: 'Dominion', staff: '[Cmd]', cost: '3' }, { crew: [] });
  const jemHadar = invented('dom', { type: 'personnel', affiliation: 'Dominion', cost: '3' });
  const human = invented('fed', { type: 'personnel', affiliation: 'Federation', cost: '3' });
  const obatta = (completed: boolean, id = 'obatta'): Partial<MissionSlot> => ({
    mission: instance(id, 'Obatta Cluster Stage Covert Fleet'),
    completed,
    ships: [domShip('s1'), ship('s2', [])],
  });
  const crewsOf = (card: CardInstance, t: TableState) => [...playPlacesOf(card.card!, t)!.crews];

  it('opens the crew of each [Dom] ship for a [Dom] personnel once the mission is complete', () => {
    expect(crewsOf(jemHadar, table([{ mission: homeworld }, obatta(true)]))).toEqual(['s1']);
    expect(crewsOf(jemHadar, table([{ mission: homeworld }, obatta(false)]))).toEqual([]);
    expect(crewsOf(jemHadar, table([{ mission: instance('earth', EARTH) }, obatta(true)]))).toEqual([]);
    expect(crewsOf(human, table([{ mission: homeworld }, obatta(true)]))).toEqual([]);
  });

  const playAboard = (completed: boolean, card = jemHadar, shipId = 's1', extra: Partial<TableState> = {}) =>
    send(initialGameState(table([{ mission: homeworld }, obatta(completed)], { hand: [card], ...extra })), {
      type: 'move',
      id: card.id,
      to: { zone: 'crew', shipId },
    });

  it('offers to discard the top card of the deck at the printed cost, and the take discards one card', () => {
    const played = playAboard(true);
    const [charge] = turnCharges(played.log, 2);
    expect(charge).toMatchObject({ cost: 3, source: { title: 'Obatta Cluster', choice: { cost: 3, discardTop: 1 } } });
    const after = send(played, { type: 'discardForCharge', target: { entry: 0, move: 0, card: 0 }, source: 'Obatta Cluster' });
    expect(after.table.discard.map((c) => c.id)).toEqual(['d0']);
    expect(after.table.drawDeck).toHaveLength(5);
  });

  it('offers nothing before the mission is complete, for another affiliation, or with an empty deck', () => {
    expect(turnCharges(playAboard(false).log, 2)[0].source).toBeUndefined();
    expect(turnCharges(playAboard(true, human).log, 2)[0].source).toBeUndefined();
    expect(turnCharges(playAboard(true, jemHadar, 's2').log, 2)[0].source).toBeUndefined();
    expect(turnCharges(playAboard(true, jemHadar, 's1', { drawDeck: [] }).log, 2)[0].source).toBeUndefined();
  });
});
