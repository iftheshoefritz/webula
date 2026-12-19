import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { withEffectEnds } from '../../../app/decks/practice/game/effectInProgress';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { withSavedEffects } from '../../../app/decks/practice/savedEffectMigration';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';

// Issue #2220: the trigger in progress is a field of the table, `table.effect.trigger`. The take sets it, each stage
// advances it, the last stage, a skip and the end of the turn clear it; a save of version 3 takes it from its record
// once. Six of Ten Invalidation Drone's start-of-turn trigger has two stages: discard a card of cost 4 or more from
// hand, then download a card. The other cards are invented.

const card = (id: string, row: Record<string, unknown>, face: 'up' | 'down' = 'up'): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face,
});
const deckCard = (id: string, cost: string, face: 'up' | 'down' = 'down') =>
  card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost }, face);
const mission = (id: string, missiontype: string) => card(id, { type: 'mission', name: id, originalName: id, missiontype, quadrant: 'a' });
const SIX = card('six', {
  type: 'personnel',
  name: 'six of ten invalidation drone',
  originalName: 'Six of Ten Invalidation Drone',
  cost: '4',
  affiliation: 'federation',
});

const startTable = (): TableState => ({
  ...initialTableState,
  hand: [deckCard('p', '4', 'up'), deckCard('c', '1', 'up')],
  drawDeck: [deckCard('d1', '1'), deckCard('t', '5')],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? mission('hq', 'h') : i === 1 ? mission('far', 'p') : null,
    ships: [],
    awayTeam: i === 1 ? [SIX] : [],
    underMission: [],
  })),
});

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const turn = (): GameState => send(initialGameState(startTable()), { type: 'nextTurn' });
const take = (game: GameState): GameState => send(game, { type: 'useTrigger', target: pendingTriggersOf(game)[0].target });
const stageOf = (game: GameState) => pendingTriggerOf(game)?.stage.lead.kind;
const withoutTrigger = (table: TableState): TableState => {
  const { effect: _dropped, ...rest } = table;
  return rest;
};

describe('the trigger in progress on the table (#2220)', () => {
  it('is set by the take, with the entry of its triggerUsed, its offer and no step', () => {
    const start = turn();
    const target = pendingTriggersOf(start)[0].target;
    const taken = take(start);
    expect(taken.table.effect).toEqual({
      trigger: { entry: taken.log.length - 1, target, card: 'Six of Ten Invalidation Drone', steps: [] },
    });
    expect(stageOf(taken)).toBe('discard');
  });

  it('advances with each stage, and ends after the last one', () => {
    const discarded = send(take(turn()), { type: 'effectStep', ids: ['p'] });
    expect(discarded.table.effect?.trigger?.steps).toHaveLength(1);
    expect(pendingTriggerOf(discarded)?.steps).toBe(discarded.table.effect?.trigger?.steps);
    const downloaded = send(discarded, { type: 'effectStep', ids: ['t'] });
    expect(downloaded.table.effect).toBeUndefined();
    expect(pendingTriggerOf(downloaded)).toBeNull();
  });

  it('ends with Skip', () => {
    const skipped = send(take(turn()), { type: 'effectSkip' });
    expect(skipped.table.effect).toBeUndefined();
    expect(pendingTriggerOf(skipped)).toBeNull();
  });

  it('holds the turn while the trigger is in progress', () => {
    const taken = take(turn());
    expect(send(taken, { type: 'nextTurn' })).toBe(taken);
  });

  it('ends with the turn', () => {
    const taken = take(turn());
    expect(withEffectEnds(taken.table, { ...taken.table, segment: 'orders' })).toHaveProperty('effect');
    expect(withEffectEnds(taken.table, { ...taken.table, turn: taken.table.turn + 1 })).not.toHaveProperty('effect');
  });

  it('is no trigger when its entry is not that trigger', () => {
    const taken = take(turn());
    const trigger = taken.table.effect!.trigger!;
    expect(pendingTriggerOf({ ...taken, table: { ...taken.table, effect: { trigger: { ...trigger, entry: 0 } } } })).toBeNull();
    expect(
      pendingTriggerOf({ ...taken, table: { ...taken.table, effect: { trigger: { ...trigger, target: { ...trigger.target, row: 1 } } } } }),
    ).toBeNull();
  });

  it('comes back with an undo of one stage, and goes on with its redo', () => {
    const discarded = send(take(turn()), { type: 'effectStep', ids: ['p'] });
    const moved = send(discarded, { type: 'move', id: 'c', to: 'core' });
    const downloaded = send(moved, { type: 'effectStep', ids: ['t'] });
    expect(downloaded.log.map((e) => e.kind).slice(-3)).toEqual(['triggerUsed', 'move', 'triggerEffect']);
    const undone = send(downloaded, { type: 'undo' });
    expect(stageOf(undone)).toBe('download');
    const redone = send(undone, { type: 'redo' });
    expect(redone.table).toBe(downloaded.table);
    expect(pendingTriggerOf(redone)).toBeNull();
  });
});

describe('a save of version 3 (#2220)', () => {
  // A save of version 3 had no `table.effect.trigger`: the field is taken back out of each table of today.
  const asVersion3 = (game: GameState): GameState => ({
    ...game,
    table: withoutTrigger(game.table),
    undo: game.undo.map(withoutTrigger),
    redo: game.redo.map((s) => ({ ...s, table: withoutTrigger(s.table) })),
  });

  it('restores mid-trigger with the trigger in progress, on the table and each undo snapshot, from its record', () => {
    const discarded = send(take(turn()), { type: 'effectStep', ids: ['p'] });
    const moved = send(discarded, { type: 'move', id: 'c', to: 'core' });
    const restored = withSavedEffects(asVersion3(moved), 3);
    expect(restored.table.effect).toEqual(moved.table.effect);
    expect(restored.undo.map((t) => t.effect)).toEqual(moved.undo.map((t) => t.effect));
    expect(stageOf(restored)).toBe('download');
  });

  it('restores the redo tables with theirs', () => {
    const discarded = send(take(turn()), { type: 'effectStep', ids: ['p'] });
    const undone = send(send(discarded, { type: 'move', id: 'c', to: 'core' }), { type: 'undo' });
    const restored = withSavedEffects(asVersion3(undone), 3);
    expect(restored.redo.map((s) => s.table.effect)).toEqual(undone.redo.map((s) => s.table.effect));
  });

  it('restores with no field when no trigger was in progress', () => {
    const skipped = send(take(turn()), { type: 'effectSkip' });
    expect(withSavedEffects(asVersion3(skipped), 3).table).not.toHaveProperty('effect');
  });
});
