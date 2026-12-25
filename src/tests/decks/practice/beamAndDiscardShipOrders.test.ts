// Issue #3056 (18c-3 of #2836): orders with a beam and a ship from the discard pile. Joaquin Superhuman Lieutenant and
// Robin Lefler Mission Specialist are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { affiliationOf } from '../../../app/decks/practice/keptAffiliation';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import {
  initialTableState,
  MISSION_SLOTS,
  createCardInstances,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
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
const ship = (id: string, affiliation = 'Federation'): CardInstance => card(id, { type: 'ship', affiliation, range: '8' });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};

function table(awayTeam: CardInstance[], over: Partial<TableState> = {}, ships: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: i === 0 ? ships : [],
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

describe('Joaquin Superhuman Lieutenant (#3056)', () => {
  const JOAQUIN = 'Joaquin Superhuman Lieutenant';
  const reliant = ship('reliant');
  const kira = person('kira', 'Bajoran');

  it('quotes the Order, once each turn, with its condition shown', () => {
    const [model] = orderModelsOf(JOAQUIN);
    expect(model.text).toBe(
      'If you do not command a ship you own and have completed {Ceti Alpha V}, you may take a ship from your discard pile and place it at this mission. You now command that ship (it becomes [NA]). You may do this only once each turn.',
    );
    expect(model.limit).toBeDefined();
    expect(model.condition).toMatchObject({ kind: 'unchecked' });
  });

  it('places a ship of the discard pile at his mission, where it becomes [NA], once each turn', () => {
    const s = initialGameState(table([real(JOAQUIN, 'joaquin')], { discard: [kira, reliant] }));
    expect(offered(s, 'joaquin')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'joaquin', order: 0 });
    const step = panelOf(used);
    expect(step).toMatchObject({
      step: 'orderCost',
      task: 'Take a ship from your discard pile and place it at this mission',
      count: 1,
      upTo: true,
    });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['reliant']);
    // A personnel is refused.
    expect(run(used, { type: 'effectStep', ids: ['kira'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['reliant'] });
    const placed = done.table.missions[0].ships.find((c) => c.id === 'reliant');
    expect(placed).toBeDefined();
    expect(affiliationOf(placed!)).toBe('non-aligned');
    expect(done.table.discard.map((c) => c.id)).toEqual(['kira']);
    expect(gameLogText(done.log)).toMatch(/placed reliant at Mission 0, reliant becomes Non-Aligned/);
    // Once each turn.
    expect(offered(done, 'joaquin')).toBe(false);
  });

  it('places it at the mission he is at, aboard a ship there too', () => {
    const s = initialGameState(table([], { discard: [reliant] }, [{ ...ship('defiant'), crew: [real(JOAQUIN, 'joaquin')] }]));
    const done = run(s, { type: 'useOrder', id: 'joaquin', order: 0 }, { type: 'effectStep', ids: ['reliant'] });
    expect(done.table.missions[0].ships.map((c) => c.id)).toEqual(['defiant', 'reliant']);
  });

  it('may place none, and has no effect with no ship in the discard pile', () => {
    const s = initialGameState(table([real(JOAQUIN, 'joaquin')], { discard: [kira] }));
    const used = run(s, { type: 'useOrder', id: 'joaquin', order: 0 });
    const step = panelOf(used);
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards).toEqual([]);
    const none = run(used, { type: 'effectStep', ids: [] });
    expect(none).not.toBe(used);
    expect(none.table.missions[0].ships).toEqual([]);
    expect(gameLogText(none.log)).toMatch(/placed no ship/);
  });
});

