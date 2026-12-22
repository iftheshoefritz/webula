// An interrupt passes through the resolving zone (#2595): its use puts it on top of the zone, and it stays there while
// the stages of the order or trigger that played it run. After the last stage, or at once with none, it goes to the
// discard pile, or out of the game. Invented cards, with the titles of the order and resolve models.
import { initialTableState, CardInstance, TableState, MISSION_SLOTS, tableReducer } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { effectSubjectOf, pendingOrderOf, resolveStageOf } from '../../../app/decks/practice/game/pending';
import { orderCancellable } from '../../../app/decks/practice/game/uses';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { resolvingDriverOf, resolvingTopRecord } from '../../../app/decks/practice/game/effectInProgress';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { DeckList } from '../../../types';

const row = (id: string, fields: Record<string, unknown>) =>
  ({ collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', ...fields }) as unknown as CardInstance['card'];
const card = (id: string, r: CardInstance['card'], extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: r,
  face: 'up',
  ...extra,
});

// "Order - Stop your Leadership personnel to draw two cards.": one stage, the draw.
const DEFEND = row('9I1', { type: 'interrupt', name: 'defend it and hope', originalName: 'Defend It and Hope', cost: '0' });
// "Order - … Remove this interrupt from the game.": two stages, a loss of points and an unstop.
const HOMEWARD = row('9I2', { type: 'interrupt', name: 'homeward bound', originalName: 'Homeward Bound', cost: '0' });
const LEADER = row('9P1', {
  type: 'personnel',
  name: 'invented leader',
  originalName: 'Invented Leader',
  cost: '2',
  affiliation: 'federation',
  skills: 'Leadership',
  integrity: '5',
  cunning: '5',
  strength: '5',
});
const FILLER = row('9V1', { type: 'event', name: 'filler', originalName: 'Filler', cost: '1' });
const VOYAGES = row('9V2', {
  type: 'event',
  name: 'these are the voyages',
  originalName: 'These Are The Voyages',
  cost: '1',
  gametext: 'draw.',
});
const PLANET = row('9M1', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'P', quadrant: 'A' });

const deck: DeckList = {
  defend: { count: 1, row: DEFEND },
  homeward: { count: 1, row: HOMEWARD },
  leader: { count: 1, row: LEADER },
  filler: { count: 10, row: FILLER },
  voyages: { count: 1, row: VOYAGES },
  planet: { count: 1, row: PLANET },
} as unknown as DeckList;

const table = (hand: CardInstance[] = [card('dih', DEFEND)]): TableState => ({
  ...initialTableState,
  segment: 'orders',
  hand,
  drawDeck: Array.from({ length: 10 }, (_, i) => card(`d${i + 1}`, FILLER, { face: 'down' })),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? card('m0', PLANET) : null,
    ships: [],
    awayTeam: i === 0 ? [card('lead', LEADER)] : [],
    underMission: [],
  })),
});

const run = (start: GameState, ...actions: GameAction[]): GameState =>
  actions.reduce((state, action) => gameReducer(state, withShuffleOrders(state.table, action, state.log)), start);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const used = () => run(initialGameState(table()), { type: 'useOrder', id: 'dih', order: 0, ids: ['lead'] });

