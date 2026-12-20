// Issue #2439: Cardassian Protectorate's examine takes two of the top three and puts the rest on top. The page must
// offer the take, not the panel of an examine that only puts the cards back (#2017), whose empty take the step refuses.
import { act, renderHook } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type: 'event',
    name: id,
    originalName: id,
  } as CardInstance['card'],
  face: 'up',
});
const play = (state: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
const stagesOf = (game: GameState) => {
  const dispatch = jest.fn();
  const { result } = renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch,
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  return { stages: result.current, dispatch };
};

describe('Cardassian Protectorate: the examine panel (#2439)', () => {
  it('offers the take of two, the rest on top, and sends both', () => {
    const protectorate: CardInstance = {
      id: 'cp',
      card: { ...cardData.find((r) => r.originalName === 'Cardassian Protectorate')!, count: 1 },
      face: 'up',
    };
    const start = initialGameState({
      ...initialTableState,
      segment: 'playAndDraw',
      core: [protectorate],
      drawDeck: ['d1', 'd2', 'd3', 'd4'].map(card),
    });
    const held = play(start, { type: 'drawCard', from: 'drawDeck', to: 'hand' });
    const used = play(held, { type: 'useTrigger', target: pendingTriggersOf(held)[0].target });
    const { stages, dispatch } = stagesOf(used);
    const step = stages.triggerStep;
    expect(step).toMatchObject({ step: 'examineTake', min: 1, max: 2, toTop: true });
    if (step?.step !== 'examineTake') throw new Error('no examine take');
    expect(step.examined.map((c) => c.id)).toEqual(['d1', 'd2', 'd3']);
    act(() => step.onApply(['d1', 'd3'], ['d2']));
    const action = dispatch.mock.calls[0][0];
    expect(action).toMatchObject({ type: 'effectStep', take: ['d1', 'd3'], top: ['d2'] });
    expect(action.bottom).toBeUndefined();
    const done = play(used, action);
    expect(done.table.hand.map((c) => c.id)).toEqual(['d1', 'd3']);
    expect((done.table.core[0].placedOn ?? []).map((c) => c.id)).toEqual(['d2']);
  });
});

// The routing of 027e7536 is shared: the examines modelled before it keep their panels.
describe('the examines before #2439 keep their panels', () => {
  const person = (id: string, name: string): CardInstance => ({
    ...card(id),
    card: { ...card(id).card, type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'federation' },
  });
  const table = (awayTeam: CardInstance[], extra: Partial<TableState> = {}): TableState => ({
    ...initialTableState,
    drawDeck: ['d1', 'd2', 'd3', 'd4', 'd5'].map(card),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: { ...card(`m${i}`), card: { ...card(`m${i}`).card, type: 'mission', missiontype: 'p', skills: '' } },
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...extra,
  });

  it('Requisitions Drone (#1809): the take panel, the rest to the bottom', () => {
    const drone = person('drone', 'Requisitions Drone');
    const played = play(initialGameState(table([], { hand: [drone] })), {
      type: 'move',
      id: 'drone',
      to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' },
    });
    const { stages, dispatch } = stagesOf(played);
    const step = stages.playedStep;
    expect(step).toMatchObject({ step: 'examineTake', min: 1, max: 1 });
    if (step?.step !== 'examineTake') throw new Error('no examine take');
    expect(step.toTop).toBeUndefined();
    act(() => step.onApply(['d2'], ['d4', 'd1', 'd3']));
    const action = dispatch.mock.calls[0][0];
    expect(action).toMatchObject({ type: 'effectStep', take: ['d2'], bottom: ['d4', 'd1', 'd3'] });
    expect(action.top).toBeUndefined();
    const done = play(played, action);
    expect(done.table.hand.map((c) => c.id)).toEqual(['d2']);
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['d5', 'd4', 'd1', 'd3']);
  });

  it('Seven of Nine Efficient Analyst (#2017): the put-back panel, on top, with no take', () => {
    const start = initialGameState({ ...table([person('seven', 'Seven of Nine Efficient Analyst')]), segment: 'orders' });
    const used = play(start, { type: 'useOrder', id: 'seven', order: 0 });
    const { stages, dispatch } = stagesOf(used);
    const step = stages.orderStep;
    expect(step).toMatchObject({ step: 'examineReplace', rest: 'topOrdered' });
    if (step?.step !== 'examineReplace') throw new Error('no examine replace');
    act(() => step.onApply(['d2', 'd1'], []));
    const done = play(used, dispatch.mock.calls[0][0]);
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['d2', 'd1', 'd3', 'd4', 'd5']);
  });
});
