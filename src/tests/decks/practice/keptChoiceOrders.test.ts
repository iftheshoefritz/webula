// Issue #3054 (18c-1 of #2836): orders with a choice kept until the order is executed again. Benjamin Sisko Outlaw and
// Marouk Placing Orders are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { nameCardTitles } from '../../../app/decks/practice/orders';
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
import { modifierCardOf, tableViewOf } from '../../../app/decks/practice/tableView';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { attributeOf, skillsGainedOf } from '../../../lib/modifiers';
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
const person = (id: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, {
    type: 'personnel',
    affiliation: 'Non-Aligned',
    species: 'Human',
    skills: 'Physics',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...extra,
  });
// `parseCardData` keeps the printed title, which the fixture rows lack: the name less its subtitle.
const withTitle = <R extends { originalName: string; subtitle?: string }>(row: R) => ({
  ...row,
  originalTitle: row.originalName.slice(0, row.originalName.length - (row.subtitle ?? '').length).trim(),
});
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...withTitle(found), count: 1 } as CardInstance['card'], face: 'up' };
};

// The away team at mission 0, and one at mission 2 when given.
function table(awayTeam: CardInstance[], elsewhere: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: [],
      awayTeam: i === 0 ? awayTeam : i === 2 ? elsewhere : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (s: GameState, id: string) => availableOrdersOf(s).some((o) => o.instance.id === id);
const find = (t: TableState, id: string) =>
  t.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew ?? [])]).find((c) => c.id === id)!;
const cunningOf = (t: TableState, id: string) => attributeOf(tableViewOf(t), modifierCardOf(find(t, id)), 'cunning');
const integrityOf = (t: TableState, id: string) => attributeOf(tableViewOf(t), modifierCardOf(find(t, id)), 'integrity');
const gainedOf = (t: TableState, id: string) => skillsGainedOf(tableViewOf(t), modifierCardOf(find(t, id)), { gains: false });
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: (of, sourceId) => ({
        what: of.kind === 'commandedPersonnel' ? of.text : '',
        titles: of.kind === 'commandedPersonnel' ? nameCardTitles(game.table, of, sourceId) : [],
      }),
      setOpenHand: jest.fn(),
    }),
  ).result.current.orderStep;

describe('Benjamin Sisko Outlaw (#3054)', () => {
  const SISKO = 'Benjamin Sisko Outlaw';
  const honor = () => person('honor', { skills: 'Honor' });
  const treachery = () => person('treachery', { skills: 'Treachery' });

  it('quotes the Order', () => {
    expect(orderModelsOf(SISKO).map((m) => m.text)).toEqual([
      'Choose one for this personnel to gain: "Honor personnel present are Cunning +1"; or "Treachery personnel present are Cunning +1". This effect lasts until this order is executed again.',
    ]);
  });

  it('offers the two choices in the panel, in the words of the card', () => {
    const s = initialGameState(table([real(SISKO, 'sisko'), honor()]));
    expect(offered(s, 'sisko')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'sisko', order: 0 });
    expect(panelOf(used)).toMatchObject({
      step: 'chooseSkill',
      skills: ['Honor', 'Treachery'],
      labels: ['Honor personnel present are Cunning +1', 'Treachery personnel present are Cunning +1'],
    });
  });

  it('makes the Honor personnel present Cunning +1 until the order is executed again, which replaces the choice', () => {
    const s = initialGameState(table([real(SISKO, 'sisko'), honor(), treachery()], [person('far', { skills: 'Honor' })]));
    expect(cunningOf(s.table, 'honor')).toBe(5);
    const used = run(s, { type: 'useOrder', id: 'sisko', order: 0 });
    // A skill not offered is refused.
    expect(run(used, { type: 'effectStep', skill: 'Medical' })).toBe(used);
    const chose = run(used, { type: 'effectStep', skill: 'Honor' });
    expect(find(chose.table, 'sisko').named).toBe('Honor');
    expect(cunningOf(chose.table, 'honor')).toBe(6);
    expect(cunningOf(chose.table, 'treachery')).toBe(5);
    // Not present: another away team.
    expect(cunningOf(chose.table, 'far')).toBe(5);
    // Sisko has neither skill, so he is not +1.
    expect(cunningOf(chose.table, 'sisko')).toBe(5);
    expect(gameLogText(chose.log)).toMatch(/chose Honor/);

    const again = run(run(chose, { type: 'useOrder', id: 'sisko', order: 0 }), { type: 'effectStep', skill: 'Treachery' });
    expect(cunningOf(again.table, 'honor')).toBe(5);
    expect(cunningOf(again.table, 'treachery')).toBe(6);
  });

  it('keeps the choice through a move inside play, and ends it when Sisko leaves play', () => {
    const s = initialGameState(table([real(SISKO, 'sisko'), honor()], [person('far', { skills: 'Honor' })]));
    const chose = run(run(s, { type: 'useOrder', id: 'sisko', order: 0 }), { type: 'effectStep', skill: 'Honor' });
    const moved = tableReducer(chose.table, { type: 'move', id: 'sisko', to: { zone: 'missionPile', missionIndex: 2, pile: 'awayTeam' } });
    expect(find(moved, 'sisko').named).toBe('Honor');
    expect(cunningOf(moved, 'far')).toBe(6);
    expect(cunningOf(moved, 'honor')).toBe(5);
    const discarded = tableReducer(moved, { type: 'move', id: 'sisko', to: 'discard' });
    expect(discarded.discard.find((c) => c.id === 'sisko')?.named).toBeUndefined();
  });
});