describe('an interrupt played as an order (#2595)', () => {
  it('is the top of the resolving zone while its order runs, with a record naming the order', () => {
    const game = used();
    expect(ids(game.table.hand)).toEqual([]);
    expect(ids(game.table.resolving)).toEqual(['dih']);
    expect(game.table.discard).toEqual([]);
    expect(resolvingTopRecord(game.table)).toEqual({ id: 'dih', driver: { kind: 'order', entry: 0 }, use: { entry: 0 }, steps: [] });
    expect(resolvingDriverOf(game.table)).toEqual({ kind: 'order', entry: 0 });
    const subject = effectSubjectOf(game);
    expect(subject?.kind).toBe('order');
    expect(subject?.stage.lead.kind).toBe('draw');
    // Its order is no resolve model: no resolve stage reads it.
    expect(resolveStageOf(game)).toBeNull();
  });

  it('goes to the discard pile after the last stage, and the log names it', () => {
    const done = run(used(), { type: 'effectStep' });
    expect(done.table.resolving).toEqual([]);
    expect(done.table.effect).toBeUndefined();
    expect(ids(done.table.discard)).toEqual(['dih']);
    expect(ids(done.table.hand)).toEqual(['d1', 'd2']);
    expect(logEntryText(done.log[0])).toBe(
      "Used Defend It and Hope's order: stopped Invented Leader, drew 2 cards, discarded Defend It and Hope",
    );
  });

  it('goes to the discard pile on Skip/Done', () => {
    const skipped = run(used(), { type: 'effectSkip' });
    expect(skipped.table.resolving).toEqual([]);
    expect(ids(skipped.table.discard)).toEqual(['dih']);
    expect(pendingOrderOf(skipped)).toBeNull();
  });

  it('is removed from the game after its last stage with "Remove this interrupt from the game"', () => {
    const start = initialGameState({ ...table([card('hb', HOMEWARD)]), score: 20 });
    const game = run(start, { type: 'useOrder', id: 'hb', order: 0 });
    expect(ids(game.table.resolving)).toEqual(['hb']);
    expect(game.table.discard).toEqual([]);
    const scored = run(game, { type: 'effectStep' });
    expect(ids(scored.table.resolving)).toEqual(['hb']);
    const done = run(scored, { type: 'effectStep' });
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([['hb', true]]);
  });

  it('holds the turn, and refuses Cancel, Resolved and any move of it out of the zone', () => {
    const game = used();
    expect(run(game, { type: 'advanceSegment' })).toBe(game);
    expect(run(game, { type: 'nextTurn' })).toBe(game);
    expect(run(game, { type: 'cancelResolving' })).toBe(game);
    expect(run(game, { type: 'move', id: 'dih', to: 'discard' })).toBe(game);
    expect(run(game, { type: 'move', id: 'dih', to: 'hand' })).toBe(game);
    expect(run(game, { type: 'batch', actions: [{ type: 'move', id: 'dih', to: 'discard' }] })).toBe(game);
  });

  it('goes back to the hand, with no record, on the one undo of its use and its stages', () => {
    // The stages amend the use's entry while it is the last, so one undo takes back the use and every stage.
    const done = run(used(), { type: 'effectStep' });
    const back = gameReducer(done, { type: 'undo' });
    expect(ids(back.table.hand)).toEqual(['dih']);
    expect(back.table.resolving).toEqual([]);
    expect(back.table.effect).toBeUndefined();
    // The redo brings back the end: the card in the discard pile.
    expect(ids(gameReducer(back, { type: 'redo' }).table.discard)).toEqual(['dih']);
  });

  it('comes back to the zone, with its record, on an undo of a stage with an entry of its own', () => {
    // A later action ends the run of amends: the last stage goes into its own `orderEffect` entry.
    const game = run(used(), { type: 'adjustScore', delta: 1 });
    const done = run(game, { type: 'effectStep' });
    expect(done.log.at(-1)?.kind).toBe('orderEffect');
    expect(ids(done.table.discard)).toEqual(['dih']);
    const undone = gameReducer(done, { type: 'undo' });
    expect(ids(undone.table.resolving)).toEqual(['dih']);
    expect(undone.table.effect).toEqual(game.table.effect);
    expect(effectSubjectOf(undone)?.kind).toBe('order');
  });

  it('carries on after a save in the middle of its stages', () => {
    const game = used();
    const json = JSON.stringify(toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log));
    const restored = fromSavedGame(json, deck)!;
    expect(ids(restored.table.resolving)).toEqual(['dih']);
    expect(restored.table.effect).toEqual(game.table.effect);
    expect(effectSubjectOf(restored)?.stage.lead.kind).toBe('draw');
    const done = run(restored, { type: 'effectStep' });
    expect(ids(done.table.discard)).toEqual(['dih']);
    expect(done.table.resolving).toEqual([]);
  });

  it('finishes a save from before #2595, whose interrupt is already in the discard pile, and leaves it there', () => {
    const game = used();
    // As the use left it before #2595: the interrupt in the discard pile, the order in progress, no resolving record.
    const { resolving: _record, ...effect } = game.table.effect!;
    const old: GameState = {
      ...game,
      table: { ...game.table, resolving: [], discard: game.table.resolving, effect },
    };
    const json = JSON.stringify(toSavedGame(old.table, deck, 'builder', undefined, undefined, old.log));
    const restored = fromSavedGame(json, deck)!;
    expect(effectSubjectOf(restored)?.kind).toBe('order');
    const done = run(restored, { type: 'effectStep' });
    expect(ids(done.table.discard)).toEqual(['dih']);
    expect(ids(done.table.hand)).toEqual(['d1', 'd2']);
    expect(pendingOrderOf(done)).toBeNull();
  });
});

