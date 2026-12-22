// The resolving zone is a list (#2594): the top card, the latest in, is the one whose effect runs, and each card keeps
// its own play and progress (`TableState.effect.resolving`), so a card beneath the top carries on where it stopped once
// it is the top again. The save of version 6 keeps the list, and a save of version 5 loads as a list. Invented cards,
// with the titles of the resolve models.
import { initialTableState, CardInstance, TableState, MISSION_SLOTS, tableReducer } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { effectSubjectOf, resolveStageOf } from '../../../app/decks/practice/game/pending';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { resolvingTopRecord } from '../../../app/decks/practice/game/effectInProgress';
import { turnCounters } from '../../../app/decks/practice/game/record/facts';
import { fromSavedGame, toSavedGame, toSavedHistory } from '../../../app/decks/practice/savedGame';
import { DeckList } from '../../../types';

const row = (id: string, fields: Record<string, unknown>) =>
  ({ collectorsinfo: id, imagefile: id, ...fields }) as unknown as CardInstance['card'];
const card = (id: string, r: CardInstance['card'], extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: r,
  face: 'up',
  ...extra,
});

const DATA = row('9P1', { type: 'personnel', name: 'data', originalName: 'Data', cost: '4', affiliation: 'federation' });
const TRICORDER = row('9E1', { type: 'equipment', name: 'tricorder', originalName: 'Tricorder', cost: '1' });
const FILLER = row('9V1', { type: 'event', name: 'filler', originalName: 'Filler', cost: '1' });
const VOYAGES = row('9V2', {
  type: 'event',
  name: 'these are the voyages',
  originalName: 'These Are The Voyages',
  cost: '1',
  gametext: 'draw.',
});
const MIRACLE = row('9V3', { type: 'event', name: 'miracle working', originalName: 'Miracle Working', cost: '2', gametext: 'draw.' });

const deck: DeckList = {
  data: { count: 1, row: DATA },
  tricorder: { count: 1, row: TRICORDER },
  filler: { count: 10, row: FILLER },
  voyages: { count: 1, row: VOYAGES },
  miracle: { count: 1, row: MIRACLE },
} as unknown as DeckList;

const table = (): TableState => ({
  ...initialTableState,
  hand: [card('h1', TRICORDER), card('tatv', VOYAGES), card('mw', MIRACLE)],
  drawDeck: Array.from({ length: 10 }, (_, i) => card(`d${i + 1}`, FILLER, { face: 'down' })),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: null,
    ships: [],
    awayTeam: i === 0 ? [card('data', DATA)] : [],
    underMission: [],
  })),
});

const run = (start: GameState, ...actions: GameAction[]): GameState =>
  actions.reduce((state, action) => gameReducer(state, withShuffleOrders(state.table, action, state.log)), start);

// These Are The Voyages played, and its first stage (the draw) taken: its next stage is the bottom.
const voyagesDrew = () =>
  run(initialGameState(table()), { type: 'move', id: 'tatv', to: 'resolving' }, { type: 'effectStep', personnelId: 'data' });

// A hand-built table with Miracle Working on top of These Are The Voyages, each with its own record: Miracle Working
// as played from the hand, at no stage yet.
const twoResolving = (): GameState => {
  const game = voyagesDrew();
  const mw = game.table.hand.find((c) => c.id === 'mw')!;
  const effect = game.table.effect!;
  return {
    ...game,
    table: {
      ...game.table,
      hand: game.table.hand.filter((c) => c.id !== 'mw'),
      resolving: [...game.table.resolving, mw],
      effect: { ...effect, resolving: [...effect.resolving!, { id: 'mw', steps: [] }] },
    },
  };
};

const stageName = (game: GameState) => {
  const stage = resolveStageOf(game);
  return stage ? recordStepName(stage.lead) : null;
};

describe('the record of a resolving card (#2594)', () => {
  it('holds the play of the move that put it in, and each stage taken', () => {
    const played = run(initialGameState(table()), { type: 'move', id: 'tatv', to: 'resolving' });
    expect(resolvingTopRecord(played.table)).toEqual({ id: 'tatv', play: { entry: 0, move: 0, card: 0 }, steps: [] });
    const drew = run(played, { type: 'effectStep', personnelId: 'data' });
    expect(resolvingTopRecord(drew.table)).toMatchObject({ id: 'tatv', play: { entry: 0, move: 0, card: 0 } });
    expect(resolvingTopRecord(drew.table)?.steps.map((s) => s.step)).toEqual(['draw']);
    expect(stageName(drew)).toBe('bottom');
  });

  it('goes with the card: the finish, a Cancel and an undo of the play leave none', () => {
    const drew = voyagesDrew();
    const finished = run(drew, { type: 'effectStep', ids: ['d1', 'd2', 'd3'] });
    expect(finished.table.resolving).toEqual([]);
    expect(finished.table.effect?.resolving).toBeUndefined();
    const played = run(initialGameState(table()), { type: 'move', id: 'tatv', to: 'resolving' });
    expect(run(played, { type: 'cancelResolving' }).table.effect?.resolving).toBeUndefined();
    expect(gameReducer(played, { type: 'undo' }).table.effect?.resolving).toBeUndefined();
    expect(gameReducer(gameReducer(played, { type: 'undo' }), { type: 'redo' }).table.effect?.resolving).toEqual([
      { id: 'tatv', play: { entry: 0, move: 0, card: 0 }, steps: [] },
    ]);
  });

  it('starts fresh for a card that comes back', () => {
    const cancelled = run(voyagesDrew(), { type: 'cancelResolving' });
    const again = run(cancelled, { type: 'move', id: 'tatv', to: 'resolving' });
    expect(resolvingTopRecord(again.table)?.steps).toEqual([]);
    expect(stageName(again)).toBe('draw');
  });
});

