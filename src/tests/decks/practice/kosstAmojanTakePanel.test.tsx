// Issue #2531: the panel of Invocation of Kosst Amojan's "take two personnel from your discard pile into hand", which
// takes exactly two, or each one there when fewer (`exactly`).
import { renderHook } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', type, name: id, originalName: id, ...extra } as CardInstance['card'],
  face: 'up',
});
const KOSST = card('ev', 'event', {
  name: 'invocation of kosst amojan',
  originalName: 'Invocation of Kosst Amojan',
  cost: '2',
  gametext:
    'Discard a unique [Baj] personnel from hand to choose one: take two personnel from your discard pile into hand; or download a personnel. Destroy this event.',
});
const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));

function takePanel(discard: CardInstance[]) {
  const start = initialGameState({
    ...initialTableState,
    hand: [card('vedek', 'personnel', { affiliation: 'bajoran', unique: 'y' }), KOSST],
    discard,
    missions: Array.from({ length: MISSION_SLOTS }, () => ({ mission: null, ships: [], awayTeam: [], underMission: [] })),
  });
  const resolving = step(start, { type: 'move', id: 'ev', to: 'resolving' });
  const chosen = step(step(resolving, { type: 'effectStep', ids: ['vedek'] }), { type: 'effectStep', option: 0 });
  const { result } = renderHook(() =>
    useEffectStages({
      table: chosen.table,
      game: chosen,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  const panel = result.current.resolvingStep;
  if (panel?.step !== 'orderCost') throw new Error('no take panel');
  return panel;
}

it('accepts exactly two of the personnel of the discard pile', () => {
  const panel = takePanel([card('p1', 'personnel'), card('tool', 'equipment')]);
  expect(panel.task).toBe('Take 2 personnel from your discard pile into hand');
  // The Vedek the cost discarded is one of them.
  expect(panel.cards.map((c) => c.id)).toEqual(['p1', 'vedek']);
  expect(panel.accepts?.(['p1'])).toBe(false);
  expect(panel.accepts?.(['p1', 'vedek'])).toBe(true);
});

it('accepts the one personnel there when fewer than two are', () => {
  const panel = takePanel([card('tool', 'equipment')]);
  expect(panel.cards.map((c) => c.id)).toEqual(['vedek']);
  expect(panel.accepts?.([])).toBe(false);
  expect(panel.accepts?.(['vedek'])).toBe(true);
});
