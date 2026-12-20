// Issue #2530: the panel of Tacking Into the Wind's "shuffle up to ten cards that are personnel or ships from your
// discard pile into your deck". The take panel was U.S.S. Phoenix's, one card into the hand: with fewer than ten
// candidates it said there was none to choose and its button wanted exactly ten, so the take could not be made.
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
const TACKING = card('ev', 'event', {
  name: 'tacking into the wind',
  originalName: 'Tacking Into the Wind',
  cost: '4',
  gametext:
    'Choose one: download a ship; destroy an event; or shuffle up to ten cards that are personnel or ships from your discard pile into your deck. Remove this event from the game.',
});
const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));

it('offers the take into the deck of one to ten of the candidates', () => {
  const start = initialGameState({
    ...initialTableState,
    hand: [TACKING],
    discard: [card('ship', 'ship'), card('tool', 'equipment')],
    missions: Array.from({ length: MISSION_SLOTS }, () => ({ mission: null, ships: [], awayTeam: [], underMission: [] })),
  });
  const chosen = step(step(start, { type: 'move', id: 'ev', to: 'resolving' }), { type: 'effectStep', option: 2 });
  const dispatch = jest.fn();
  const { result } = renderHook(() =>
    useEffectStages({
      table: chosen.table,
      game: chosen,
      data: [],
      dispatch,
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  const panel = result.current.resolvingStep;
  if (panel?.step !== 'orderCost') throw new Error('no take panel');
  expect(panel.task).toBe('Take up to 10 personnel or ships from your discard pile into your deck');
  expect(panel.cards.map((c) => c.id)).toEqual(['ship']);
  expect(panel.upTo).toBe(true);
  expect(panel.accepts?.([])).toBe(false);
  expect(panel.accepts?.(['ship'])).toBe(true);
  panel.onPay(['ship']);
  const done = step(chosen, dispatch.mock.calls[0][0]);
  expect(done.table.drawDeck.map((c) => c.id)).toEqual(['ship']);
});
