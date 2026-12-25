// Issue #3056 (18c-3 of #2836): orders with a beam and a ship from the discard pile. Joaquin Superhuman Lieutenant and
// Robin Lefler Mission Specialist are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { affiliationOf } from '../../../app/decks/practice/keptAffiliation';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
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