describe('two cards in the resolving zone (#2594)', () => {
  it('runs only the top card, and the card beneath keeps its stage', () => {
    const game = twoResolving();
    const subject = effectSubjectOf(game);
    expect(subject?.kind === 'resolving' && subject.name).toBe('Miracle Working');
    expect(stageName(game)).toBe('draw');
    const drew = run(game, { type: 'effectStep' });
    expect(drew.table.resolving.map((c) => c.id)).toEqual(['tatv', 'mw']);
    expect(drew.table.effect?.resolving?.map((r) => [r.id, r.steps.map((s) => s.step)])).toEqual([
      ['tatv', ['draw']],
      ['mw', ['draw']],
    ]);
    expect(stageName(drew)).toBe('bottom');
  });

  it('gives the card beneath its next stage once the top finishes', () => {
    const drew = run(twoResolving(), { type: 'effectStep' });
    const finished = run(drew, { type: 'effectStep', ids: ['d1', 'd2', 'd3'] });
    expect(finished.table.resolving.map((c) => c.id)).toEqual(['tatv']);
    expect(finished.table.discard.map((c) => c.id)).toEqual(['mw']);
    expect(stageName(finished)).toBe('bottom');
    // These Are The Voyages carries on from its own record, and ends in the discard pile.
    const done = run(finished, { type: 'effectStep', ids: ['d4', 'd5', 'd6'] });
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['mw', 'tatv']);
  });

  it('cancels only the top card, with its own play, and the card beneath is the top at its stage', () => {
    const game = twoResolving();
    const cancelled = run(game, { type: 'cancelResolving' });
    expect(cancelled.table.resolving.map((c) => c.id)).toEqual(['tatv']);
    expect(cancelled.table.hand.map((c) => c.id)).toContain('mw');
    // Miracle Working had no play: its Cancel refunds nothing, and These Are The Voyages' play stands.
    expect(cancelled.log[cancelled.log.length - 1]).not.toHaveProperty('target');
    expect(turnCounters(cancelled.log, 1).spent).toBe(1);
    expect(stageName(cancelled)).toBe('bottom');
  });

  it('refuses a move into the zone, and the turn waits, while the list is not empty', () => {
    const t = twoResolving().table;
    const withHand = { ...t, hand: [...t.hand, card('x', VOYAGES)] };
    expect(tableReducer(withHand, { type: 'move', id: 'x', to: 'resolving' })).toBe(withHand);
    expect(tableReducer(t, { type: 'advanceSegment' })).toBe(t);
    expect(tableReducer(t, { type: 'nextTurn' })).toBe(t);
  });
});

describe('the save of the resolving zone (#2594)', () => {
  it('keeps a list of two cards and the record of each through a save', () => {
    const game = run(twoResolving(), { type: 'effectStep' });
    const json = JSON.stringify(toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log));
    const restored = fromSavedGame(json, deck)!;
    expect(restored.table.resolving.map((c) => c.id)).toEqual(['tatv', 'mw']);
    expect(restored.table.effect?.resolving).toEqual(game.table.effect?.resolving);
    expect(stageName(restored)).toBe('bottom');
  });

  // A save as version 5 wrote it: `resolving` one card or null, in the table and in the history's deltas, and no
  // record of the resolving card.
  const asVersion5 = (game: GameState) => {
    const single = (value: unknown) => (Array.isArray(value) ? (value[0] ?? null) : value);
    const withoutRecord = (effect: any) => {
      if (!effect) return effect;
      const { resolving: _r, ...rest } = effect;
      return Object.keys(rest).length ? rest : undefined;
    };
    const saved: any = toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log);
    saved.version = 5;
    saved.table.resolving = single(saved.table.resolving);
    saved.table.effect = withoutRecord(saved.table.effect);
    if (!saved.table.effect) delete saved.table.effect;
    const history = JSON.parse(toSavedHistory(game, deck));
    for (const delta of [...history.undo, ...history.redo.map((s: any) => s.delta)]) {
      for (const field of ['resolving', 'effect'] as const) {
        const sides = delta.f[field];
        if (!sides) continue;
        for (const side of sides) if ('v' in side) side.v = field === 'resolving' ? single(side.v) : withoutRecord(side.v);
      }
    }
    return { json: JSON.stringify(saved), history: JSON.stringify(history) };
  };

  it('loads a save of version 5 mid-resolve as a list of that card at the same stage, its undo history included', () => {
    const game = voyagesDrew();
    const { json, history } = asVersion5(game);
    const restored = fromSavedGame(json, deck, history)!;
    expect(restored.table.resolving.map((c) => c.id)).toEqual(['tatv']);
    expect(resolvingTopRecord(restored.table)).toMatchObject({ id: 'tatv', play: { entry: 0, move: 0, card: 0 } });
    const state: GameState = { table: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo };
    expect(stageName(state)).toBe('bottom');
    // One undo goes back to before the draw, with the card still resolving at its first stage.
    const undone = gameReducer(state, { type: 'undo' });
    expect(undone.table.resolving.map((c) => c.id)).toEqual(['tatv']);
    expect(stageName(undone)).toBe('draw');
    // The next stage applies, and a Cancel of the restored card refunds its play.
    expect(run(state, { type: 'effectStep', ids: ['d1', 'd2', 'd3'] }).table.resolving).toEqual([]);
    expect(turnCounters(run(state, { type: 'cancelResolving' }).log, 1).spent).toBe(0);
  });

  it('loads a save of version 5 with nothing resolving as an empty list', () => {
    const { json } = asVersion5(initialGameState(table()));
    expect(JSON.parse(json).table.resolving).toBeNull();
    expect(fromSavedGame(json, deck)!.table.resolving).toEqual([]);
  });
});