describe('Marouk Placing Orders (#3054)', () => {
  const MAROUK = 'Marouk Placing Orders';
  const unique = (id: string) => person(id, { unique: 'y', name: `Unique ${id}`, originalName: `Unique ${id}` });

  it('quotes the Order', () => {
    expect(orderModelsOf(MAROUK).map((m) => m.text)).toEqual([
      'One of your unique personnel present is Integrity -1, Cunning +1, and gains Chef and Waiter. This effect lasts until this order is executed again.',
    ]);
  });

  it('offers only the unique personnel present, Marouk among them', () => {
    const s = initialGameState(table([real(MAROUK, 'marouk'), unique('ro'), person('plain')], [unique('far')]));
    expect(offered(s, 'marouk')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'marouk', order: 0 });
    expect(panelOf(used)).toMatchObject({ step: 'nameCard', titles: ['Marouk', 'Unique ro'] });
    // One not present is refused.
    expect(run(used, { type: 'effectStep', name: 'Unique far' })).toBe(used);
  });

  it('makes that personnel Integrity -1, Cunning +1 with Chef and Waiter, wherever it goes, until executed again', () => {
    const s = initialGameState(table([real(MAROUK, 'marouk'), unique('ro'), unique('tam')]));
    const named = run(run(s, { type: 'useOrder', id: 'marouk', order: 0 }), { type: 'effectStep', name: 'Unique ro' });
    expect(find(named.table, 'marouk').named).toBe('Unique ro');
    expect([integrityOf(named.table, 'ro'), cunningOf(named.table, 'ro')]).toEqual([4, 6]);
    expect(gainedOf(named.table, 'ro')).toEqual(['Chef', 'Waiter']);
    expect([integrityOf(named.table, 'tam'), cunningOf(named.table, 'tam'), gainedOf(named.table, 'tam')]).toEqual([5, 5, []]);
    expect(gameLogText(named.log)).toMatch(/Unique ro/);

    // The personnel goes to another mission: the change goes with it.
    const moved = tableReducer(named.table, { type: 'move', id: 'ro', to: { zone: 'missionPile', missionIndex: 2, pile: 'awayTeam' } });
    expect([integrityOf(moved, 'ro'), cunningOf(moved, 'ro'), gainedOf(moved, 'ro')]).toEqual([4, 6, ['Chef', 'Waiter']]);

    const again = run(run(named, { type: 'useOrder', id: 'marouk', order: 0 }), { type: 'effectStep', name: 'Unique tam' });
    expect([integrityOf(again.table, 'ro'), cunningOf(again.table, 'ro'), gainedOf(again.table, 'ro')]).toEqual([5, 5, []]);
    expect([integrityOf(again.table, 'tam'), cunningOf(again.table, 'tam')]).toEqual([4, 6]);
  });

  it('ends when Marouk leaves play', () => {
    const s = initialGameState(table([real(MAROUK, 'marouk'), unique('ro')]));
    const named = run(run(s, { type: 'useOrder', id: 'marouk', order: 0 }), { type: 'effectStep', name: 'Unique ro' });
    const discarded = tableReducer(named.table, { type: 'move', id: 'marouk', to: 'discard' });
    expect([integrityOf(discarded, 'ro'), cunningOf(discarded, 'ro'), gainedOf(discarded, 'ro')]).toEqual([5, 5, []]);
  });
});

// `?fixture=kept-choice-orders`, dealt as `useDeckLoad` deals a piles fixture: Sisko and Marouk at the end of the crew at
// Bilana System.
describe('`?fixture=kept-choice-orders` (#3054)', () => {
  const fixture = practiceFixtureOf('kept-choice-orders')!;
  const deck = fixture.deck(cardData);
  const extras = fixture.extras(cardData)!;
  const extraKeys = new Set([...extras.crew, ...extras.core, ...extras.lateHand].map((r: any) => r.collectorsinfo));
  const cards = extractDrawDeck(deck).filter((r: any) => !extraKeys.has(r.collectorsinfo));
  const dealt = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances([...cards, ...cards.filter((r: any) => r.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    extraCrew: createCardInstances(extras.crew.map(withTitle)),
    extraCore: createCardInstances(extras.core),
    extraHand: createCardInstances(extras.lateHand),
  });
  const crew = (s: GameState) => s.table.missions.flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? []));
  const crewCard = (s: GameState, title: string) => crew(s).find((c) => c.card.originalName === title)!;

  it('offers both orders, and each keeps its choice', () => {
    const s = initialGameState({ ...dealt, segment: 'orders' });
    const sisko = crewCard(s, 'Benjamin Sisko Outlaw');
    const marouk = crewCard(s, 'Marouk Placing Orders');
    expect(offered(s, sisko.id)).toBe(true);
    expect(offered(s, marouk.id)).toBe(true);
    const chose = run(s, { type: 'useOrder', id: sisko.id, order: 0 }, { type: 'effectStep', skill: 'Honor' });
    expect(crewCard(chose, 'Benjamin Sisko Outlaw').named).toBe('Honor');
    const named = run(chose, { type: 'useOrder', id: marouk.id, order: 0 }, { type: 'effectStep', name: 'Benjamin Sisko' });
    expect(crewCard(named, 'Marouk Placing Orders').named).toBe('Benjamin Sisko');
    expect(gainedOf(named.table, sisko.id)).toEqual(['Chef', 'Waiter']);
  });
});
