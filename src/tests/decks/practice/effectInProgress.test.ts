import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { fromSavedGame, toSavedGame, toSavedHistory } from '../../../app/decks/practice/savedGame';
import { DeckList } from '../../../types';

// Issue #2220: the order in progress is a field of the table, `table.effect.order`. The model sets it on the use,
// advances it on each stage, and clears it at each end; a save of version 2 takes it from its record once.
// Invented cards under the title of the order registry's Indebtedness: draw a card, then discard a card from hand.

const row = (collectorsinfo: string, type: string, name: string) => ({
  collectorsinfo,
  imagefile: collectorsinfo,
  type,
  name: name.toLowerCase(),
  originalName: name,
  cost: '1',
});
const ROWS = {
  debt: row('9E1', 'event', 'Indebtedness'),
  filler: row('9E2', 'event', 'Invented Filler'),
  ship: row('9S1', 'ship', 'Invented Ship'),
  mission: { ...row('9M1', 'mission', 'Invented Mission'), missiontype: 'p' },
};
const deck: DeckList = {
  debt: { count: 1, row: ROWS.debt },
  filler: { count: 4, row: ROWS.filler },
  ship: { count: 2, row: ROWS.ship },
  mission: { count: 1, row: ROWS.mission },
};
const inst = (id: string, card: Record<string, unknown>, face: 'up' | 'down' = 'up'): CardInstance => ({
  id,
  card: { ...card } as CardInstance['card'],
  face,
});

const startTable = (): TableState => ({
  ...initialTableState,
  segment: 'orders',
  core: [inst('card-1', ROWS.debt)],
  hand: [inst('card-2', ROWS.ship), inst('card-3', ROWS.ship)],
  drawDeck: [1, 2, 3, 4].map((n) => inst(`card-${n + 3}`, ROWS.filler, 'down')),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? inst('card-8', ROWS.mission) : null,
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
});

const run = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const play = (actions: GameAction[], start = initialGameState(startTable())): GameState => actions.reduce(run, start);
const USE: GameAction = { type: 'useOrder', id: 'card-1', order: 0 };
const stageOf = (game: GameState) => pendingOrderOf(game)?.stage.lead.kind;

describe('the order in progress on the table (#2220)', () => {
  it('is set by the use, with the entry of its orderUsed and no step', () => {
    const used = play([USE]);
    expect(used.table.effect).toEqual({ order: { entry: 0, id: 'card-1', card: 'Indebtedness', order: 0, steps: [] } });
    expect(stageOf(used)).toBe('draw');
  });

  it('advances with each stage, and ends after the last one', () => {
    const drew = play([USE, { type: 'effectStep' }]);
    expect(drew.table.effect?.order?.steps).toEqual([{ step: 'draw', count: 1 }]);
    expect(stageOf(drew)).toBe('discard');
    const done = run(drew, { type: 'effectStep', ids: ['card-2'] });
    expect(done.table.effect).toBeUndefined();
    expect(pendingOrderOf(done)).toBeNull();
  });

  it('ends with Skip and Done', () => {
    const skipped = play([USE, { type: 'effectSkip' }]);
    expect(skipped.table.effect).toBeUndefined();
    expect(pendingOrderOf(skipped)).toBeNull();
  });

  it('ends with the orders segment', () => {
    const used = play([USE]);
    // Its card gone from the table, the order no longer holds the turn, and the end of the segment clears the field.
    const gone = { ...used, table: { ...used.table, core: [] } };
    expect(pendingOrderOf(gone)).toBeNull();
    const advanced = run(gone, { type: 'advanceSegment' });
    expect(advanced.table.segment).not.toBe('orders');
    expect(advanced.table.effect).toBeUndefined();
  });

  it('holds the turn while the order is in progress', () => {
    const used = play([USE]);
    expect(run(used, { type: 'advanceSegment' })).toBe(used);
  });

  it('comes back with an undo of one stage, and goes on with its redo', () => {
    // A stage after another entry is an `orderEffect` entry of its own, which one undo takes back.
    const drew = play([USE, { type: 'move', id: 'card-3', to: 'core' }, { type: 'effectStep' }]);
    expect(drew.log.map((e) => e.kind)).toEqual(['orderUsed', 'move', 'orderEffect']);
    expect(stageOf(drew)).toBe('discard');
    const undone = run(drew, { type: 'undo' });
    expect(undone.table.effect?.order?.steps).toEqual([]);
    expect(stageOf(undone)).toBe('draw');
    const redone = run(undone, { type: 'redo' });
    expect(redone.table).toBe(drew.table);
    expect(stageOf(redone)).toBe('discard');
  });
});

describe('a save of version 2 (#2220)', () => {
  // The save of version 2 had no `table.effect`: the version and the field are taken back out of a save of today.
  const savedV2 = (game: GameState): string => {
    const save = toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log);
    const { effect: _dropped, ...table } = save.table;
    return JSON.stringify({ ...save, version: 2, table });
  };
  const historyV2 = (game: GameState): string => {
    const stripped = (t: TableState): TableState => {
      const { effect: _dropped, ...rest } = t;
      return rest;
    };
    return toSavedHistory(
      {
        ...game,
        table: stripped(game.table),
        undo: game.undo.map(stripped),
        redo: game.redo.map((s) => ({ ...s, table: stripped(s.table) })),
      },
      deck,
    );
  };

  it('restores mid-order with the order in progress, from its record', () => {
    const drew = play([USE, { type: 'move', id: 'card-3', to: 'core' }, { type: 'effectStep' }]);
    const restored = fromSavedGame(savedV2(drew), deck, historyV2(drew))!;
    expect(restored.table.effect).toEqual(drew.table.effect);
    const game: GameState = { table: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo };
    expect(stageOf(game)).toBe('discard');
    // The undo snapshots take theirs from the record as it stood before their entry.
    expect(restored.undo.map((t) => t.effect)).toEqual(drew.undo.map((t) => t.effect));
    expect(stageOf(run(game, { type: 'undo' }))).toBe('draw');
  });

  it('restores the redo tables with theirs', () => {
    const drew = play([USE, { type: 'move', id: 'card-3', to: 'core' }, { type: 'effectStep' }]);
    const undone = run(drew, { type: 'undo' });
    const restored = fromSavedGame(savedV2(undone), deck, historyV2(undone))!;
    expect(restored.redo.map((s) => s.table.effect)).toEqual(undone.redo.map((s) => s.table.effect));
  });

  it('restores with no field when no effect was in progress', () => {
    const done = play([USE, { type: 'effectStep' }, { type: 'effectStep', ids: ['card-2'] }]);
    const restored = fromSavedGame(savedV2(done), deck)!;
    expect(restored.table).not.toHaveProperty('effect');
  });

  it('keeps the order of a save of version 3 as it is', () => {
    const used = play([USE]);
    const save = { ...toSavedGame(used.table, deck, 'builder', undefined, undefined, used.log), version: 3 };
    const restored = fromSavedGame(JSON.stringify(save), deck)!;
    expect(restored.table.effect).toEqual(used.table.effect);
  });

  it('keeps the field of a save of today as it is', () => {
    const used = play([USE]);
    const restored = fromSavedGame(JSON.stringify(toSavedGame(used.table, deck, 'builder', undefined, undefined, used.log)), deck)!;
    expect(restored.table.effect).toEqual(used.table.effect);
  });
});