describe('Robin Lefler Mission Specialist (#3056)', () => {
  const ROBIN = 'Robin Lefler Mission Specialist';
  const deck = (n: number) => Array.from({ length: n }, (_, i) => card(`d${i}`, { type: 'event' }));
  const stopped = (c: CardInstance): CardInstance => ({ ...c, stopped: true });
  const data = stopped(person('data', 'Federation'));
  const worf = stopped(person('worf', 'Klingon'));
  const riker = person('riker', 'Federation');

  it('quotes the Order', () => {
    expect(orderModelsOf(ROBIN).map((m) => m.text)).toEqual([
      'Stop this personnel to beam any number of your stopped personnel at this mission. Discard a card from the top of your deck for each personnel beamed this way.',
    ]);
  });

  it('stops her, beams the stopped personnel aboard a ship there, and discards one card for each', () => {
    const s = initialGameState(table([real(ROBIN, 'robin'), data, worf, riker], { drawDeck: deck(5) }, [ship('enterprise')]));
    expect(offered(s, 'robin')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'robin', order: 0 });
    // The cost stopped her, so she is one of the stopped personnel too; Riker, unstopped, is not.
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'robin')?.stopped).toBe(true);
    const step = panelOf(used);
    expect(step).toMatchObject({ step: 'orderCost', task: 'Beam any number of your stopped personnel aboard enterprise at Mission 0' });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['robin', 'data', 'worf']);
    // An unstopped personnel is refused.
    expect(run(used, { type: 'effectStep', ids: ['riker'], missionIndex: 0, shipId: 'enterprise' })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['data', 'worf'], missionIndex: 0, shipId: 'enterprise' });
    expect(done.table.missions[0].ships[0].crew?.map((c) => c.id)).toEqual(['data', 'worf']);
    expect(done.table.missions[0].ships[0].crew?.every((c) => c.stopped)).toBe(true);
    expect(done.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['robin', 'riker']);
    expect(done.table.discard.map((c) => c.id)).toEqual(['d0', 'd1']);
    expect(done.table.drawDeck).toHaveLength(3);
    expect(gameLogText(done.log)).toMatch(/placed data and worf from play aboard enterprise at Mission 0/);
  });

  it('beams down from a ship to the planet, and discards what a short deck holds', () => {
    const crewed = { ...ship('enterprise'), crew: [real(ROBIN, 'robin'), data, worf] };
    const s = initialGameState(table([], { drawDeck: deck(1) }, [crewed]));
    const used = run(s, { type: 'useOrder', id: 'robin', order: 0 });
    // The chips: aboard no other ship (there is none), so down to the mission.
    const step = panelOf(used);
    expect(step).toMatchObject({ step: 'orderCost', task: 'Beam any number of your stopped personnel down to Mission 0' });
    const done = run(used, { type: 'effectStep', ids: ['robin', 'data', 'worf'], missionIndex: 0 });
    expect(done.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['robin', 'data', 'worf']);
    expect(done.table.missions[0].ships[0].crew).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['d0']);
  });

  it('beams none at a space mission with no other ship, and discards none', () => {
    const crewed = { ...ship('enterprise'), crew: [real(ROBIN, 'robin'), data] };
    const s = initialGameState(table([], { drawDeck: deck(3) }, [crewed]));
    const space = {
      ...s,
      table: {
        ...s.table,
        missions: s.table.missions.map((m, i) =>
          i === 0 ? { ...m, mission: { ...m.mission!, card: { ...m.mission!.card!, missiontype: 'S' } } } : m,
        ),
      },
    };
    const used = run(space, { type: 'useOrder', id: 'robin', order: 0 });
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', noPick: true, action: 'Beam none' });
    // Not down to a space mission.
    expect(run(used, { type: 'effectStep', ids: ['data'], missionIndex: 0 })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(done).not.toBe(used);
    expect(done.table.discard).toEqual([]);
    expect(done.table.drawDeck).toHaveLength(3);
  });

  it('beams only at her mission', () => {
    const s = initialGameState(table([real(ROBIN, 'robin')], { drawDeck: deck(3) }, [ship('enterprise')]));
    const away = {
      ...s,
      table: {
        ...s.table,
        missions: s.table.missions.map((m, i) => (i === 1 ? { ...m, ships: [{ ...ship('defiant'), crew: [data] }] } : m)),
      },
    };
    const used = run(away, { type: 'useOrder', id: 'robin', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['data'], missionIndex: 1 })).toBe(used);
    const step = panelOf(used);
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['robin']);
  });
});

// `?fixture=beam-orders`, dealt as `useDeckLoad` deals a piles fixture: Robin Lefler and Joaquin at the end of the crew
// at Bilana System, and a ship in the discard pile.
describe('`?fixture=beam-orders` (#3056)', () => {
  const fixture = practiceFixtureOf('beam-orders')!;
  const deck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const extraKeys = new Set([...extras.crew, ...(extras.discard ?? [])].map((r: any) => r.collectorsinfo));
  const cards = extractDrawDeck(deck).filter((r: any) => !extraKeys.has(r.collectorsinfo));
  const dealt = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances([...cards, ...cards.filter((r: any) => r.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    extraCrew: createCardInstances(extras.crew),
    extraDiscard: createCardInstances(extras.discard ?? []),
  });
  const crewCard = (s: GameState, title: string) =>
    s.table.missions.flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? [])).find((c) => c.card.originalName === title)!;

  it('offers both orders; Joaquin places the ship of the discard pile at Bilana System', () => {
    const s = initialGameState({ ...dealt, segment: 'orders' });
    const joaquin = crewCard(s, 'Joaquin Superhuman Lieutenant');
    const robin = crewCard(s, 'Robin Lefler Mission Specialist');
    const centaur = s.table.discard.find((c) => c.card.originalName === 'U.S.S. Centaur Patrolling Ship')!;
    expect(centaur).toBeDefined();
    expect(offered(s, joaquin.id)).toBe(true);
    expect(offered(s, robin.id)).toBe(true);
    const at = s.table.missions.findIndex((m) => m.ships.some((sh) => sh.crew?.some((c) => c.id === joaquin.id)));
    const done = run(s, { type: 'useOrder', id: joaquin.id, order: 0 }, { type: 'effectStep', ids: [centaur.id] });
    expect(done.table.missions[at].ships.map((sh) => sh.id)).toContain(centaur.id);
  });
});
