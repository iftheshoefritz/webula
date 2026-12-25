// Issue #3052 (18b-2 of #2835): orders with a new cost, a Drone present, a Drone aboard, the top of the deck. Seven of Nine
// Part of the Greater Whole is her real row of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { costCandidates } from '../../../app/decks/practice/orders';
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
    species: 'Borg',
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
const deck = (n: number) => Array.from({ length: n }, (_, i) => card(`d${i}`, { type: 'event' }));

function table(awayTeam: CardInstance[], over: Partial<TableState> = {}, ships: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: i === 1 ? ships : [],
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

describe('Seven of Nine Part of the Greater Whole (#3052)', () => {
  const SEVEN = 'Seven of Nine Part of the Greater Whole';
  const drone = person('drone', 'Borg', { keywords: 'Drone.', cost: '3' });
  const other = person('other', 'Borg', { cost: '4' });

  it('quotes the Order', () => {
    expect(orderModelsOf(SEVEN).map((m) => m.text)).toEqual([
      "Place your Drone present on the bottom of his or her owner's deck to draw a number of cards equal to that Drone's cost.",
    ]);
  });

  it("places a Drone present on the bottom of the deck, then draws that Drone's cost", () => {
    const s = initialGameState(table([real(SEVEN, 'seven'), drone, other], { drawDeck: deck(5) }));
    expect(offered(s, 'seven')).toBe(true);
    // The cost takes only the Drone present, never she, never a personnel who is not a Drone.
    const candidates = costCandidates(s.table, orderModelsOf(SEVEN)[0].cost[0], 'seven', s.table.missions[0].awayTeam);
    expect(candidates.map((c) => c.id)).toEqual(['drone']);
    expect(run(s, { type: 'useOrder', id: 'seven', order: 0, ids: ['other'] })).toBe(s);
    expect(run(s, { type: 'useOrder', id: 'seven', order: 0, ids: ['seven'] })).toBe(s);
    const paid = run(s, { type: 'useOrder', id: 'seven', order: 0, ids: ['drone'] });
    expect(paid.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['seven', 'other']);
    expect(paid.table.drawDeck.map((c) => c.id).at(-1)).toBe('drone');
    // The draw shows the recorded cost, 3, and draws three cards.
    expect(panelOf(paid)).toMatchObject({ step: 'draw', fixed: 3 });
    const done = run(paid, { type: 'effectStep' });
    expect(done.table.hand.map((c) => c.id)).toEqual(['d0', 'd1', 'd2']);
    expect(gameLogText(done.log)).toMatch(/placed drone on the bottom of the draw deck, drew 3 cards/);
  });

  it('cannot be paid with no other Drone present, and draws nothing for a Drone of cost 0', () => {
    const none = initialGameState(table([real(SEVEN, 'seven'), other], { drawDeck: deck(5) }));
    expect(run(none, { type: 'useOrder', id: 'seven', order: 0, ids: ['other'] })).toBe(none);
    const free = person('free', 'Borg', { keywords: 'Drone.', cost: '0' });
    const s = initialGameState(table([real(SEVEN, 'seven'), free], { drawDeck: deck(5) }));
    const done = run(s, { type: 'useOrder', id: 'seven', order: 0, ids: ['free'] }, { type: 'effectStep' });
    expect(done.table.hand).toEqual([]);
  });
});

describe("Locutus' Borg Cube (#3052)", () => {
  const CUBE = "Locutus' Borg Cube";
  const drone = person('drone', 'Borg', { keywords: 'Drone.' });
  const other = person('other', 'Borg');
  const ashore = person('ashore', 'Borg', { keywords: 'Drone.' });
  const maneuver = card('maneuver', { type: 'event', keywords: 'Maneuver.' });
  const plain = card('plain', { type: 'event' });
  const last = card('last', { type: 'event' });
  const cube = (crew: CardInstance[]) => ({ ...real(CUBE, 'cube'), crew });

  it('quotes the Order, its condition shown, once each turn', () => {
    const [model] = orderModelsOf(CUBE);
    expect(model.text).toBe(
      "If this ship is staffed, return your {Drone} aboard it to his or her owner's hand to download a Maneuver card. You may do this only once each turn.",
    );
    expect(model.condition).toMatchObject({ kind: 'unchecked', text: 'this ship is staffed' });
    expect(model.limit).toBeDefined();
  });

  it('returns a Drone aboard it to the hand, then downloads a Maneuver card, once each turn', () => {
    const s = initialGameState(table([ashore], { drawDeck: [plain, maneuver, last] }, [cube([drone, other])]));
    expect(offered(s, 'cube')).toBe(true);
    // The cost takes only a Drone of its crew: not one who is not a Drone, not a Drone of an away team.
    expect(run(s, { type: 'useOrder', id: 'cube', order: 0, ids: ['other'] })).toBe(s);
    expect(run(s, { type: 'useOrder', id: 'cube', order: 0, ids: ['ashore'] })).toBe(s);
    const paid = run(s, { type: 'useOrder', id: 'cube', order: 0, ids: ['drone'] });
    expect(paid.table.missions[1].ships[0].crew?.map((c) => c.id)).toEqual(['other']);
    expect(paid.table.hand.map((c) => c.id)).toEqual(['drone']);
    // The download offers the Maneuver card alone.
    const step = panelOf(paid);
    if (step?.step !== 'downloadCards') throw new Error(`no download: ${step?.step}`);
    expect(step.cards.map((c) => c.id)).toEqual(['maneuver']);
    expect(run(paid, { type: 'effectStep', ids: ['plain'] })).toBe(paid);
    const done = run(paid, { type: 'effectStep', ids: ['maneuver'], order: ['last', 'plain'] });
    // A download ends with a shuffle of the draw deck.
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['last', 'plain']);
    expect(done.table.hand.map((c) => c.id)).toEqual(['drone', 'maneuver']);
    expect(gameLogText(done.log)).toMatch(/returned drone/);
    expect(offered(done, 'cube')).toBe(false);
  });

  it('is not offered with no unstopped Drone aboard', () => {
    expect(offered(initialGameState(table([ashore], {}, [cube([other])])), 'cube')).toBe(false);
    expect(offered(initialGameState(table([], {}, [cube([{ ...drone, stopped: true }])])), 'cube')).toBe(false);
  });
});

