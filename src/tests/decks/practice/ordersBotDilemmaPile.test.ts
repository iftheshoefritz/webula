import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shownEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { fromSavedGame, toSavedGame, toSavedHistory } from '../../../app/decks/practice/savedGame';
import type { DeckList } from '../../../types';
import { costPayable, orderCardsOf, revealedDilemmasOf } from '../../../app/decks/practice/orders';
import { orderModelOf, orderModelsOf } from '../../../lib/orderModels';
import { draftOf } from '../../../lib/cardDrafts';
import { clausesOf } from '../../../lib/modelCoverage';
import { cardRows } from '../../lib/backlogData';

// Issue #2026: the orders on an opponent's dilemma pile, Krim Thoughtful Tactician and Joachim Sensible Challenger,
// offered in a bot game only, where the table's dilemma pile is the bot's. Invented personnel and dilemmas, under the
// titles of the two orders.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'bajoran' }, extra);
const dilemma = (id: string, name: string, face: CardInstance['face'] = 'down') =>
  card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name, cost: '1' }, { face });
const mission = (i: number, type: 'p' | 's') =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: type });

const KRIM = person('krim', 'Krim Thoughtful Tactician');
const JOACHIM = person('joachim', 'Joachim Sensible Challenger');

// Slot 0 a planet, slot 1 a space mission, slot 2 a planet; `completed` and `under` by slot.
function table(opts: {
  score?: number;
  bot?: boolean;
  completed?: number[];
  under?: Record<number, CardInstance[]>;
  pile?: CardInstance[];
  awayTeam?: CardInstance[];
}): TableState {
  const types: ('p' | 's')[] = ['p', 's', 'p'];
  return {
    ...initialTableState,
    segment: 'orders',
    score: opts.score ?? 5,
    ...(opts.bot === false ? {} : { opponent: 'bot' as const }),
    dilemmaPile: opts.pile ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 3 ? mission(i, types[i]) : null,
      ships: [],
      awayTeam: i === 0 ? (opts.awayTeam ?? [KRIM, JOACHIM]) : [],
      underMission: opts.under?.[i] ?? [],
      ...(opts.completed?.includes(i) ? { completed: true } : {}),
    })),
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const offered = (game: GameState) => availableOrdersOf(game).map((o) => o.name);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const sorted = (list: string[]) => [...list].sort();

// The bot's pile: two Echoes, a Trap and a Riddle.
const PILE = () => [
  dilemma('e1', 'Invented Echoes'),
  dilemma('t1', 'Invented Trap'),
  dilemma('e2', 'Invented Echoes'),
  dilemma('r1', 'Invented Riddle'),
];

describe("the orders on the bot's dilemma pile are offered in a bot game only (#2026)", () => {
  it('neither order is a card order on a table with no opponent, and both are in a bot game', () => {
    expect(orderCardsOf(table({ bot: false })).map((o) => o.name)).toEqual([]);
    expect(orderCardsOf(table({})).map((o) => o.name)).toEqual(['Krim Thoughtful Tactician', 'Joachim Sensible Challenger']);
    expect(offered(initialGameState(table({ bot: false })))).toEqual([]);
    expect(dispatch(initialGameState(table({ bot: false })), { type: 'useOrder', id: 'krim', order: 0 }).log).toEqual([]);
  });
});

describe('the cost "stop this personnel" (#2026): Krim Thoughtful Tactician', () => {
  it('stops Krim and takes 5 points in one payment', () => {
    const used = dispatch(initialGameState(table({ score: 7, completed: [0], pile: PILE() })), { type: 'useOrder', id: 'krim', order: 0 });
    expect(used.table.score).toBe(2);
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'krim')?.stopped).toBe(true);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('takeNamedDilemmas');
    expect(lastText(used)).toBe("Used Krim Thoughtful Tactician's order: lost 5 points, stopped Krim Thoughtful Tactician");
  });

  it('is not offered, and refused, when Krim is already stopped or the score is 0', () => {
    const stopped = table({ awayTeam: [{ ...KRIM, stopped: true }] });
    const cost = orderModelsOf('Krim Thoughtful Tactician')[0].cost;
    expect(costPayable(stopped, cost, 'krim')).toBe(false);
    expect(offered(initialGameState(stopped))).toEqual([]);
    const start = initialGameState(stopped);
    expect(dispatch(start, { type: 'useOrder', id: 'krim', order: 0 })).toBe(start);
    const broke = initialGameState(table({ score: 0 }));
    expect(offered(broke)).toEqual([]);
    expect(dispatch(broke, { type: 'useOrder', id: 'krim', order: 0 })).toBe(broke);
  });

  it('is drafted from the text', () => {
    expect(draftOf('order', 'Order - Stop this personnel to draw a card.')?.row).toMatchObject({
      cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
    });
  });
});

