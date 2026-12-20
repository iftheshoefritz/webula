// Issue #2439: Cardassian Protectorate's examine takes two of the top three and puts the rest on top. The page must
// offer the take, not the panel of an examine that only puts the cards back (#2017), whose empty take the step refuses.
import { act, renderHook } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, type CardInstance } from '../../../app/decks/practice/tableReducer';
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
    const dispatch = jest.fn();
    const { result } = renderHook(() =>
      useEffectStages({
        table: used.table,
        game: used,
        data: [],
        dispatch,
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    );
    const step = result.current.triggerStep;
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
