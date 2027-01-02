// Issue #2568 (part 1 of #2479): Quintessence's discard after its start-of-turn download, quoted by its row, and Rule of
// Acquisition #141's "At the start of each of your turns, if this event is beneath your {Ferenginar}, you may exchange
// it with a Rule in your core." "When your turn begins, you may complete any actions that happen "at the start of each
// of your turns."" (Rulebook v4, Turn Sequence, p. 8). The events and the missions are real rows of the card data; the
// deck is invented.
import { CardInstance, initialTableState, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { exchangedEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const RULE_141 = 'Rule of Acquisition #141';
const RULE_6 = 'Rule of Acquisition #6';
const CLAUSE_141 =
  'At the start of each of your turns, if this event is beneath your {Ferenginar}, you may exchange it with a Rule in your core.';
const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const card = (id: string, name: string, face: 'up' | 'down' = 'up'): CardInstance => ({ id, card: row(name), face });
const filler = (id: string): CardInstance => ({
  id,
  card: { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' },
  face: 'down',
});

// Turn 2 at the discard segment: `mission` in slot 0 with `beneath` under it, and `core` in the core.
const table = (mission: string, beneath: CardInstance[], core: CardInstance[]): TableState => ({
  ...initialTableState,
  segment: 'discard',
  turn: 2,
  core,
  hand: [],
  drawDeck: Array.from({ length: 5 }, (_, i) => filler(`d${i}`)),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? card('m0', mission) : null,
    ships: [],
    awayTeam: [],
    underMission: i === 0 ? beneath : [],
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
const FERENGINAR = 'Ferenginar Financial Hub';

describe('Quintessence (#2568)', () => {
  it('quotes the discard after the download in its start-of-turn row', () => {
    const clause = 'When you do this, discard cards from the top of your deck equal to the cost of that card.';
    const abilities = cardDefinitionOf('Quintessence')!.abilities;
    const start = abilities.find((a) => a.clause.startsWith('At the start of your turn'))!;
    expect(start.clause).toContain(clause);
    expect(row('Quintessence').gametext).toContain(clause.toLowerCase());
  });
});

describe(`${RULE_141} (#2568)`, () => {
  it('quotes its clause', () => {
    const abilities = cardDefinitionOf(RULE_141)!.abilities;
    expect(abilities.map((a) => a.clause)).toEqual([CLAUSE_141]);
    expect(abilities[0].opens).toEqual({ turn: 'start' });
    expect(row(RULE_141).gametext).toContain(CLAUSE_141.toLowerCase());
  });

  it('beneath Ferenginar, exchanges itself with a Rule of the core, and an undo takes it back', () => {
    const start = nextTurn(table(FERENGINAR, [card('r141', RULE_141, 'down')], [card('r6', RULE_6), filler('ev')]));
    const taken = use(start, 'r141');
    // A card of the core that is no Rule is refused.
    expect(dispatch(taken, { type: 'effectStep', ids: ['ev'] })).toBe(taken);
    const done = dispatch(taken, { type: 'effectStep', ids: ['r6'] });
    expect(ids(done.table.core)).toEqual(['ev', 'r141']);
    expect(ids(done.table.missions[0].underMission)).toEqual(['r6']);
    const log = logEntryText(done.log[done.log.length - 1]);
    expect(log).toContain(`exchanged ${RULE_141} from beneath Ferenginar`);
    expect(log).toContain(`with ${RULE_6} from the core`);
    const last = done.log[done.log.length - 1];
    const effect = last.kind === 'triggerUsed' ? last.effect : null;
    expect(exchangedEventsOf(done.table, effect)).toEqual([
      expect.objectContaining({ kind: 'exchanged', originalPlace: 'sourceCard', replacementPlace: 'core' }),
    ]);
    const undone = dispatch(done, { type: 'undo' });
    expect(ids(undone.table.core)).toEqual(['r6', 'ev']);
    expect(ids(undone.table.missions[0].underMission)).toEqual(['r141']);
  });

  it('with no Rule in the core, the use has no effect', () => {
    const taken = use(nextTurn(table(FERENGINAR, [card('r141', RULE_141, 'down')], [filler('ev')])), 'r141');
    const done = dispatch(taken, { type: 'effectStep', ids: [] });
    expect(ids(done.table.missions[0].underMission)).toEqual(['r141']);
    expect(logEntryText(done.log[done.log.length - 1])).toContain('exchanged no card');
  });

  it('is not offered in the core, nor beneath another mission', () => {
    expect(offersFor(nextTurn(table(FERENGINAR, [], [card('r141', RULE_141), card('r6', RULE_6)])), 'r141')).toEqual([]);
    const other = table('Earth Cradle of the Federation', [card('r141', RULE_141, 'down')], [card('r6', RULE_6)]);
    expect(offersFor(nextTurn(other), 'r141')).toEqual([]);
  });
});
