import type { CardDefinition } from '../../../lib/cards';
import { GameAction, GameState, gameReducer, initialGameState, logEntryText, pendingTriggerOf, withShuffleOrders } from '../../../app/decks/practice/gameLog';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { anyOpponentHasHadTurn } from '../../../lib/tableView';

// Issue #2149: the start-of-turn primitives (a mission row reads its own slot, the face and completion predicates,
// the first turn, the mandatory stage, "any opponent has had a turn"), each on an invented card, and Ceti Alpha V
// Forge Settlement and Boreth Place of Questions.

// The invented cards of this file, beside the real definitions: the trigger registry reads `CARD_DEFINITIONS` and the
// default definitions of `indexOf`, `abilityRowsOf` and `abilitiesOpenedBy` once, at load. A proxy, not a spread: the
// module is still loading when a set file's import reaches this mock again (as in `gains.test.ts`).
jest.mock('../../../lib/cards', () => {
  const actual = jest.requireActual('../../../lib/cards');
  let all: readonly CardDefinition[] | undefined;
  const definitions = () => (all ??= [...actual.CARD_DEFINITIONS, ...mockInventedDefinitions()]);
  const withDefault =
    (f: (...args: unknown[]) => unknown, at: number) =>
    (...args: unknown[]) => {
      const full = [...args];
      if (full[at] === undefined) full[at] = definitions();
      return f(...full);
    };
  return new Proxy(actual, {
    get: (target, key) => {
      if (key === 'CARD_DEFINITIONS') return definitions();
      if (key === 'indexOf') return withDefault(target.indexOf, 1);
      if (key === 'abilityRowsOf') return withDefault(target.abilityRowsOf, 1);
      if (key === 'abilitiesOpenedBy') return withDefault(target.abilitiesOpenedBy, 2);
      return target[key];
    },
  });
});
function mockInventedDefinitions(): CardDefinition[] {
  const { defineCard } = jest.requireActual('../../../lib/cards/model');
  const { triggered } = jest.requireActual('../../../lib/cards/actionAbilities');
  const { triggerRow } = jest.requireActual('../../../lib/triggers/model');
  const { draw } = jest.requireActual('../../../lib/effectSteps');
  const { thisMissionComplete } = jest.requireActual('../../../lib/tableView');
  const turnStart = (text: string, source: string, extra: object) =>
    triggered({ turn: 'start' }, triggerRow(text, source, { kind: 'turnStarted' }, [draw(1)], extra));
  return [
    defineCard('Invented Outpost', [turnStart('At the start of your turn, you may draw a card.', 'mission', { may: true })]),
    defineCard('Invented Ruin', [
      turnStart('At the start of your turn, if this mission is complete, you may draw a card.', 'mission', { may: true, condition: thisMissionComplete() }),
    ]),
    defineCard('Invented Beacon', [turnStart('At the start of your turn, draw a card.', 'core', {})]),
    defineCard('Invented Lantern', [turnStart('At the start of your turn, you may draw a card.', 'core', { may: true })]),
  ];
}

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name, cost: '1' });
const mission = (id: string, name: string, missiontype = 'p', extra: Record<string, unknown> = {}) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a', ...extra });
const deckCard = (id: string, extra: Record<string, unknown> = {}) =>
  card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1', ...extra }, { face: 'down' });

const HQ = mission('hq', 'Home Base', 'h');
const NEAR = mission('near', 'Near Rock');
const OUTPOST = mission('outpost', 'Invented Outpost');
const RUIN = mission('ruin', 'Invented Ruin');
const FORGE = mission('forge', 'Ceti Alpha V Forge Settlement', 'p', { backimagefile: 'forge-back' });
const FORGE_MAH = mission('forge-mah', 'Ceti Alpha V Forge Settlement (MAH)', 'p', { backimagefile: 'forge-back' });
const BORETH = mission('boreth', 'Boreth Place of Questions');
// The card data's `Title` column, lowercased as `parseCardData` keeps it.
const QONOS = mission('qonos', "Qo'noS Heart of the Empire", 'h', { title: "qo'nos" });
const TO_RULE = deckCard('trh', { name: 'to rule in hell', originalName: 'To Rule in Hell' });
const KAHLESS = deckCard('kahless', { type: 'personnel', name: 'kahless', originalName: 'Kahless', cost: '4' });

