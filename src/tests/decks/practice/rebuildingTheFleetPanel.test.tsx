// Issue #2639: the panel of Rebuilding the Fleet's take names the discard pile, its source, not the cards removed from
// the game, the source of Elder T'Pol's take (#2282), the other user of `eachFromSource`.
import { renderHook } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { initialTableState, MISSION_SLOTS, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', type, name: id, originalName: id, ...extra } as CardInstance['card'],
  face: 'up',
});

it('names the discard pile in the task of the take', () => {
  const start = initialGameState({
    ...initialTableState,
    segment: 'orders',
    hand: [card('rf', 'interrupt', { name: 'rebuilding the fleet', originalName: 'Rebuilding the Fleet', cost: '0' })],
    discard: [card('p1', 'personnel'), card('s1', 'ship', { cost: '6' }), card('e1', 'event')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', 'mission', { missiontype: 'P', quadrant: 'A' }) : null,
      ships: [],
      awayTeam: i === 0 ? [card('eng', 'personnel', { affiliation: 'federation', skills: '2 Engineer' })] : [],
      underMission: [],
    })),
  });
  const used = gameReducer(start, { type: 'useOrder', id: 'rf', order: 0 });
  const { result } = renderHook(() =>
    useEffectStages({
      table: used.table,
      game: used,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  const panel = result.current.orderStep;
  if (panel?.step !== 'orderCost') throw new Error('no take panel');
  expect(panel.task).toMatch(/^Shuffle each .* in your discard pile into your deck$/);
  expect(panel.cards.map((c) => c.id).sort()).toEqual(['p1', 's1']);
});
