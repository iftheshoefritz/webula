// Issue #2566 (part 1 of #2478): Energize and Humanity's Worst Enemy, two events of the core that place the top card of
// the draw deck on themselves at the start of the turn. "When your turn begins, you may complete any actions that happen
// "at the start of each of your turns." Each of these actions may be performed only once per turn." (Rulebook v4, Turn
// Sequence, p. 8). The events and the mission are real rows of the card data; the hand and the deck are invented.
import { CardInstance, initialTableState, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { offerSkippable, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ENERGIZE = 'Energize';
const ENEMY = "Humanity's Worst Enemy";
const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const filler = (id: string): CardInstance => ({
  id,
  card: { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' },
  face: 'down',
});
// Turn 2, at the discard segment; the events of `core` in the core, each with its id.
const table = (core: [string, string][], deck = 5): TableState => ({
  ...initialTableState,
  segment: 'discard',
  turn: 2,
  core: core.map(([id, name]) => ({ id, card: row(name), face: 'up' })),
  hand: [],
  drawDeck: Array.from({ length: deck }, (_, i) => filler(`d${i}`)),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? { id: 'm0', card: row('Earth Cradle of the Federation'), face: 'up' as const } : null,
    ships: [],
    awayTeam: [],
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
const offersFor = (game: GameState, source: string): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.target.source === source);
const use = (game: GameState, source: string): GameState => {
  const [offer] = offersFor(game, source);
  if (!offer) throw new Error(`no offer for ${source}`);
  return dispatch(game, { type: 'useTrigger', target: offer.target });
};
const ids = (cards: CardInstance[]): string[] => cards.map((c) => c.id);
const lastText = (game: GameState): string => logEntryText(game.log[game.log.length - 1]);
const gametextOf = (title: string) => row(title).gametext;

describe.each([
  [ENERGIZE, 'At the start of each of your turns, place the top card of your deck on this event.'],
  [ENEMY, 'At the start of your turn, place the top card of your deck on this event.'],
])('%s (#2566)', (title, clause) => {
  it('quotes its clause', () => {
    const abilities = cardDefinitionOf(title)!.abilities;
    expect(abilities.map((a) => a.clause)).toContain(clause);
    expect(gametextOf(title)).toContain(clause.toLowerCase());
    expect(abilities.find((a) => a.clause === clause)!.opens).toEqual({ turn: 'start' });
  });

  it('places the top card of the draw deck on the event at the start of the next turn, and an undo takes it back', () => {
    const start = nextTurn(table([['e1', title]]));
    expect(offerSkippable(offersFor(start, 'e1')[0])).toBe(true);
    const done = use(start, 'e1');
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d0']);
    expect(ids(done.table.drawDeck)).toEqual(['d1', 'd2', 'd3', 'd4']);
    expect(lastText(done)).toContain('from the top of the draw deck on this card');
    expect(offersFor(done, 'e1')).toEqual([]);
    expect(ids(dispatch(done, { type: 'undo' }).table.drawDeck)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4']);
  });

  it('places nothing from an empty draw deck', () => {
    const done = use(nextTurn(table([['e1', title]], 0)), 'e1');
    expect(done.table.core[0].placedOn ?? []).toEqual([]);
    expect(lastText(done)).toContain('placed no card from the draw deck');
  });
});

describe('Energize (#2566)', () => {
  it('triggers once for each copy in the core', () => {
    const start = nextTurn(
      table([
        ['e1', ENERGIZE],
        ['e2', ENERGIZE],
      ]),
    );
    const done = use(use(start, 'e1'), 'e2');
    expect(ids(done.table.core[0].placedOn ?? [])).toEqual(['d0']);
    expect(ids(done.table.core[1].placedOn ?? [])).toEqual(['d1']);
  });

  it('keeps its cost rule', () => {
    expect(cardDefinitionOf(ENERGIZE)!.abilities.map((a) => a.clause)).toContain(
      'The first non-[TNG] personnel you play each turn is cost -2 for each card on this event.',
    );
  });
});