function table(missions: (CardInstance | null)[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    drawDeck: Array.from({ length: 12 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: missions[i] ?? null, ships: [], awayTeam: [], underMission: [] })),
    ...extra,
  };
}

// The page's dispatch: the action with its shuffle orders, then the reducer.
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const draw7 = (t: TableState) => send(initialGameState({ ...t, openingHand: 'pending' }), { type: 'drawOpeningHand' });
const nextTurn = (game: GameState) => send(game, { type: 'nextTurn' });
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => `${o.name}@${o.target.source}`);
const indexOfOffer = (game: GameState, source: string) => pendingTriggersOf(game).findIndex((o) => o.target.source === source);
const take = (game: GameState, source: string, ids?: string[]) =>
  send(game, { type: 'useTrigger', target: pendingTriggersOf(game)[indexOfOffer(game, source)].target, ...(ids ? { ids } : {}) });
const skip = (game: GameState, source: string) => send(game, { type: 'skipTrigger', target: pendingTriggersOf(game)[indexOfOffer(game, source)].target });
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('the start of the turn (#2149)', () => {
  // "When your turn begins, you may complete any actions that happen "at the start of each of your turns." … You may
  // perform them in any order." (Turn Sequence, p. 8)
  it('offers two start-of-turn sources as two chips, taken in any order', () => {
    const game = nextTurn(initialGameState(table([HQ, OUTPOST], { core: [event('lantern', 'Invented Lantern')] })));
    expect(offered(game).sort()).toEqual(['Invented Lantern@lantern', 'Invented Outpost@outpost']);
    // The second chip first, then the first: both apply.
    const second = send(take(game, 'outpost'), { type: 'effectStep', ids: [] });
    expect(pendingTriggerOf(second)).toBeNull();
    expect(offered(second)).toEqual(['Invented Lantern@lantern']);
    const both = send(take(second, 'lantern'), { type: 'effectStep', ids: [] });
    expect(offered(both)).toEqual([]);
    expect(both.table.hand).toHaveLength(game.table.hand.length + 2);
  });

  // "Each of these actions may be performed only once per turn." (Turn Sequence, p. 8)
  it('offers a source once per turn, and again at the next turnStarted', () => {
    const game = nextTurn(initialGameState(table([HQ, OUTPOST])));
    expect(offered(game)).toEqual(['Invented Outpost@outpost']);
    const taken = send(take(game, 'outpost'), { type: 'effectStep', ids: [] });
    expect(offered(taken)).toEqual([]);
    expect(offered(skip(game, 'outpost'))).toEqual([]);
    expect(offered(nextTurn(taken))).toEqual(['Invented Outpost@outpost']);
  });

  it("offers a 'mission' row while its mission stands in the slot, and not for another mission", () => {
    expect(offered(nextTurn(initialGameState(table([HQ, OUTPOST]))))).toEqual(['Invented Outpost@outpost']);
    expect(offered(nextTurn(initialGameState(table([HQ, NEAR]))))).toEqual([]);
  });

  it("reads the condition of a 'mission' row at the source's own slot, as turnStarted has no mission", () => {
    const game = initialGameState(table([HQ, RUIN, NEAR]));
    expect(offered(nextTurn(game))).toEqual([]);
    // Another mission complete: not this one.
    expect(offered(nextTurn(send(game, { type: 'setMissionCompleted', missionIndex: 2, completed: true })))).toEqual([]);
    expect(offered(nextTurn(send(game, { type: 'setMissionCompleted', missionIndex: 1, completed: true })))).toEqual(['Invented Ruin@ruin']);
  });

  it('keeps a mandatory row in the mandatory stage, with Skip, ahead of an optional one; Pass leaves it', () => {
    const game = nextTurn(initialGameState(table([HQ, OUTPOST], { core: [event('beacon', 'Invented Beacon')] })));
    const window = triggerWindowOf(game);
    expect(window?.stage).toBe('mandatory');
    expect(window?.offers.map((o) => o.name)).toEqual(['Invented Beacon']);
    expect(window?.pass).toEqual([]);
    // Pass skips nothing while the mandatory row stands.
    expect(send(game, { type: 'passTriggers' })).toBe(game);
    // Skip is kept; then the optional stage, which Pass leaves.
    const skipped = skip(game, 'beacon');
    expect(triggerWindowOf(skipped)?.stage).toBe('optional');
    expect(offered(send(skipped, { type: 'passTriggers' }))).toEqual([]);
  });

  it('has no opponent who has had a turn on the solo table', () => {
    const view = tableViewOf(table([HQ, OUTPOST]));
    expect(anyOpponentHasHadTurn.holds(view)).toBe(false);
  });
});

