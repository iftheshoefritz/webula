// Issue #3053 (18b-3 of #2835): orders on a Harbinger dilemma, a card on an event and the revealed interrupts. Jane
// Taylor, Susan Khouri Humane Caregiver and Edward Jellico Brusque Martinet are their real rows of the card data; every
// other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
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
const person = (id: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, {
    type: 'personnel',
    affiliation: 'Starfleet',
    species: 'Human',
    skills: 'Physics',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...extra,
  });
const dilemma = (id: string, keywords = '', placedOn?: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'dilemma', keywords }),
  ...(placedOn ? { placedOn } : {}),
});
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};

function table(awayTeam: CardInstance[], over: Partial<TableState> = {}, onMission: CardInstance[][] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: {
        ...card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
        ...(onMission[i] ? { placedOn: onMission[i] } : {}),
      },
      ships: [],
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

describe('Jane Taylor (#3053)', () => {
  const JANE = 'Jane Taylor';

  it('quotes the Order', () => {
    expect(orderModelsOf(JANE).map((m) => m.text)).toEqual([
      'Kill this personnel to remove a Harbinger dilemma on a mission from the game.',
    ]);
  });

  it('kills her, then removes a Harbinger dilemma on a mission, cards on it or not', () => {
    const harbinger = dilemma('harb', 'Harbinger.', [card('on', { type: 'event' })]);
    const other = dilemma('other', 'Harbinger.');
    const plain = dilemma('plain');
    const s = initialGameState(
      table([real(JANE, 'jane'), person('kirk')], { core: [dilemma('core-harb', 'Harbinger.')] }, [[harbinger, plain], [], [other]]),
    );
    expect(offered(s, 'jane')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'jane', order: 0 });
    // The cost: she is killed.
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['kirk']);
    expect(used.table.discard.map((c) => c.id)).toEqual(['jane']);
    const step = panelOf(used);
    expect(step).toMatchObject({
      step: 'removeDilemma',
      what: { task: 'Choose a Harbinger dilemma on a mission to remove from the game' },
    });
    if (step?.step !== 'removeDilemma') throw new Error('no removeDilemma');
    // Not the plain dilemma, nor the Harbinger of the core.
    expect(step.cards.map((c) => c.id)).toEqual(['harb', 'other']);
    expect(run(used, { type: 'effectStep', ids: ['plain'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['core-harb'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['harb'] });
    expect(done.table.missions[0].mission!.placedOn!.map((c) => c.id)).toEqual(['plain']);
    expect(done.table.discard.find((c) => c.id === 'harb')).toMatchObject({ removedFromGame: true });
    expect(gameLogText(done.log)).toMatch(/harb/);
  });

  it('with no Harbinger dilemma on a mission, removes nothing', () => {
    const s = initialGameState(table([real(JANE, 'jane')], {}, [[dilemma('plain')]]));
    const used = run(s, { type: 'useOrder', id: 'jane', order: 0 });
    expect(panelOf(used)).toMatchObject({
      step: 'removeDilemma',
      cards: [],
      what: { none: 'No Harbinger dilemma is on a mission: nothing to remove.' },
    });
  });
});