describe("Krim's take: each copy of the named dilemma beneath your completed mission, then the shuffle", () => {
  const used = (opts: Parameters<typeof table>[0]) =>
    dispatch(initialGameState(table({ pile: PILE(), ...opts })), { type: 'useOrder', id: 'krim', order: 0 });

  it('moves every copy, and only the copies, beneath the one completed mission, and shuffles the rest face down', () => {
    const start = used({ completed: [1] });
    const done = dispatch(start, { type: 'effectStep', name: 'Invented Echoes' });
    expect(ids(done.table.missions[1].underMission)).toEqual(['e1', 'e2']);
    expect(done.table.missions[1].underMission.every((c) => c.face === 'up')).toBe(true);
    expect(sorted(ids(done.table.dilemmaPile))).toEqual(['r1', 't1']);
    expect(done.table.dilemmaPile.every((c) => c.face === 'down')).toBe(true);
    expect(pendingOrderOf(done)).toBeNull();
    expect(lastText(done)).toBe(
      "Used Krim Thoughtful Tactician's order: lost 5 points, stopped Krim Thoughtful Tactician, named Invented Echoes, placed Invented Echoes and Invented Echoes beneath Mission 1, shuffled the bot's dilemma pile",
    );
  });

  it('asks for the mission when more than one is completed, and refuses one that is not', () => {
    const start = used({ completed: [0, 2] });
    expect(dispatch(start, { type: 'effectStep', name: 'Invented Echoes' })).toBe(start);
    expect(dispatch(start, { type: 'effectStep', name: 'Invented Echoes', missionIndex: 1 })).toBe(start);
    const done = dispatch(start, { type: 'effectStep', name: 'Invented Echoes', missionIndex: 2 });
    expect(ids(done.table.missions[2].underMission)).toEqual(['e1', 'e2']);
  });

  it('with a name that has no copy, or no completed mission, moves no card and still shuffles', () => {
    const none = dispatch(used({ completed: [0] }), { type: 'effectStep', name: 'Invented Nothing' });
    expect(sorted(ids(none.table.dilemmaPile))).toEqual(['e1', 'e2', 'r1', 't1']);
    expect(lastText(none)).toContain("named Invented Nothing, took no copy, shuffled the bot's dilemma pile");
    const nowhere = used({});
    expect(dispatch(nowhere, { type: 'effectStep', name: 'Invented Echoes', missionIndex: 0 })).toBe(nowhere);
    const kept = dispatch(nowhere, { type: 'effectStep', name: 'Invented Echoes' });
    expect(sorted(ids(kept.table.dilemmaPile))).toEqual(['e1', 'e2', 'r1', 't1']);
    expect(kept.table.missions.every((s) => s.underMission.length === 0)).toBe(true);
  });

  it('refuses an empty name', () => {
    const start = used({ completed: [0] });
    expect(dispatch(start, { type: 'effectStep', name: ' ' })).toBe(start);
  });

  it('is taken back, the cost and the step, by one undo', () => {
    const begin = initialGameState(table({ completed: [0], pile: PILE() }));
    const done = dispatch(dispatch(begin, { type: 'useOrder', id: 'krim', order: 0 }), { type: 'effectStep', name: 'Invented Echoes' });
    expect(gameReducer(done, { type: 'undo' }).table).toEqual(begin.table);
  });

  it('reads back a restored log the same, and a malformed record fails', () => {
    const done = dispatch(dispatch(initialGameState(table({ completed: [0], pile: PILE() })), { type: 'useOrder', id: 'krim', order: 0 }), {
      type: 'effectStep',
      name: 'Invented Echoes',
    });
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(isPlayEffectRecord(restored.effect)).toBe(true);
    expect(logEntryText(restored)).toBe(lastText(done));
    const step = restored.effect.steps[0];
    expect(isPlayEffectRecord({ ...restored.effect, steps: [{ ...step, named: '' }] })).toBe(false);
    expect(isPlayEffectRecord({ ...restored.effect, steps: [{ ...step, mission: undefined }] })).toBe(false);
  });
});

