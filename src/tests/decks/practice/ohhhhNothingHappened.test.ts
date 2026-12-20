import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { effectSubjectOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';

// Issue #2513: Ohhhh! Nothing Happened! "Plays in your core. When you play another Temporal card, you may destroy this
// event to name a dilemma. Choose an opponent to take a copy of that dilemma from his or her dilemma pile and remove it
// from the game. That opponent shuffles and replaces his or her dilemma pile face down." Invented cards beside it.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const event = (id: string, name: string, keywords = '') =>
  card(id, { type: 'event', name: name.toLowerCase(), originalName: name, cost: '1', keywords });
const person = (id: string, name: string, keywords = '') =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'federation', keywords });
const dilemma = (id: string, name: string) =>
  card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name, cost: '1' }, { face: 'down' });
const mission = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });

const OHHHH = card('oh', {
  type: 'event',
  name: 'ohhhh! nothing happened!',
  originalName: 'Ohhhh! Nothing Happened!',
  cost: '1',
  keywords: 'Q. Temporal.',
});
const TEMPORAL_EVENT = event('te', 'Invented Rift', 'Temporal.');
const TEMPORAL_PERSON = person('tp', 'Invented Traveller', 'Temporal.');
const PLAIN_EVENT = event('pe', 'Invented Plain');

// The bot's pile: two Echoes, a Trap and a Riddle.
const PILE = () => [
  dilemma('e1', 'Invented Echoes'),
  dilemma('t1', 'Invented Trap'),
  dilemma('e2', 'Invented Echoes'),
  dilemma('r1', 'Invented Riddle'),
];

function table(opts: { bot?: boolean; core?: CardInstance[]; hand?: CardInstance[] } = {}): TableState {
  return {
    ...initialTableState,
    ...(opts.bot === false ? {} : { opponent: 'bot' as const }),
    core: opts.core ?? [OHHHH],
    hand: opts.hand ?? [TEMPORAL_EVENT, TEMPORAL_PERSON, PLAIN_EVENT],
    dilemmaPile: PILE(),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 3 ? mission(i) : null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => `${o.name}@${o.target.source}`);
const take = (game: GameState) => send(game, { type: 'useTrigger', target: pendingTriggersOf(game)[0].target });
const undo = (game: GameState) => gameReducer(game, { type: 'undo' });
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const toCore = (game: GameState, id: string) => send(game, { type: 'move', id, to: 'core' });
const toAwayTeam = (game: GameState, id: string) =>
  send(game, { type: 'move', id, to: { zone: 'missionPile', missionIndex: 1, pile: 'awayTeam' } });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('Ohhhh! Nothing Happened! (#2513)', () => {
  const start = (opts: Parameters<typeof table>[0] = {}) => initialGameState(table(opts));

  it('is offered on the play of another Temporal card, an event or a personnel, and not on a card with no Temporal', () => {
    expect(offered(toCore(start(), 'te'))).toEqual(['Ohhhh! Nothing Happened!@oh']);
    expect(offered(toAwayTeam(start(), 'tp'))).toEqual(['Ohhhh! Nothing Happened!@oh']);
    expect(offered(toCore(start(), 'pe'))).toEqual([]);
  });

  it("is not offered on the event's own play", () => {
    const game = start({ core: [], hand: [OHHHH, PLAIN_EVENT] });
    expect(offered(toCore(game, 'oh'))).toEqual([]);
  });

  it('is offered in a bot game only: in a game by hand the dilemma pile is the player’s own', () => {
    expect(offered(toCore(start({ bot: false }), 'te'))).toEqual([]);
  });

  it('destroys the event, removes the first copy of the named dilemma from the game and shuffles the pile', () => {
    const played = toCore(start(), 'te');
    const taken = take(played);
    // The cost destroys the event.
    expect(ids(taken.table.core)).toEqual(['te']);
    expect(ids(taken.table.discard)).toEqual(['oh']);
    expect(effectSubjectOf(taken)?.kind).toBe('trigger');
    // A mission is no part of the step.
    expect(gameReducer(taken, { type: 'effectStep', name: 'Invented Echoes', missionIndex: 0 })).toBe(taken);
    const named = send(taken, { type: 'effectStep', name: 'Invented Echoes' });
    expect(pendingTriggerOf(named)).toBeNull();
    const removed = named.table.discard.find((c) => c.id === 'e1');
    expect(removed?.removedFromGame).toBe(true);
    expect(ids(named.table.dilemmaPile).sort()).toEqual(['e2', 'r1', 't1']);
    expect(named.table.dilemmaPile.every((c) => c.face === 'down')).toBe(true);
    expect(lastText(named)).toContain('named Invented Echoes, removed Invented Echoes from the game');
    expect(lastText(named)).toContain("shuffled the bot's dilemma pile");
    // The use and its stage are one entry: one undo restores the table and the offer.
    expect(undo(named).table).toBe(played.table);
    expect(offered(undo(named))).toEqual(['Ohhhh! Nothing Happened!@oh']);
    // A redo gives the same pile order, which the action carries.
    expect(ids(gameReducer(undo(named), { type: 'redo' }).table.dilemmaPile)).toEqual(ids(named.table.dilemmaPile));
  });

  it('removes nothing when the pile holds no copy, and still shuffles it', () => {
    const taken = take(toCore(start(), 'te'));
    const named = send(taken, { type: 'effectStep', name: 'Invented Absent' });
    expect(ids(named.table.discard)).toEqual(['oh']);
    expect(ids(named.table.dilemmaPile).sort()).toEqual(['e1', 'e2', 'r1', 't1']);
    expect(lastText(named)).toContain('named Invented Absent, took no copy');
  });
});