describe('Andro (#3052)', () => {
  const ANDRO = 'Andro';
  const both = (id: string, cost: string, extra: Record<string, unknown> = {}) =>
    person(id, 'Federation', { icons: '[TNG][AU]', cost, species: 'Human', ...extra });
  const stoppedOf = (c: CardInstance): CardInstance => ({ ...c, stopped: true });
  const riker = stoppedOf(both('riker', '3'));
  const troi = stoppedOf(both('troi', '4'));
  const wes = stoppedOf(both('wes', '2'));
  const tngOnly = stoppedOf(person('tngOnly', 'Federation', { icons: '[TNG]', cost: '5' }));
  const far = stoppedOf(both('far', '5'));

  it('quotes the Order', () => {
    expect(orderModelsOf(ANDRO).map((m) => m.text)).toEqual([
      "Discard the top two cards of your deck and place this personnel on top of his owner's deck to unstop up to two of your stopped [AU][TNG] personnel present who each has a cost of 3 or more.",
    ]);
  });

  it('discards the top two cards and places him on top of the deck, then unstops the [AU][TNG] personnel he was present with', () => {
    const s = initialGameState(
      table([real(ANDRO, 'andro'), riker, troi, wes, tngOnly], { drawDeck: deck(3) }, [{ ...card('ship', { type: 'ship' }), crew: [far] }]),
    );
    expect(offered(s, 'andro')).toBe(true);
    const paid = run(s, { type: 'useOrder', id: 'andro', order: 0 });
    expect(paid).not.toBe(s);
    expect(paid.table.discard.map((c) => c.id)).toEqual(['d0', 'd1']);
    expect(paid.table.drawDeck.map((c) => c.id)).toEqual(['andro', 'd2']);
    expect(paid.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['riker', 'troi', 'wes', 'tngOnly']);
    // The panel offers the stopped [AU][TNG] personnel of cost 3 or more he was present with: not Wes (cost 2), not the
    // [TNG] personnel with no [AU], not one aboard a ship elsewhere.
    const step = panelOf(paid);
    expect(step).toMatchObject({
      step: 'orderCost',
      task: 'Unstop up to 2 of your stopped [AU][TNG] personnel present who each has a cost of 3 or more',
    });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['riker', 'troi']);
    expect(run(paid, { type: 'effectStep', ids: ['far'] })).toBe(paid);
    const done = run(paid, { type: 'effectStep', ids: ['riker', 'troi'] });
    const team = done.table.missions[0].awayTeam;
    expect(team.filter((c) => !c.stopped).map((c) => c.id)).toEqual(['riker', 'troi']);
    expect(gameLogText(done.log)).toMatch(/placed Andro on top of the draw deck/);
  });

  it('cannot be paid with fewer than two cards in the deck', () => {
    const s = initialGameState(table([real(ANDRO, 'andro'), riker], { drawDeck: deck(1) }));
    expect(run(s, { type: 'useOrder', id: 'andro', order: 0 })).toBe(s);
  });
});
