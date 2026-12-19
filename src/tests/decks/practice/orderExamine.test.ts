import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderModelOf } from '../../../lib/orderModels';

// Issue #2017: the orders that examine the top of the draw deck and put the cards back, on top in the player's
// order (Seven of Nine Efficient Analyst) or on the top or the bottom (Foresight). Invented cards under the titles
// of the registry.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const deckCard = (id: string) => card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' }, { face: 'down' });
const person = (id: string, name: string, affiliation: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation });

const SEVEN = person('seven', 'Seven of Nine Efficient Analyst', 'federation');
const DRONE = person('drone', 'Drone', 'borg');
const FORESIGHT = card('foresight', { type: 'event', name: 'foresight', originalName: 'Foresight', cost: '0' });

function table(drawDeck: number, extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: Array.from({ length: drawDeck }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' }) : null,
      ships: [],
      awayTeam: i === 0 ? [SEVEN, DRONE] : [],
      underMission: [],
    })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const deckIds = (game: GameState) => game.table.drawDeck.map((c) => c.id);
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('the examine rows (#2017)', () => {
  it('model Seven on top and Foresight on the top or bottom, taking nothing', () => {
    expect(orderModelOf('Seven of Nine Efficient Analyst', 0)?.steps).toEqual([
      { kind: 'examine', count: 2, take: { kind: 'fixed', count: 0 }, mustTake: false, rest: 'topOrdered' },
    ]);
    expect(orderModelOf('Seven of Nine Efficient Analyst', 1)?.steps).toEqual([
      { kind: 'exchange', original: { place: { kind: 'hand' }, pick: 'player' }, replacement: { place: { kind: 'drawDeckTop' } } },
    ]);
    expect(orderModelOf('Foresight', 0)?.steps[0]).toMatchObject({ kind: 'examine', count: 1, rest: 'topOrBottom' });
  });
});

describe("Seven of Nine Efficient Analyst's order (#2017)", () => {
  const start = initialGameState(table(5));
  const used = dispatch(start, { type: 'useOrder', id: 'seven', order: 0 });

  it('puts the top two back on top in the chosen order, and one undo restores the deck', () => {
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('examine');
    const done = dispatch(used, { type: 'effectStep', take: [], top: ['d2', 'd1'] });
    expect(deckIds(done)).toEqual(['d2', 'd1', 'd3', 'd4', 'd5']);
    expect(done.table.hand).toEqual(start.table.hand);
    expect(pendingOrderOf(done)).toBeNull();
    expect(lastText(done)).toBe("Used Seven of Nine Efficient Analyst's order: examined 2 cards, put 2 back on top");
    expect(done.log.every(isRecordEntry)).toBe(true);
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
  });

  it('accepts the order unchanged', () => {
    expect(deckIds(dispatch(used, { type: 'effectStep', take: [], top: ['d1', 'd2'] }))).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
  });

  it('examines one card of a deck of one, and runs with no effect on an empty deck', () => {
    const one = dispatch(initialGameState(table(1)), { type: 'useOrder', id: 'seven', order: 0 });
    const doneOne = dispatch(one, { type: 'effectStep', take: [], top: ['d1'] });
    expect(deckIds(doneOne)).toEqual(['d1']);
    expect(lastText(doneOne)).toBe("Used Seven of Nine Efficient Analyst's order: examined 1 card, put it back on top");
    const none = dispatch(initialGameState(table(0)), { type: 'useOrder', id: 'seven', order: 0 });
    const doneNone = dispatch(none, { type: 'effectStep', take: [], top: [] });
    expect(pendingOrderOf(doneNone)).toBeNull();
    expect(lastText(doneNone)).toBe("Used Seven of Nine Efficient Analyst's order: examined no card");
  });

  it('refuses a card missing or doubled, a card not examined, a take, and a bottom', () => {
    for (const input of [
      { take: [], top: ['d1'] },
      { take: [], top: ['d1', 'd1'] },
      { take: [], top: ['d1', 'd3'] },
      { take: ['d1'], top: ['d2'] },
      { take: [], top: ['d1'], bottom: ['d2'] },
      { top: ['d1', 'd2'] },
    ])
      expect(dispatch(used, { type: 'effectStep', ...input })).toBe(used);
  });
});

describe("Foresight's order (#2017)", () => {
  const start = initialGameState(table(3, { core: [FORESIGHT] }));

  it('stops only a [Bor] personnel', () => {
    expect(dispatch(start, { type: 'useOrder', id: 'foresight', order: 0, ids: ['seven'] })).toBe(start);
    const used = dispatch(start, { type: 'useOrder', id: 'foresight', order: 0, ids: ['drone'] });
    expect(used.table.missions[0].awayTeam.map((c) => c.stopped === true)).toEqual([false, true]);
  });

  it('keeps the deck on top, and moves the card to the very bottom on bottom; one undo unstops the drone', () => {
    const used = dispatch(start, { type: 'useOrder', id: 'foresight', order: 0, ids: ['drone'] });
    const top = dispatch(used, { type: 'effectStep', take: [], top: ['d1'], bottom: [] });
    expect(deckIds(top)).toEqual(['d1', 'd2', 'd3']);
    expect(lastText(top)).toBe("Used Foresight's order: stopped Drone, examined 1 card, put it back on top");
    const bottom = dispatch(used, { type: 'effectStep', take: [], top: [], bottom: ['d1'] });
    expect(deckIds(bottom)).toEqual(['d2', 'd3', 'd1']);
    expect(lastText(bottom)).toBe("Used Foresight's order: stopped Drone, examined 1 card, placed it on the bottom");
    expect(bottom.log.every(isRecordEntry)).toBe(true);
    const undone = dispatch(bottom, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.table.missions[0].awayTeam.some((c) => c.stopped)).toBe(false);
  });

  it('refuses the card on both ends', () => {
    const used = dispatch(start, { type: 'useOrder', id: 'foresight', order: 0, ids: ['drone'] });
    expect(dispatch(used, { type: 'effectStep', take: [], top: ['d1'], bottom: ['d1'] })).toBe(used);
  });
});

describe('the examine record (#2017)', () => {
  // The entry of a used order with a stop and an examine, as a JSON copy of the save, with its examine record replaced.
  const used = dispatch(initialGameState(table(3, { core: [FORESIGHT] })), { type: 'useOrder', id: 'foresight', order: 0, ids: ['drone'] });
  const done = dispatch(used, { type: 'effectStep', take: [], top: [], bottom: ['d1'] });
  const withExamine = (examine: Record<string, unknown>) => {
    const entry = JSON.parse(JSON.stringify(done.log[done.log.length - 1]));
    const steps = entry.effect.steps as Record<string, unknown>[];
    entry.effect.steps = steps.map((s) => (s.step === 'examine' ? examine : s));
    return entry;
  };

  it('validates with and without the count on top', () => {
    const valid = (examine: Record<string, unknown>) => {
      const entry = withExamine(examine);
      return isPlayEffectRecord(entry.effect) && isRecordEntry(entry);
    };
    expect(valid({ step: 'examine', taken: [], bottom: 0, top: 2 })).toBe(true);
    // An older record, of an examine that takes, has no `top`.
    expect(valid({ step: 'examine', taken: ['A'], bottom: 3 })).toBe(true);
    expect(valid({ step: 'examine', taken: [], bottom: 0, top: -1 })).toBe(false);
  });
});
