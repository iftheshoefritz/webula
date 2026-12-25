// Issue #3072: the panel of Waken Superior Sleeper. Its second choice shows the shuffle into the deck only while the
// player commands Khan, and a download or a take of no card goes on to it.
import { renderHook } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, name: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    cost: '1',
    type,
    name: name.toLowerCase(),
    originalName: name,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));

/** The resolve's panel, and the game after one press of it. */
const panelOf = (game: GameState) => {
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
  return { panel: result.current.resolvingStep, next: () => step(game, dispatch.mock.calls[0][0]) };
};
const choose = (game: GameState, text: string) => {
  const { panel, next } = panelOf(game);
  if (panel?.step !== 'chooseOne') throw new Error(`no choice panel: ${panel?.step}`);
  expect(panel.options).toContain(text);
  panel.onChoose(panel.options.indexOf(text));
  return next();
};

const start = (khan: boolean) =>
  step(
    initialGameState({
      ...initialTableState,
      hand: [card('ev', 'event', 'Waken Superior Sleeper')],
      drawDeck: [card('d1', 'personnel', 'Plain Officer')],
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission: i === 0 ? card('m0', 'mission', 'Moab IV', { missiontype: 'p' }) : null,
        ships: [],
        awayTeam: i === 0 && khan ? [card('khan', 'personnel', 'Khan Noonien Singh')] : [],
        underMission: [],
      })),
    }),
    { type: 'move', id: 'ev', to: 'resolving' },
  );
const DOWNLOAD = 'download a [Pa] Genetically Enhanced personnel';
const TAKE =
  "take a [Pa] Genetically Enhanced personnel from your discard pile and place him or her on the bottom of his or her owner's deck";
const SHUFFLE = 'shuffle this event into your deck';
const DESTROY = 'destroy this event';

const noDownload = (khan: boolean) => {
  const { panel, next } = panelOf(choose(start(khan), DOWNLOAD));
  if (panel?.step !== 'downloadCards' || !panel.onNone) throw new Error(`no way past the download: ${panel?.step}`);
  panel.onNone();
  return next();
};

it('goes on from a download of no card to the shuffle into the deck, which one press runs', () => {
  const game = noDownload(true);
  const { panel } = panelOf(game);
  expect(panel?.step === 'chooseOne' && panel.options).toEqual([SHUFFLE, DESTROY]);
  const { panel: confirm, next } = panelOf(choose(game, SHUFFLE));
  if (confirm?.step !== 'orderCost') throw new Error('no confirm');
  expect(confirm.task).toBe('Shuffle this event into your deck');
  confirm.onPay([]);
  const done = next();
  expect(done.table.drawDeck.map((c) => c.id).sort()).toEqual(['d1', 'ev']);
  expect(done.table.resolving).toEqual([]);
});

it('offers the destroy alone with no Khan', () => {
  const game = noDownload(false);
  const { panel } = panelOf(game);
  expect(panel?.step === 'chooseOne' && panel.options).toEqual([DESTROY]);
  const done = choose(game, DESTROY);
  expect(done.table.discard.map((c) => c.id)).toEqual(['ev']);
  expect(done.table.resolving).toEqual([]);
});

it('goes on from a take of no card', () => {
  const { panel, next } = panelOf(choose(start(true), TAKE));
  if (panel?.step !== 'orderCost') throw new Error('no take panel');
  expect(panel.accepts?.([]) ?? true).toBe(true);
  panel.onPay([]);
  expect(panelOf(next()).panel?.step).toBe('chooseOne');
});

it('gives the event a place in the order of the shuffle (#3072)', () => {
  const confirm = choose(noDownload(true), SHUFFLE);
  const action = withShuffleOrders(confirm.table, { type: 'effectStep' }, confirm.log) as { order?: string[] };
  expect([...(action.order ?? [])].sort()).toEqual(['d1', 'ev']);
  expect(gameReducer(confirm, { type: 'effectStep', order: ['ev', 'd1'] }).table.drawDeck.map((c) => c.id)).toEqual(['ev', 'd1']);
});
