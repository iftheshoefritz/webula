// The response window of a play comes before the card resolves (#2596, part 3 of #2592): the card goes on top of the
// resolving zone, the responses to its play are offered, and its text resolves only once none stands. A response
// interrupt played in that window goes on top and resolves first; a prevent ends the play with its cost paid. Rulebook
// v4, Glossary › playing a card, steps 4–9, p. 18, and Glossary › actions › Response actions, p. 15. Invented cards
// and rows, with the titles of the order and resolve models (Defend It and Hope, These Are The Voyages).
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { effectSubjectOf, pendingOrderOf, playWindowOpen } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { score } from '../../../lib/effectSteps';
import type { GameEvent, RowResponse, TriggerRow } from '../../../lib/triggers';
import { DeckList } from '../../../types';

type Played = Extract<GameEvent, { kind: 'played' }>;
const rowOf = (
  title: string,
  source: TriggerRow['source'],
  where: (e: Played, c: { source: { id?: string } | null }) => boolean,
  steps: TriggerRow['steps'],
): TriggerRow =>
  ({
    title,
    text: `${title}: when a card is played, you may respond.`,
    source,
    event: { kind: 'played', where },
    may: true,
    steps,
  }) as unknown as TriggerRow;

// Hears every play into the resolving zone, and does nothing: a response with no stage.
const ECHO_ROW = rowOf('Invented Echo', 'core', (e) => e.place === 'resolving', []);
// An interrupt of the hand that hears the play of another interrupt, and scores 5 points.
const COUNTER_ROW = rowOf('Invented Counter', 'hand', (e, c) => e.type === 'interrupt' && e.card.id !== c.source?.id, [score(5)]);
// Interrupts of the hand that hear the play of an event into the core: one scores a point, one has no stage.
const ANSWER_ROW = rowOf('Invented Answer', 'hand', (e) => e.type === 'event' && e.place === 'core', [score(1)]);
const NOD_ROW = rowOf('Invented Nod', 'hand', (e) => e.type === 'event' && e.place === 'core', []);
// A prevent of every play into the resolving zone.
const SHIELD_ROW = rowOf('Invented Shield', 'core', (e) => e.place === 'resolving', []);
const ROWS = [SHIELD_ROW, ECHO_ROW, COUNTER_ROW, ANSWER_ROW, NOD_ROW];

jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return {
    ...actual,
    triggerRowsAt: (event: GameEvent) =>
      event.kind === 'played' ? [...actual.triggerRowsAt(event), ...ROWS] : actual.triggerRowsAt(event),
    triggerRowsOf: (name: string) => {
      const own = ROWS.filter((r) => r.title.toLowerCase() === name.toLowerCase());
      return own.length ? own : actual.triggerRowsOf(name);
    },
    responseOfRow: (row: TriggerRow): RowResponse =>
      row === SHIELD_ROW ? { kind: 'prevent', mandatory: false } : actual.responseOfRow(row),
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const row = (id: string, fields: Record<string, unknown>) =>
  ({ collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', ...fields }) as unknown as CardInstance['card'];
const card = (id: string, r: CardInstance['card'], extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: r,
  face: 'up',
  ...extra,
});
const named = (id: string, type: string, name: string, cost = '0') => row(id, { type, name: name.toLowerCase(), originalName: name, cost });

// "Order - Stop your Leadership personnel to draw two cards.": one stage, the draw.
const DEFEND = named('9I1', 'interrupt', 'Defend It and Hope');
const COUNTER = named('9I2', 'interrupt', 'Invented Counter');
const ANSWER = named('9I3', 'interrupt', 'Invented Answer');
const NOD = named('9I4', 'interrupt', 'Invented Nod');
const ECHO = named('9V1', 'event', 'Invented Echo', '1');
const SHIELD = named('9V2', 'event', 'Invented Shield', '1');
const FILLER = named('9V3', 'event', 'Filler', '1');
const VOYAGES = row('9V4', {
  type: 'event',
  name: 'these are the voyages',
  originalName: 'These Are The Voyages',
  cost: '1',
  gametext: 'draw.',
});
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
const PLANET = row('9M1', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'P', quadrant: 'A' });

const deck = Object.fromEntries(
  [DEFEND, COUNTER, ANSWER, NOD, ECHO, SHIELD, VOYAGES, LEADER, PLANET].map((r) => [String(r.originalName), { count: 1, row: r }]),
) as unknown as DeckList;
(deck as unknown as Record<string, unknown>).filler = { count: 12, row: FILLER };

const table = (segment: TableState['segment'], hand: CardInstance[], core: CardInstance[]): TableState => ({
  ...initialTableState,
  segment,
  hand,
  core,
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
const offered = (game: GameState) => (triggerWindowOf(game)?.offers ?? []).map((o) => o.name).sort();
const offerOf = (game: GameState, name: string) => triggerWindowOf(game)!.offers.find((o) => o.name === name)!.target;
const skip = (game: GameState, name: string) => run(game, { type: 'skipTrigger', target: offerOf(game, name) });
const use = (game: GameState, name: string) => run(game, { type: 'useTrigger', target: offerOf(game, name) });

const echo = card('echo', ECHO);
const defendUsed = (core: CardInstance[] = [echo], hand = [card('dih', DEFEND), card('cnt', COUNTER)]) =>
  run(initialGameState(table('orders', hand, core)), { type: 'useOrder', id: 'dih', order: 0, ids: ['lead'] });

describe("an interrupt's play: the responses before its text (#2596)", () => {
  it('played by an order, offers the rows that hear it while it is on top, before its first stage', () => {
    const game = defendUsed();
    expect(ids(game.table.resolving)).toEqual(['dih']);
    expect(offered(game)).toEqual(['Invented Counter', 'Invented Echo']);
    expect(playWindowOpen(game)).toBe(true);
    expect(effectSubjectOf(game)).toBeNull();
    expect(ids(game.table.hand)).toEqual(['cnt']);
    // The order is in progress, and its cost is paid, but its draw waits for the window.
    expect(pendingOrderOf(game)?.stage.lead.kind).toBe('draw');
    const passed = run(game, { type: 'passTriggers' });
    expect(offered(passed)).toEqual([]);
    expect(effectSubjectOf(passed)?.kind).toBe('order');
    const done = run(passed, { type: 'effectStep' });
    expect(ids(done.table.discard)).toEqual(['dih']);
    expect(ids(done.table.hand)).toEqual(['cnt', 'd1', 'd2']);
  });

  it('refuses a move of the card out of the zone, and the turn, while the window stands', () => {
    const game = defendUsed();
    expect(run(game, { type: 'move', id: 'dih', to: 'discard' })).toBe(game);
    expect(run(game, { type: 'cancelResolving' })).toBe(game);
    expect(run(game, { type: 'advanceSegment' })).toBe(game);
  });

  it('a response interrupt played in the window goes on top and resolves first, then the first carries on', () => {
    const game = defendUsed();
    const countered = use(game, 'Invented Counter');
    expect(ids(countered.table.resolving)).toEqual(['dih', 'cnt']);
    // The window of the response's own play comes first: its score waits for it.
    expect(offered(countered)).toEqual(['Invented Echo']);
    expect(offerOf(countered, 'Invented Echo').entry).toBe(1);
    expect(countered.table.score).toBe(game.table.score);
    const resolved = skip(countered, 'Invented Echo');
    expect(resolved.table.score).toBe(game.table.score + 5);
    expect(ids(resolved.table.resolving)).toEqual(['dih']);
    expect(ids(resolved.table.discard)).toEqual(['cnt']);
    // The first window carries on where it stopped: the used row is not offered again.
    expect(offered(resolved)).toEqual(['Invented Echo']);
    expect(offerOf(resolved, 'Invented Echo').entry).toBe(0);
    expect(effectSubjectOf(resolved)).toBeNull();
    const closed = skip(resolved, 'Invented Echo');
    expect(effectSubjectOf(closed)?.kind).toBe('order');
    const done = run(closed, { type: 'effectStep' });
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['cnt', 'dih']);
  });

  it('undo takes back each step: the stage, the skip, the response, the play', () => {
    const game = defendUsed();
    const countered = use(game, 'Invented Counter');
    const resolved = skip(countered, 'Invented Echo');
    // The stage that needs no input runs once the window closes, in an entry of its own.
    expect(resolved.log.map((e) => e.kind)).toEqual(['orderUsed', 'triggerUsed', 'triggerSkipped', 'triggerEffect']);
    const unscored = gameReducer(resolved, { type: 'undo' });
    expect(ids(unscored.table.resolving)).toEqual(['dih', 'cnt']);
    expect(unscored.table.score).toBe(game.table.score);
    expect(effectSubjectOf(unscored)?.stage.lead.kind).toBe('score');
    const back = gameReducer(unscored, { type: 'undo' });
    expect(ids(back.table.resolving)).toEqual(['dih', 'cnt']);
    expect(offered(back)).toEqual(['Invented Echo']);
    const back2 = gameReducer(back, { type: 'undo' });
    expect(ids(back2.table.resolving)).toEqual(['dih']);
    expect(offered(back2)).toEqual(['Invented Counter', 'Invented Echo']);
    const back3 = gameReducer(back2, { type: 'undo' });
    expect(back3.table.resolving).toEqual([]);
    expect(ids(back3.table.hand)).toEqual(['dih', 'cnt']);
  });

  it('a save in the middle of an open window loads with the same window and the same top card', () => {
    const countered = use(defendUsed(), 'Invented Counter');
    const json = JSON.stringify(toSavedGame(countered.table, deck, 'builder', undefined, undefined, countered.log));
    const restored = fromSavedGame(json, deck)!;
    expect(ids(restored.table.resolving)).toEqual(['dih', 'cnt']);
    expect(restored.table.effect).toEqual(countered.table.effect);
    expect(triggerWindowOf(restored)?.offers.map((o) => o.target)).toEqual(triggerWindowOf(countered)?.offers.map((o) => o.target));
    const resolved = skip(restored, 'Invented Echo');
    expect(ids(resolved.table.discard)).toEqual(['cnt']);
  });

  it('played as a response from the hand, offers the rows that hear it before its stage', () => {
    const start = initialGameState(table('playAndDraw', [card('f1', FILLER), card('ans', ANSWER), card('cnt', COUNTER)], [echo]));
    const played = run(start, { type: 'move', id: 'f1', to: 'core' });
    expect(offered(played)).toEqual(['Invented Answer']);
    const answered = use(played, 'Invented Answer');
    expect(ids(answered.table.resolving)).toEqual(['ans']);
    // Invented Counter plays an interrupt on top, so its trigger in progress may join the one beneath (#2675).
    expect(offered(answered)).toEqual(['Invented Counter', 'Invented Echo']);
    expect(answered.table.score).toBe(start.table.score);
    const done = run(answered, { type: 'passTriggers' });
    expect(done.table.score).toBe(start.table.score + 1);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ans']);
  });

  it('with no stage, waits for its window, and leaves when it closes', () => {
    const start = initialGameState(table('playAndDraw', [card('f1', FILLER), card('nod', NOD)], [echo]));
    const nodded = use(run(start, { type: 'move', id: 'f1', to: 'core' }), 'Invented Nod');
    expect(ids(nodded.table.resolving)).toEqual(['nod']);
    expect(offered(nodded)).toEqual(['Invented Echo']);
    const done = skip(nodded, 'Invented Echo');
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['nod']);
    expect(done.table.effect?.resolving).toBeUndefined();
  });

  it('with no response, goes through in the action of its use, with one undo step, as before', () => {
    const order = defendUsed([], [card('dih', DEFEND)]);
    expect(effectSubjectOf(order)?.kind).toBe('order');
    expect(order.undo).toHaveLength(1);
    const start = initialGameState(table('playAndDraw', [card('f1', FILLER), card('ans', ANSWER), card('nod', NOD)], []));
    const played = run(start, { type: 'move', id: 'f1', to: 'core' });
    const answered = use(played, 'Invented Answer');
    expect(answered.table.resolving).toEqual([]);
    expect(answered.table.score).toBe(start.table.score + 1);
    expect(ids(answered.table.discard)).toEqual(['ans']);
    expect(answered.undo).toHaveLength(played.undo.length + 1);
    const nodded = use(played, 'Invented Nod');
    expect(nodded.table.resolving).toEqual([]);
    expect(ids(nodded.table.discard)).toEqual(['nod']);
    expect(nodded.undo).toHaveLength(played.undo.length + 1);
  });

  it('a prevented interrupt goes to the discard pile, its text does not resolve, and its cost stays paid', () => {
    const game = defendUsed([card('shield', SHIELD), echo]);
    // "'Prevent' response actions are taken after costs are paid, but before any other response action can be taken."
    expect(triggerWindowOf(game)?.stage).toBe('prevent');
    expect(offered(game)).toEqual(['Invented Shield']);
    const prevented = use(game, 'Invented Shield');
    expect(prevented.table.resolving).toEqual([]);
    expect(ids(prevented.table.discard)).toEqual(['dih']);
    expect(pendingOrderOf(prevented)).toBeNull();
    expect(prevented.table.effect).toBeUndefined();
    // No draw, and the leader stays stopped by the order's cost.
    expect(ids(prevented.table.hand)).toEqual(['cnt']);
    expect(prevented.table.missions[0].awayTeam[0].stopped).toBe(true);
    // "no further response actions to that card, action, or effect may be taken"
    expect(offered(prevented)).toEqual([]);
    expect(ids(gameReducer(prevented, { type: 'undo' }).table.resolving)).toEqual(['dih']);
  });
});

describe("an event's play: the responses before its first stage (#2596)", () => {
  const voyages = (core: CardInstance[]) =>
    run(initialGameState(table('playAndDraw', [card('tatv', VOYAGES)], core)), { type: 'move', id: 'tatv', to: 'resolving' });

  it('offers the responses to its play before its first stage, and the stage waits', () => {
    const played = voyages([echo]);
    expect(ids(played.table.resolving)).toEqual(['tatv']);
    expect(offered(played)).toEqual(['Invented Echo']);
    expect(effectSubjectOf(played)).toBeNull();
    // No Resolved while the window stands.
    expect(run(played, { type: 'move', id: 'tatv', to: 'discard' })).toBe(played);
    const skipped = skip(played, 'Invented Echo');
    expect(effectSubjectOf(skipped)?.kind).toBe('resolving');
    expect(effectSubjectOf(skipped)?.stage.lead.kind).toBe('draw');
    // Cancel stays while no response was taken, and is refused once one was: Undo takes the response back.
    expect(ids(run(played, { type: 'cancelResolving' }).table.hand)).toEqual(['tatv']);
    const used = use(played, 'Invented Echo');
    expect(run(used, { type: 'cancelResolving' })).toBe(used);
  });

  it('with no response, its first stage comes at once', () => {
    const played = voyages([]);
    expect(offered(played)).toEqual([]);
    expect(effectSubjectOf(played)?.kind).toBe('resolving');
  });

  it('a prevented event goes to the discard pile with its charge unchanged', () => {
    const played = voyages([card('shield', SHIELD), echo]);
    const prevented = use(played, 'Invented Shield');
    expect(prevented.table.resolving).toEqual([]);
    expect(ids(prevented.table.discard)).toEqual(['tatv']);
    expect(prevented.table.effect?.resolving).toBeUndefined();
    expect(prevented.log[0]).toEqual(played.log[0]);
    expect(prevented.log).toHaveLength(2);
    expect(offered(prevented)).toEqual([]);
  });
});

describe('two triggers in progress, one answering the other (#2675)', () => {
  const answered = () => {
    const start = initialGameState(table('playAndDraw', [card('f1', FILLER), card('ans', ANSWER), card('cnt', COUNTER)], [echo]));
    const played = run(start, { type: 'move', id: 'f1', to: 'core' });
    return { start, answered: run(played, { type: 'useTrigger', target: offerOf(played, 'Invented Answer') }) };
  };

  it('each keeps its own trigger in progress, and they resolve from the top down', () => {
    const { start, answered: game } = answered();
    expect(game.table.effect?.trigger?.card).toBe('Invented Answer');
    const countered = use(game, 'Invented Counter');
    expect(ids(countered.table.resolving)).toEqual(['ans', 'cnt']);
    // The top card's trigger is the one in progress; the one beneath waits on its card's record.
    expect(countered.table.effect?.trigger?.card).toBe('Invented Counter');
    const beneath = countered.table.effect?.resolving?.find((r) => r.id === 'ans');
    expect(beneath?.held?.trigger?.card).toBe('Invented Answer');
    expect(countered.table.score).toBe(start.table.score);
    // Invented Counter's window first: its score, then it leaves, and Invented Answer's trigger is back.
    const top = skip(countered, 'Invented Echo');
    expect(top.table.score).toBe(start.table.score + 5);
    expect(ids(top.table.resolving)).toEqual(['ans']);
    expect(top.table.effect?.trigger?.card).toBe('Invented Answer');
    expect(top.table.effect?.resolving?.[0].held).toBeUndefined();
    // Invented Answer's window carries on: Invented Echo still stands there, then its score.
    expect(offered(top)).toEqual(['Invented Echo']);
    const done = skip(top, 'Invented Echo');
    expect(done.table.score).toBe(start.table.score + 6);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['cnt', 'ans']);
    expect(done.table.effect?.trigger).toBeUndefined();
    expect(done.table.effect?.resolving).toBeUndefined();
  });

  it('undo takes back each step, and a save with both in progress loads the same', () => {
    const { answered: game } = answered();
    const countered = use(game, 'Invented Counter');
    const json = JSON.stringify(toSavedGame(countered.table, deck, 'builder', undefined, undefined, countered.log));
    const restored = fromSavedGame(json, deck)!;
    expect(restored.table.effect).toEqual(countered.table.effect);
    const top = skip(restored, 'Invented Echo');
    expect(top.table.effect?.trigger?.card).toBe('Invented Answer');
    const back = gameReducer(skip(countered, 'Invented Echo'), { type: 'undo' });
    expect(back.table.effect?.trigger?.card).toBe('Invented Counter');
    expect(ids(gameReducer(countered, { type: 'undo' }).table.resolving)).toEqual(['ans']);
    expect(gameReducer(countered, { type: 'undo' }).table.effect?.trigger?.card).toBe('Invented Answer');
  });
});