describe("Joachim's reveal: the top cards, one per completed planet mission, the copies removed from the game", () => {
  const use = (opts: Parameters<typeof table>[0]) =>
    dispatch(initialGameState(table({ pile: PILE(), ...opts })), { type: 'useOrder', id: 'joachim', order: 0 });

  it('reveals exactly one card per completed planet mission, and a space mission does not count', () => {
    expect(ids(revealedDilemmasOf(table({ pile: PILE(), completed: [0, 1, 2] })).revealed)).toEqual(['e1', 't1']);
    expect(ids(revealedDilemmasOf(table({ pile: PILE(), completed: [1] })).revealed)).toEqual([]);
  });

  it('removes from the game only the revealed cards with a copy beneath a planet mission, completed or not', () => {
    const under = { 2: [dilemma('u1', 'Invented Echoes', 'up')], 1: [dilemma('u2', 'Invented Trap', 'up')] };
    const start = use({ completed: [0, 2], under });
    const done = dispatch(start, { type: 'effectStep' });
    // e1 has a copy beneath the planet slot 2; t1's copy is beneath the space mission, so it stays.
    expect(done.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([['e1', true]]);
    expect(sorted(ids(done.table.dilemmaPile))).toEqual(['e2', 'r1', 't1']);
    expect(done.table.dilemmaPile.every((c) => c.face === 'down')).toBe(true);
    expect(lastText(done)).toBe(
      "Used Joachim Sensible Challenger's order: lost 5 points, revealed Invented Echoes and Invented Trap, removed Invented Echoes from the game, shuffled the bot's dilemma pile",
    );
  });

  it('with no completed planet mission reveals nothing, and still pays and shuffles', () => {
    const done = dispatch(use({ completed: [1] }), { type: 'effectStep' });
    expect(done.table.score).toBe(0);
    expect(done.table.discard).toEqual([]);
    expect(lastText(done)).toBe(
      "Used Joachim Sensible Challenger's order: lost 5 points, revealed no dilemma, shuffled the bot's dilemma pile",
    );
  });

  it('is taken back by one undo, and its restored log validates', () => {
    const begin = initialGameState(table({ completed: [0], under: { 0: [dilemma('u1', 'Invented Echoes', 'up')] }, pile: PILE() }));
    const done = dispatch(dispatch(begin, { type: 'useOrder', id: 'joachim', order: 0 }), { type: 'effectStep' });
    expect(gameReducer(done, { type: 'undo' }).table).toEqual(begin.table);
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(isPlayEffectRecord(restored.effect)).toBe(true);
    expect(logEntryText(restored)).toBe(lastText(done));
    const step = restored.effect.steps[0];
    // A removed card that was not revealed is malformed.
    expect(isPlayEffectRecord({ ...restored.effect, steps: [{ ...step, removed: ['Other'] }] })).toBe(false);
  });
});

describe('Joachim recomposed of reveal, removeFromGame and shuffle (#2308, #2297): the same pile after undo, redo and a reload', () => {
  const under = { 0: [dilemma('u1', 'Invented Echoes', 'up')] };
  const begin = () => initialGameState(table({ completed: [0, 2], under, pile: PILE() }));
  const done = () => dispatch(dispatch(begin(), { type: 'useOrder', id: 'joachim', order: 0 }), { type: 'effectStep' });

  it('runs as one stage, whose shuffle order leaves out the card removed this way', () => {
    const used = dispatch(begin(), { type: 'useOrder', id: 'joachim', order: 0 });
    expect(pendingOrderOf(used)?.stage.steps.map((s) => s.kind)).toEqual(['reveal', 'removeFromGame', 'shuffle']);
    const rolled = withShuffleOrders(used.table, { type: 'effectStep' }, used.log);
    expect(sorted((rolled as { order?: string[] }).order ?? [])).toEqual(['e2', 'r1', 't1']);
  });

  it('its reveal is a cardsRevealed event of the top of the dilemma pile, by name', () => {
    const game = done();
    const entry = game.log[game.log.length - 1];
    expect(shownEventsOf(game.table, entry.kind === 'orderUsed' ? entry.effect : undefined)).toEqual([
      { kind: 'cardsRevealed', from: 'dilemmaPileTop', cards: [{ name: 'Invented Echoes' }, { name: 'Invented Trap' }] },
    ]);
  });

  it('a redo after an undo gives the same pile order', () => {
    const game = done();
    const redone = gameReducer(gameReducer(game, { type: 'undo' }), { type: 'redo' });
    expect(ids(redone.table.dilemmaPile)).toEqual(ids(game.table.dilemmaPile));
    expect(redone.log).toEqual(game.log);
  });

  it('a reload gives the same pile, log line and histories, and its undo and redo the same piles', () => {
    const game = done();
    const cards = [KRIM, JOACHIM, ...PILE(), under[0][0], mission(0, 'p'), mission(1, 's'), mission(2, 'p')];
    const deck: DeckList = Object.fromEntries(cards.map((c) => [c.id, { count: 1, row: c.card }]));
    const restored = fromSavedGame(
      JSON.stringify(toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log)),
      deck,
      toSavedHistory(game, deck),
    )!;
    expect(ids(restored.table.dilemmaPile)).toEqual(ids(game.table.dilemmaPile));
    expect(logEntryText(restored.log[restored.log.length - 1])).toBe(lastText(game));
    const reloaded: GameState = { table: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo };
    const undone = gameReducer(reloaded, { type: 'undo' });
    expect(ids(undone.table.dilemmaPile)).toEqual(ids(PILE()));
    expect(ids(gameReducer(undone, { type: 'redo' }).table.dilemmaPile)).toEqual(ids(game.table.dilemmaPile));
  });
});

describe('Joachim\'s clause, with no dash after "Order", is filed and modelled as an order', () => {
  it('splits into one order clause, which the backlog counts as modelled', () => {
    const row = cardRows().find((r) => r.name === 'Joachim Sensible Challenger')!;
    const orders = clausesOf(row).filter((c) => c.concern === 'order');
    expect(orders).toHaveLength(1);
    // The backlog (`modelledToday`) reads an order clause by the ability that quotes it (#2003).
    expect(orderModelOf('Joachim Sensible Challenger', 0)?.text).toBe(orders[0].text.replace(/^Order\s+-?\s*/, ''));
  });
});