describe('Ceti Alpha V Forge Settlement (#2149)', () => {
  const deck = [...Array.from({ length: 7 }, (_, i) => deckCard(`h${i + 1}`)), deckCard('d1'), TO_RULE, deckCard('d2')];

  it('is offered at Draw 7 and at Next turn, from either copy', () => {
    const opening = draw7(table([HQ, FORGE], { drawDeck: deck }));
    expect(opening.table.hand).toHaveLength(7);
    expect(offered(opening)).toEqual(['Ceti Alpha V Forge Settlement@forge']);
    expect(offered(nextTurn(skip(opening, 'forge')))).toEqual(['Ceti Alpha V Forge Settlement@forge']);
    expect(offered(draw7(table([HQ, FORGE_MAH], { drawDeck: deck })))).toEqual(['Ceti Alpha V Forge Settlement@forge-mah']);
  });

  it('is not offered with an empty hand: the discard is its cost', () => {
    expect(offered(nextTurn(initialGameState(table([HQ, FORGE], { drawDeck: [TO_RULE], hand: [] }))))).toEqual([]);
  });

  it('is not offered once the mission is flipped', () => {
    const flipped = send(initialGameState(table([HQ, FORGE], { drawDeck: deck })), { type: 'flipMission', id: 'forge' });
    expect(flipped.table.missions[1].mission?.flipped).toBe(true);
    expect(offered(draw7({ ...flipped.table }))).toEqual([]);
  });

  it('discards a card from hand to download To Rule in Hell into the hand, and shuffles', () => {
    const opening = draw7(table([HQ, FORGE], { drawDeck: deck }));
    // The discard is the use's cost: the take names one card of the hand.
    expect(take(opening, 'forge')).toBe(opening);
    const taken = take(opening, 'forge', ['h1']);
    expect(taken.table.discard.map((c) => c.id)).toEqual(['h1']);
    const downloaded = send(taken, { type: 'effectStep', ids: ['trh'] });
    expect(downloaded.table.hand.map((c) => c.id)).toEqual(['h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'trh']);
    expect(downloaded.table.drawDeck.map((c) => c.id).sort()).toEqual(['d1', 'd2']);
    expect(lastText(downloaded)).toContain('downloaded To Rule in Hell, shuffled the draw deck');
    expect(pendingTriggerOf(downloaded)).toBeNull();
  });
});

describe('Boreth Place of Questions (#2149)', () => {
  const deck = [...Array.from({ length: 7 }, (_, i) => deckCard(`h${i + 1}`)), KAHLESS, deckCard('d1')];

  it('is offered at Draw 7 with Qo\'noS, and downloads Kahless into the hand', () => {
    const opening = draw7(table([QONOS, BORETH], { drawDeck: deck }));
    expect(offered(opening)).toEqual(['Boreth Place of Questions@boreth']);
    const downloaded = send(take(opening, 'boreth'), { type: 'effectStep', ids: ['kahless'] });
    expect(downloaded.table.hand.map((c) => c.id)).toContain('kahless');
  });

  it("is not offered without Qo'noS, nor at turn 2", () => {
    expect(offered(draw7(table([HQ, BORETH], { drawDeck: deck })))).toEqual([]);
    const opening = draw7(table([QONOS, BORETH], { drawDeck: deck }));
    expect(offered(nextTurn(skip(opening, 'boreth')))).toEqual([]);
    expect(offered(nextTurn(initialGameState(table([QONOS, BORETH], { drawDeck: deck }))))).toEqual([]);
  });
});