describe('an interrupt on top of a resolving event (#2595)', () => {
  // A hand-built table: These Are The Voyages resolving, at its first stage, with the interrupt's order used on top.
  const nested = (): GameState => {
    const game = used();
    const effect = game.table.effect!;
    return {
      ...game,
      table: {
        ...game.table,
        resolving: [card('tatv', VOYAGES), ...game.table.resolving],
        effect: { ...effect, resolving: [{ id: 'tatv', steps: [] }, ...effect.resolving!] },
      },
    };
  };

  it('resolves first, then the event beneath is the top again at its stage', () => {
    const game = nested();
    expect(effectSubjectOf(game)?.kind).toBe('order');
    const done = run(game, { type: 'effectStep' });
    expect(ids(done.table.resolving)).toEqual(['tatv']);
    expect(ids(done.table.discard)).toEqual(['dih']);
    expect(done.table.effect?.resolving).toEqual([{ id: 'tatv', steps: [] }]);
    const subject = effectSubjectOf(done);
    expect(subject?.kind === 'resolving' && subject.name).toBe('These Are The Voyages');
    expect(recordStepName(resolveStageOf(done)!.lead)).toBe('draw');
  });

  it('puts the card on top though a plain move into the zone stays refused', () => {
    const t = nested().table;
    const withHand = { ...t, hand: [card('x', FILLER)] };
    expect(tableReducer(withHand, { type: 'move', id: 'x', to: 'resolving' })).toBe(withHand);
  });
});

// Issue #2659: the order's panel is the resolving event's. Its Cancel before the first step takes back the use whole.
describe('the Cancel of an order before its first step (#2659)', () => {
  it('returns the interrupt to the hand, unstops the personnel of its cost and takes its entry out of the log', () => {
    const start = initialGameState(table());
    const game = used();
    expect(orderCancellable(game)).toBe(true);
    const cancelled = run(game, { type: 'cancelOrder' });
    expect(cancelled.table).toEqual(start.table);
    expect(cancelled.log).toEqual([]);
    expect(cancelled.redo).toEqual([]);
    expect(pendingOrderOf(cancelled)).toBeNull();
  });

  it('is refused after the first step', () => {
    const start = initialGameState({ ...table([card('hb', HOMEWARD)]), score: 20 });
    const scored = run(start, { type: 'useOrder', id: 'hb', order: 0 }, { type: 'effectStep' });
    expect(ids(scored.table.resolving)).toEqual(['hb']);
    expect(orderCancellable(scored)).toBe(false);
    expect(run(scored, { type: 'cancelOrder' })).toBe(scored);
  });

  it('changes nothing with no order in progress', () => {
    const start = initialGameState(table());
    expect(run(start, { type: 'cancelOrder' })).toBe(start);
  });
});

describe('the use of an interrupt order is refused where the Play target shows none (#2659)', () => {
  it('in play and draw, and during another order', () => {
    const playAndDraw = initialGameState({ ...table(), segment: 'playAndDraw' });
    expect(run(playAndDraw, { type: 'useOrder', id: 'dih', order: 0, ids: ['lead'] })).toBe(playAndDraw);
    const during = run(initialGameState(table([card('dih', DEFEND), card('hb', HOMEWARD)])), {
      type: 'useOrder',
      id: 'dih',
      order: 0,
      ids: ['lead'],
    });
    expect(run(during, { type: 'useOrder', id: 'hb', order: 0 })).toBe(during);
  });
});
