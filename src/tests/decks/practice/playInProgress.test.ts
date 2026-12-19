import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { withSavedEffects } from '../../../app/decks/practice/savedEffectMigration';

// Issue #2220: the plays of the play and draw segment are a field of the table, `table.effect.plays`, latest last,
// each with the record of its "when you play" effect. The reducer adds each play, advances its record, takes out a
// cancelled play, and the end of the segment clears them; a save of version 4 takes them from its record once.
// Invented cards, but Tain's title, the key of his model: draw up to 3, then discard 2.

const card = (id: string, row: Record<string, unknown>, face: 'up' | 'down' = 'up'): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face,
});
const personnel = (id: string, name: string) => card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '3' });
const TAIN = personnel('tain', 'Enabran Tain "Retired" Spymaster');
const OTHER = personnel('other', 'Plain Personnel');
const EVENT = card('ev', { type: 'event', name: 'plain event', originalName: 'Plain Event', cost: '1' });
const mission = (i: number, type: string) =>
  card(`m${i}`, {
    type: 'mission',
    name: `mission ${i}`,
    originalName: `Mission ${i}`,
    missiontype: type,
    skills: 'intelligence, security, and cunning>30',
  });

const startTable = (): TableState => ({
  ...initialTableState,
  hand: [card('h1', { type: 'equipment', name: 'tricorder', originalName: 'Tricorder', cost: '1' }), TAIN, OTHER, EVENT],
  drawDeck: Array.from({ length: 10 }, (_, i) =>
    card(`d${i + 1}`, { type: 'event', name: `card d${i + 1}`, originalName: `Card d${i + 1}`, cost: '1' }, 'down'),
  ),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 4 ? mission(i, 'h') : mission(i, 'p'),
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
});

const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const play = (game: GameState, id: string): GameState => send(game, { type: 'move', id, to: AWAY_TEAM });
const played = (): GameState => play(initialGameState(startTable()), 'tain');
const stageOf = (game: GameState) => pendingPlayEffectOf(game)?.stage.lead.kind;

describe('the plays of the segment on the table (#2220)', () => {
  it('a play adds itself, with its target, its card, its place and no step', () => {
    const game = played();
    expect(game.table.effect).toEqual({
      plays: [
        {
          target: { entry: 0, move: 0, card: 0 },
          card: 'Enabran Tain "Retired" Spymaster',
          to: game.log[0].kind === 'move' ? game.log[0].moves[0].to : undefined,
          steps: [],
        },
      ],
    });
    expect(stageOf(game)).toBe('draw');
  });

  it('advances with each stage, and holds every step after the last one', () => {
    const drew = send(played(), { type: 'effectStep', count: 1 });
    expect(drew.table.effect?.plays?.[0].steps).toHaveLength(1);
    expect(stageOf(drew)).toBe('discard');
    const done = send(drew, { type: 'effectStep', ids: ['h1', 'd1'] });
    expect(done.table.effect?.plays?.[0].steps).toHaveLength(2);
    expect(pendingPlayEffectOf(done)).toBeNull();
  });

  it('ends with Skip', () => {
    const skipped = send(played(), { type: 'effectSkip' });
    expect(pendingPlayEffectOf(skipped)).toBeNull();
    expect(skipped.table.effect?.plays?.[0].steps.every((s) => 'skipped' in s)).toBe(true);
  });

  it('ends with a later play, which goes last', () => {
    const later = play(played(), 'other');
    expect(later.table.effect?.plays?.map((p) => p.card)).toEqual(['Enabran Tain "Retired" Spymaster', 'Plain Personnel']);
    expect(pendingPlayEffectOf(later)).toBeNull();
  });

  it('comes back when a Cancel takes the later play out', () => {
    const resolving = send(played(), { type: 'move', id: 'ev', to: 'resolving' });
    expect(resolving.table.effect?.plays).toHaveLength(2);
    expect(pendingPlayEffectOf(resolving)).toBeNull();
    const cancelled = send(resolving, { type: 'cancelResolving' });
    expect(cancelled.table.effect?.plays?.map((p) => p.card)).toEqual(['Enabran Tain "Retired" Spymaster']);
    expect(stageOf(cancelled)).toBe('draw');
  });

  it('ends when the card leaves the table', () => {
    const left = send(played(), { type: 'move', id: 'tain', to: 'discard' });
    expect(pendingPlayEffectOf(left)).toBeNull();
  });

  it('ends with the play and draw segment, which clears the plays', () => {
    const skipped = send(played(), { type: 'effectSkip' });
    const advanced = send(skipped, { type: 'advanceSegment' });
    expect(advanced.table.segment).toBe('orders');
    expect(advanced.table.effect).toBeUndefined();
  });

  it('holds the turn while the effect is pending', () => {
    const game = played();
    expect(send(game, { type: 'advanceSegment' })).toBe(game);
  });

  it('comes back with an undo of one stage, and goes on with its redo', () => {
    const drew = send(
      send(send(played(), { type: 'correctCharge', target: { entry: 0, move: 0, card: 0 }, cost: 2 }), { type: 'effectStep', count: 1 }),
      { type: 'effectStep', ids: ['h1', 'd1'] },
    );
    expect(drew.log.map((e) => e.kind)).toEqual(['move', 'chargeCorrected', 'playEffect']);
    const undone = send(drew, { type: 'undo' });
    expect(stageOf(undone)).toBe('draw');
    const redone = send(undone, { type: 'redo' });
    expect(redone.table).toBe(drew.table);
    expect(pendingPlayEffectOf(redone)).toBeNull();
  });
});

describe('a save of version 4 (#2220)', () => {
  const withoutEffect = (table: TableState): TableState => {
    const { effect: _dropped, ...rest } = table;
    return rest;
  };
  const asVersion4 = (game: GameState): GameState => ({
    ...game,
    table: withoutEffect(game.table),
    undo: game.undo.map(withoutEffect),
    redo: game.redo.map((s) => ({ ...s, table: withoutEffect(s.table) })),
  });

  it('restores mid-effect with the plays of the segment, on the table and each undo snapshot, from its record', () => {
    const corrected = send(send(played(), { type: 'correctCharge', target: { entry: 0, move: 0, card: 0 }, cost: 2 }), {
      type: 'effectStep',
      count: 1,
    });
    const later = send(corrected, { type: 'move', id: 'ev', to: 'resolving' });
    const cancelled = send(later, { type: 'cancelResolving' });
    const restored = withSavedEffects(asVersion4(cancelled), 4);
    expect(restored.table.effect).toEqual(cancelled.table.effect);
    expect(restored.undo.map((t) => t.effect)).toEqual(cancelled.undo.map((t) => t.effect));
    expect(stageOf(restored)).toBe('discard');
  });

  it('restores the redo tables with theirs', () => {
    const undone = send(send(played(), { type: 'move', id: 'ev', to: 'resolving' }), { type: 'undo' });
    const restored = withSavedEffects(asVersion4(undone), 4);
    expect(restored.redo.map((s) => s.table.effect)).toEqual(undone.redo.map((s) => s.table.effect));
  });

  it('restores with no field outside the play and draw segment', () => {
    const advanced = send(send(played(), { type: 'effectSkip' }), { type: 'advanceSegment' });
    expect(withSavedEffects(asVersion4(advanced), 4).table).not.toHaveProperty('effect');
  });
});
