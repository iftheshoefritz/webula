// Issue #2567 (part 2 of #2478): Tampering With Time, an event of the core. "At the start of each of your turns, you may
// choose one: stop one of your [Fut] personnel to examine the top three cards of an opponent's dilemma pile; or stop one
// of your [Pa] personnel to examine the bottom three cards of an opponent's dilemma pile. Place those cards on the top
// and/or bottom of that dilemma pile in any order." "When your turn begins, you may complete any actions that happen "at
// the start of each of your turns."" (Rulebook v4, Turn Sequence, p. 8). In a bot game the opponent's pile is the bot's,
// the table's dilemma pile. The event and the personnel are real rows of the card data; the dilemmas are invented.
import { CardInstance, initialTableState, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Tampering With Time';
const CLAUSE =
  "At the start of each of your turns, you may choose one: stop one of your [Fut] personnel to examine the top three cards of an opponent's dilemma pile; or stop one of your [Pa] personnel to examine the bottom three cards of an opponent's dilemma pile. Place those cards on the top and/or bottom of that dilemma pile in any order.";
const FUT = 'Jean-Luc Picard Vintner';
const PA = 'Joachim Sensible Challenger';

const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const dilemma = (id: string): CardInstance => ({
  id,
  card: { type: 'dilemma', name: `dilemma ${id}`, originalName: `Dilemma ${id}`, cost: '1', dilemmatype: 'P' },
  face: 'down',
});
const personnel = (id: string, name: string): CardInstance => ({ id, card: row(name), face: 'up' });

// Turn 2 at the discard segment, the event in the core, the personnel in an away team at the mission, a pile of six.
const table = (crew: CardInstance[], opponent: 'bot' | 'solo' = 'bot', pile = 6): TableState => ({
  ...initialTableState,
  ...(opponent === 'bot' ? { opponent } : {}),
  segment: 'discard',
  turn: 2,
  core: [{ id: 'e1', card: row(TITLE), face: 'up' }],
  hand: [],
  dilemmaPile: Array.from({ length: pile }, (_, i) => dilemma(`p${i}`)),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? { id: 'm0', card: row('Earth Cradle of the Federation'), face: 'up' as const } : null,
    ships: [],
    awayTeam: i === 0 ? crew : [],
    underMission: [],
  })),
});
const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const nextTurn = (t: TableState): GameState => {
  const next = dispatch(initialGameState(t), { type: 'advanceSegment' });
  expect(next.table.turn).toBe(3);
  return next;
};
const offers = (game: GameState): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.target.source === 'e1');
const take = (game: GameState): GameState => {
  const [offer] = offers(game);
  if (!offer) throw new Error('no offer');
  return dispatch(game, { type: 'useTrigger', target: offer.target });
};
const pileIds = (game: GameState): string[] => game.table.dilemmaPile.map((c) => c.id);
const stopped = (game: GameState, id: string): boolean => !!game.table.missions[0].awayTeam.find((c) => c.id === id)?.stopped;
const texts = (game: GameState): string => game.log.map(logEntryText).join('\n');
const both = () => [personnel('fut', FUT), personnel('pa', PA)];

describe(`${TITLE} (#2567)`, () => {
  it('quotes its clause, a "may" row at the start of the turn', () => {
    const abilities = cardDefinitionOf(TITLE)!.abilities;
    expect(abilities.map((a) => a.clause)).toEqual([CLAUSE]);
    expect(abilities[0].opens).toEqual({ turn: 'start' });
    expect(row(TITLE).gametext).toContain(CLAUSE.toLowerCase());
  });

  it('offers both options, and the [Fut] one stops the personnel and puts the top three back where the player says', () => {
    const taken = take(nextTurn(table(both())));
    const pending = pendingTriggerOf(taken)!;
    expect(pending.stage.lead.kind).toBe('chooseOne');
    // A wrong pick, the [Pa] personnel for the [Fut] option, is refused.
    expect(dispatch(taken, { type: 'effectStep', option: 0, ids: ['pa'] })).toBe(taken);
    const chosen = dispatch(taken, { type: 'effectStep', option: 0, ids: ['fut'] });
    expect(stopped(chosen, 'fut')).toBe(true);
    expect(stopped(chosen, 'pa')).toBe(false);
    expect(pendingTriggerOf(chosen)!.stage.lead).toMatchObject({ kind: 'examine', dilemmaPile: 'top' });
    // p0, p1, p2 are the top three: p2 then p0 back on top, p1 to the bottom.
    const done = dispatch(chosen, { type: 'effectStep', take: [], top: ['p2', 'p0'], bottom: ['p1'] });
    expect(pileIds(done)).toEqual(['p2', 'p0', 'p3', 'p4', 'p5', 'p1']);
    expect(pendingTriggerOf(done)).toBeNull();
    const log = texts(done);
    expect(log).toContain('stopped Jean-Luc Picard');
    expect(log).toContain('examined the top 3 cards of the dilemma pile');
    expect(log).not.toMatch(/Dilemma p\d/);
    // One undo takes back the stop and the order of the pile.
    const undone = dispatch(done, { type: 'undo' });
    expect(pileIds(undone)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5']);
    expect(stopped(undone, 'fut')).toBe(false);
  });

  it('the [Pa] option examines the bottom three', () => {
    const chosen = dispatch(take(nextTurn(table(both()))), { type: 'effectStep', option: 1, ids: ['pa'] });
    expect(stopped(chosen, 'pa')).toBe(true);
    // A card not among the bottom three is refused.
    expect(dispatch(chosen, { type: 'effectStep', take: [], top: ['p0'], bottom: ['p4', 'p5'] })).toBe(chosen);
    const done = dispatch(chosen, { type: 'effectStep', take: [], top: ['p5'], bottom: ['p3', 'p4'] });
    expect(pileIds(done)).toEqual(['p5', 'p0', 'p1', 'p2', 'p3', 'p4']);
    expect(texts(done)).toContain('examined the bottom 3 cards of the dilemma pile');
  });

  it('with no [Fut] personnel only the [Pa] option can be chosen', () => {
    const taken = take(nextTurn(table([personnel('pa', PA)])));
    expect(dispatch(taken, { type: 'effectStep', option: 0, ids: ['pa'] })).toBe(taken);
    expect(stopped(dispatch(taken, { type: 'effectStep', option: 1, ids: ['pa'] }), 'pa')).toBe(true);
  });

  it('is not offered with no [Fut] or [Pa] personnel', () => {
    // The start of the turn unstops every personnel, so a personnel stopped before it pays too.
    expect(offers(nextTurn(table([])))).toEqual([]);
    expect(offers(nextTurn(table([personnel('x', 'Worf First Officer')])))).toEqual([]);
  });

  it('is not offered outside a bot game, where the dilemma pile is the player’s own', () => {
    expect(offers(nextTurn(table(both(), 'solo')))).toEqual([]);
  });

  it('examines the cards there are when the pile holds fewer than three', () => {
    const chosen = dispatch(take(nextTurn(table(both(), 'bot', 2))), { type: 'effectStep', option: 0, ids: ['fut'] });
    const done = dispatch(chosen, { type: 'effectStep', take: [], top: [], bottom: ['p0', 'p1'] });
    expect(pileIds(done)).toEqual(['p0', 'p1']);
    expect(texts(done)).toContain('examined the top 2 cards of the dilemma pile');
  });
});
