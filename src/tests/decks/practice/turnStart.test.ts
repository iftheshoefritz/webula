import type { CardDefinition } from '../../../lib/cards';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { countersLeftOf, pendingPlayEffectOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { markableOnItsCard } from '../../../app/decks/practice/triggerMarks';
import { handPlayableOf } from '../../../app/decks/practice/handPlayable';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { anyOpponentHasHadTurn } from '../../../lib/tableView';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

// Issue #2149: the start-of-turn primitives (a mission row reads its own slot, the face and completion predicates,
// the first turn, the mandatory stage, "any opponent has had a turn"), each on an invented card, and Ceti Alpha V
// Forge Settlement and Boreth Place of Questions.

// The invented cards of this file, beside the real definitions: the trigger registry reads `CARD_DEFINITIONS` and the
// default definitions of `indexOf`, `abilityRowsOf` and `abilitiesOpenedBy` once, at load. A proxy, not a spread: the
// module is still loading when a card file's import reaches this mock again (as in `gains.test.ts`).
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
      turnStart('At the start of your turn, if this mission is complete, you may draw a card.', 'mission', {
        may: true,
        condition: thisMissionComplete(),
      }),
    ]),
    defineCard('Invented Beacon', [turnStart('At the start of your turn, draw a card.', 'core', {})]),
    defineCard('Invented Lantern', [turnStart('At the start of your turn, you may draw a card.', 'core', { may: true })]),
    defineCard('Invented Sailor', [turnStart('At the start of your turn, you may draw a card.', 'table', { may: true })]),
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
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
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
const skip = (game: GameState, source: string) =>
  send(game, { type: 'skipTrigger', target: pendingTriggersOf(game)[indexOfOffer(game, source)].target });
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

// Issue #3279: every offer shows in the stack, and Pass declines every optional one; the mark on a card in sight is a
// shortcut (`triggerMarks.ts`).
describe('one stack and one Pass for every trigger offer (#3279)', () => {
  const stack = (game: GameState) => (triggerWindowOf(game)?.offers ?? []).map((o) => o.name);
  const marked = (game: GameState) =>
    (triggerWindowOf(game)?.offers ?? []).filter((o) => markableOnItsCard(game.table, o)).map((o) => o.name);
  const sailor = (id: string) => card(id, { type: 'personnel', name: 'invented sailor', originalName: 'Invented Sailor' });
  const ensign = card('ensign', { type: 'personnel', name: 'invented ensign', originalName: 'Invented Ensign', cost: '1' });
  const withTeam = (t: TableState): TableState => ({
    ...t,
    missions: t.missions.map((m, i) => (i === 1 ? { ...m, awayTeam: [sailor('sailor')] } : m)),
  });
  const playable = (game: GameState, triggerWindow = triggerWindowOf(game)) =>
    handPlayableOf({
      table: game.table,
      log: game.log,
      resolveEvents: true,
      checkRules: false,
      orderPlayableIds: new Set(),
      abilityOffers: [],
      triggerWindow,
    }).get(ensign.id);

  it('marks a mandatory offer of a card in sight, holds Pass while it stands, then offers the optional ones', () => {
    const game = nextTurn(initialGameState(table([HQ, OUTPOST], { core: [event('beacon', 'Invented Beacon')] })));
    expect([stack(game), marked(game)]).toEqual([['Invented Beacon'], ['Invented Beacon']]);
    expect(send(game, { type: 'passTriggers' })).toBe(game);
    const answered = skip(game, 'beacon');
    expect([stack(answered), marked(answered)]).toEqual([['Invented Outpost'], ['Invented Outpost']]);
  });

  it('declines the offers of cards in sight and out of sight in one Pass, which one undo takes back', () => {
    const game = nextTurn(initialGameState(withTeam(table([HQ, OUTPOST], { hand: [ensign] }))));
    expect([stack(game).sort(), marked(game)]).toEqual([['Invented Outpost', 'Invented Sailor'], ['Invented Outpost']]);
    expect(playable(game)).toEqual({ playable: false, reason: expect.stringContaining('Start of turn') });
    const passed = send(game, { type: 'passTriggers' });
    const entry = passed.log[passed.log.length - 1];
    expect(entry.kind).toBe('triggersPassed');
    expect(entry.kind === 'triggersPassed' && entry.targets.map((t) => t.source).sort()).toEqual(['outpost', 'sailor']);
    expect(passed.log).toHaveLength(game.log.length + 1);
    expect(stack(passed)).toEqual([]);
    expect([countersLeftOf(passed), passed.table.segment]).toEqual([countersLeftOf(game), game.table.segment]);
    // The hand reads as in play and draw again: no start-of-turn reason (#3259).
    expect(playable(passed)).toEqual(playable(passed, null));
    expect(JSON.stringify(playable(passed))).not.toContain('Start of turn');
    expect(send(passed, { type: 'passTriggers' })).toBe(passed);
    expect(stack(send(passed, { type: 'undo' })).sort()).toEqual(['Invented Outpost', 'Invented Sailor']);
  });

  it('marks an offer of any event on a card in sight, but a hand card only for the start of the turn', () => {
    const game = nextTurn(initialGameState(table([HQ, OUTPOST], { hand: [ensign] })));
    const [offer] = triggerWindowOf(game)!.offers;
    const inHand = { ...offer, source: ensign };
    const ending = { ...offer, event: { kind: 'turnEnding' } } as TriggerOffer;
    expect(markableOnItsCard(game.table, ending)).toBe(true);
    expect(markableOnItsCard(game.table, inHand)).toBe(true);
    expect(markableOnItsCard(game.table, { ...ending, source: ensign })).toBe(false);
    expect(markableOnItsCard(game.table, { ...offer, row: { ...offer.row, source: 'botDeck' } })).toBe(false);
    expect(markableOnItsCard(game.table, { ...offer, target: { ...offer.target, rule: true } } as TriggerOffer)).toBe(false);
    expect(markableOnItsCard(game.table, { ...offer, source: sailor('away') })).toBe(false);
  });
});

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
    expect(offered(nextTurn(send(game, { type: 'setMissionCompleted', missionIndex: 1, completed: true })))).toEqual([
      'Invented Ruin@ruin',
    ]);
  });

  it('keeps a mandatory row in the mandatory stage, with Skip, ahead of an optional one', () => {
    const game = nextTurn(initialGameState(table([HQ, OUTPOST], { core: [event('beacon', 'Invented Beacon')] })));
    const window = triggerWindowOf(game);
    expect(window?.stage).toBe('mandatory');
    expect(window?.offers.map((o) => o.name)).toEqual(['Invented Beacon']);
    expect(window?.pass).toEqual([]);
    // Pass skips nothing while the mandatory row stands.
    expect(send(game, { type: 'passTriggers' })).toBe(game);
    // Skip is kept; then the optional stage, which Pass declines (#3279).
    const skipped = skip(game, 'beacon');
    expect(triggerWindowOf(skipped)?.stage).toBe('optional');
    expect(offered(send(skipped, { type: 'passTriggers' }))).toEqual([]);
    expect(offered(skip(skipped, 'outpost'))).toEqual([]);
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

  it("is offered at Draw 7 with Qo'noS, and downloads Kahless into the hand", () => {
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

// Issue #2150: the other start-of-turn missions, each with its real definition.
describe('the other start-of-turn missions (#2150)', () => {
  const hand = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`h${i + 1}`, {}));
  const inHand = (n: number) => hand(n).map((c) => ({ ...c, face: 'up' as const }));
  const named = (id: string, name: string, extra: Record<string, unknown> = {}) =>
    deckCard(id, { name: name.toLowerCase(), originalName: name, ...extra });

  // "At the start of your turn, you may discard six cards from hand to draw five cards."
  it('Ceti Alpha V Find Lifeless World: discards six cards from hand to draw five', () => {
    const LIFELESS = mission('lifeless', 'Ceti Alpha V Find Lifeless World');
    expect(offered(nextTurn(initialGameState(table([HQ, LIFELESS], { hand: inHand(5) }))))).toEqual([]);
    const game = nextTurn(initialGameState(table([HQ, LIFELESS], { hand: inHand(6) })));
    expect(offered(game)).toEqual(['Ceti Alpha V Find Lifeless World@lifeless']);
    expect(take(game, 'lifeless', ['h1', 'h2', 'h3', 'h4', 'h5'])).toBe(game);
    const taken = take(game, 'lifeless', ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
    expect(taken.table.discard).toHaveLength(6);
    const drawn = send(taken, { type: 'effectStep', ids: [] });
    expect(drawn.table.hand).toHaveLength(game.table.hand.length - 6 + 5);
  });

  // "At the start of each of your turns, you may discard a card from hand to download {For the Cause}."
  it('Athos IV Maquis Base: discards a card from hand to download For the Cause into the hand', () => {
    const ATHOS = mission('athos', 'Athos IV Maquis Base', 'h');
    const deck = [deckCard('d1'), named('cause', 'For the Cause'), deckCard('d2')];
    expect(offered(nextTurn(initialGameState(table([ATHOS], { drawDeck: deck, hand: [] }))))).toEqual([]);
    const game = nextTurn(initialGameState(table([ATHOS], { drawDeck: deck, hand: inHand(2) })));
    expect(offered(game)).toEqual(['Athos IV Maquis Base@athos']);
    const downloaded = send(take(game, 'athos', ['h1']), { type: 'effectStep', ids: ['cause'] });
    expect(downloaded.table.hand.map((c) => c.id)).toContain('cause');
    expect(downloaded.table.discard.map((c) => c.id)).toEqual(['h1']);
  });

  // "At the start ofyour turn, you may discard a card from hand to download {Finding Our Way}." (CL, Promo); the MAH
  // copy spells it "of your".
  it("Caretaker's Array Protect Ocampa: from every copy, downloads Finding Our Way into the hand", () => {
    const deck = [deckCard('d1'), named('fow', 'Finding Our Way'), deckCard('d2')];
    for (const name of [
      "Caretaker's Array Protect Ocampa",
      "Caretaker's Array Protect Ocampa (MAH)",
      "Caretaker's Array Protect Ocampa (Promo)",
    ]) {
      const game = nextTurn(initialGameState(table([HQ, mission('array', name, 's')], { drawDeck: deck, hand: inHand(1) })));
      expect(offered(game)).toEqual(["Caretaker's Array Protect Ocampa@array"]);
      const downloaded = send(take(game, 'array', ['h1']), { type: 'effectStep', ids: ['fow'] });
      expect(downloaded.table.hand.map((c) => c.id)).toEqual(['fow']);
    }
  });

  // "At the start of your turn, you may discard four cards from hand to download a Temporal ship."
  it('Curnab Sector Prevent Historical Disruption: discards four cards to download a Temporal ship', () => {
    const CURNAB = mission('curnab', 'Curnab Sector Prevent Historical Disruption', 's');
    const ship = named('timeship', 'Timeship', { type: 'ship', keywords: 'temporal' });
    const other = named('cruiser', 'Cruiser', { type: 'ship', keywords: '' });
    const deck = [other, ship, deckCard('d1')];
    expect(offered(nextTurn(initialGameState(table([HQ, CURNAB], { drawDeck: deck, hand: inHand(3) }))))).toEqual([]);
    const game = nextTurn(initialGameState(table([HQ, CURNAB], { drawDeck: deck, hand: inHand(4) })));
    const taken = take(game, 'curnab', ['h1', 'h2', 'h3', 'h4']);
    expect(send(taken, { type: 'effectStep', ids: ['cruiser'] })).toBe(taken);
    expect(send(taken, { type: 'effectStep', ids: ['timeship'] }).table.hand.map((c) => c.id)).toEqual(['timeship']);
  });

  // "At the start of each of your turns, if your staffed [Maq] ship is at this mission, you may draw a card."
  it('Soltok IV: offered only with a staffed [Maq] ship at its slot, and draws a card', () => {
    const SOLTOK = mission('soltok', 'Soltok IV Transport "Medical Supplies"');
    const crewman = card('crewman', { type: 'personnel', name: 'crewman', originalName: 'Crewman' });
    const ship = (id: string, icons: string, crew: CardInstance[]) =>
      card(id, { type: 'ship', name: id, originalName: id, icons }, { crew });
    const withShips = (slot: number, ships: CardInstance[]) => {
      const t = table([HQ, SOLTOK, NEAR]);
      return { ...t, missions: t.missions.map((m, i) => (i === slot ? { ...m, ships } : m)) };
    };
    expect(offered(nextTurn(initialGameState(withShips(1, [ship('raider', '[Maq]', [])]))))).toEqual([]);
    expect(offered(nextTurn(initialGameState(withShips(1, [ship('cruiser', '[Fed]', [crewman])]))))).toEqual([]);
    expect(offered(nextTurn(initialGameState(withShips(2, [ship('raider', '[Maq]', [crewman])]))))).toEqual([]);
    const game = nextTurn(initialGameState(withShips(1, [ship('raider', '[Maq]', [crewman])])));
    expect(offered(game)).toEqual(['Soltok IV Transport "Medical Supplies"@soltok']);
    expect(send(take(game, 'soltok'), { type: 'effectStep', ids: [] }).table.hand).toHaveLength(game.table.hand.length + 1);
  });

  // "At the start of your turn, if this is your first turn and any opponent has had a turn, you may download a
  // personnel." The solo table's player always takes turn 1 (Setting Up the Game, p. 6).
  it('Gateway Historical Research: not offered at Draw 7, nor at Next turn', () => {
    const GATEWAY = mission('gateway', 'Gateway Historical Research');
    const deck = [...hand(7), deckCard('kahless', { type: 'personnel' })];
    const opening = draw7(table([HQ, GATEWAY], { drawDeck: deck }));
    expect(opening.table.hand).toHaveLength(7);
    expect(offered(opening)).toEqual([]);
    expect(offered(nextTurn(opening))).toEqual([]);
  });

  // "At the start of your first turn, name a personnel." No "may": the mandatory stage.
  it('Sendrii System Seek Savior: in the mandatory stage at Draw 7, with Skip, and names a personnel on the mission', () => {
    const SENDRII = mission('sendrii', 'Sendrii System Seek Savior', 's');
    const opening = draw7(table([HQ, SENDRII, FORGE], { drawDeck: [...hand(7), TO_RULE] }));
    const window = triggerWindowOf(opening);
    expect(window?.stage).toBe('mandatory');
    expect(window?.offers.map((o) => o.name)).toEqual(['Sendrii System Seek Savior']);
    expect(send(opening, { type: 'passTriggers' })).toBe(opening);
    // Skip is kept; the optional Forge Settlement follows.
    expect(offered(skip(opening, 'sendrii'))).toEqual(['Ceti Alpha V Forge Settlement@forge']);
    const taken = take(opening, 'sendrii');
    const done = send(taken, { type: 'effectStep', name: 'Kahless' });
    expect(done.table.missions[1].mission?.named).toBe('Kahless');
    expect(offered(done)).toEqual(['Ceti Alpha V Forge Settlement@forge']);
    // Not at turn 2.
    expect(offered(nextTurn(initialGameState(table([HQ, SENDRII]))))).toEqual([]);
  });
});

// Issue #2148: the first-turn cards of the hand, each with its real definition. Each one's use discards it from the
// hand, and none is offered at the turnStarted of turn 2.
describe('the first-turn cards of the hand (#2148)', () => {
  const hand = (n: number, from = 1) => Array.from({ length: n }, (_, i) => deckCard(`h${i + from}`));
  const personnelCard = (id: string, name: string) =>
    deckCard(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2' });
  const headquarters = (id: string, name: string, title: string, extra: Record<string, unknown> = {}) =>
    mission(id, name, 'h', { title, ...extra });
  const FERENGINAR = headquarters('ferenginar', 'Ferenginar Financial Center', 'ferenginar');
  const UNICOMPLEX = headquarters('unicomplex', 'Unicomplex Root of the Hive Mind', 'unicomplex');
  const CARDASSIA = headquarters('cardassia', 'Cardassia Prime Hub of Government', 'cardassia prime');
  // The deck of Draw 7: the hand card on top, six others, then `rest`.
  const deckWith = (top: CardInstance, rest: CardInstance[] = []) => [top, ...hand(6, 2), ...rest, ...hand(3, 20)];

  // "At the start of your first turn, you may discard this card from hand to shuffle your hand into your deck, then
  // draw six cards."
  it('Obrist Temporal Tactician: offered at Draw 7 from the hand, shuffles the hand into the deck and draws six', () => {
    const OBRIST = personnelCard('obrist', 'Obrist Temporal Tactician');
    const opening = draw7(table([HQ, NEAR], { drawDeck: deckWith(OBRIST) }));
    expect(opening.table.hand.map((c) => c.id)).toContain('obrist');
    expect(offered(opening)).toEqual(['Obrist Temporal Tactician@obrist']);
    const taken = take(opening, 'obrist');
    expect(taken.table.discard.map((c) => c.id)).toEqual(['obrist']);
    expect(taken.table.hand).toHaveLength(6);
    expect(taken.table.drawDeck).toHaveLength(opening.table.drawDeck.length);
    expect(lastText(taken)).toBe(
      'Obrist Temporal Tactician: discarded Obrist Temporal Tactician, then shuffled 6 cards of the hand into the draw deck, drew 6 cards',
    );
    expect(pendingTriggerOf(taken)).toBeNull();
    // "Your first turn": not at turn 2, after a skip nor with the card in the hand from the start.
    expect(offered(nextTurn(skip(opening, 'obrist')))).toEqual([]);
    expect(offered(nextTurn(initialGameState(table([HQ, NEAR], { hand: [{ ...OBRIST, face: 'up' }] }))))).toEqual([]);
  });

  // "At the start of your first turn, if you command {Ferenginar}, you may discard this card from hand to download a
  // non-Artifact Commodity event."
  it('Levin: with Ferenginar, downloads a non-Artifact Commodity event into the hand', () => {
    const LEVIN = personnelCard('levin', 'Levin');
    const artifact = deckCard('relic', { name: 'relic', originalName: 'Relic', keywords: 'Artifact. Commodity.' });
    const latinum = deckCard('latinum', { name: 'latinum', originalName: 'Latinum', keywords: 'Commodity.' });
    const deck = deckWith(LEVIN, [artifact, latinum]);
    expect(offered(draw7(table([HQ, NEAR], { drawDeck: deck })))).toEqual([]);
    const opening = draw7(table([FERENGINAR, NEAR], { drawDeck: deck }));
    expect(offered(opening)).toEqual(['Levin@levin']);
    const taken = take(opening, 'levin');
    expect(taken.table.discard.map((c) => c.id)).toEqual(['levin']);
    expect(send(taken, { type: 'effectStep', ids: ['relic'] })).toBe(taken);
    const downloaded = send(taken, { type: 'effectStep', ids: ['latinum'] });
    expect(downloaded.table.hand.map((c) => c.id)).toContain('latinum');
    expect(offered(nextTurn(skip(opening, 'levin')))).toEqual([]);
  });

  // "At the start of your first turn, if you command {[HQ] Cardassia Prime}, you may discard this card from hand to
  // download an Assault or Maneuver event."
  it('Memad: with Cardassia Prime, downloads an Assault or Maneuver event into the hand', () => {
    const MEMAD = personnelCard('memad', 'Memad');
    const maneuver = deckCard('flank', { name: 'flank', originalName: 'Flank', keywords: 'Maneuver.' });
    const plain = deckCard('plain', { name: 'plain', originalName: 'Plain', keywords: 'Decay.' });
    const deck = deckWith(MEMAD, [plain, maneuver]);
    expect(offered(draw7(table([HQ, NEAR], { drawDeck: deck })))).toEqual([]);
    const opening = draw7(table([CARDASSIA, NEAR], { drawDeck: deck }));
    expect(offered(opening)).toEqual(['Memad@memad']);
    const taken = take(opening, 'memad');
    expect(taken.table.discard.map((c) => c.id)).toEqual(['memad']);
    expect(send(taken, { type: 'effectStep', ids: ['plain'] })).toBe(taken);
    expect(send(taken, { type: 'effectStep', ids: ['flank'] }).table.hand.map((c) => c.id)).toContain('flank');
  });

  // "At the start of your first turn, if you command {Unicomplex}, you may discard this card from hand to draw a card
  // for each of your missions worth 50 or more points."
  it('Purification Drone: with Unicomplex, draws a card for each mission worth 50 or more points', () => {
    const DRONE = personnelCard('drone', 'Purification Drone');
    const worth = (id: string, points: string) => mission(id, `Mission ${id}`, 'p', { points });
    const missions = [UNICOMPLEX, worth('m50', '50'), worth('m40', '40'), worth('m55', '55')];
    expect(offered(draw7(table([HQ, ...missions.slice(1)], { drawDeck: deckWith(DRONE) })))).toEqual([]);
    const opening = draw7(table(missions, { drawDeck: deckWith(DRONE) }));
    expect(offered(opening)).toEqual(['Purification Drone@drone']);
    const taken = take(opening, 'drone');
    expect(taken.table.discard.map((c) => c.id)).toEqual(['drone']);
    expect(taken.table.hand).toHaveLength(7 - 1 + 2);
    expect(pendingTriggerOf(taken)).toBeNull();
  });

  // "At the start of your first turn, if you command {Qo'noS}, you may discard this card from hand to draw a card for
  // each non-headquarters mission you command that requires Treachery."
  it("Ortakin: with Qo'noS, draws a card for each non-headquarters mission that requires Treachery", () => {
    const ORTAKIN = personnelCard('ortakin', 'Ortakin');
    const requiring = (id: string, skills: string) => mission(id, `Mission ${id}`, 'p', { skills });
    const qonos = { ...QONOS, card: { ...QONOS.card, skills: 'Treachery' } };
    const missions = [
      qonos,
      requiring('t1', 'Treachery, Cunning>30'),
      requiring('t2', 'Honor, Security'),
      requiring('t3', 'Diplomacy or Treachery'),
    ];
    expect(offered(draw7(table([HQ, ...missions.slice(1)], { drawDeck: deckWith(ORTAKIN) })))).toEqual([]);
    const opening = draw7(table(missions, { drawDeck: deckWith(ORTAKIN) }));
    expect(offered(opening)).toEqual(['Ortakin@ortakin']);
    const taken = take(opening, 'ortakin');
    expect(taken.table.discard.map((c) => c.id)).toEqual(['ortakin']);
    expect(taken.table.hand).toHaveLength(7 - 1 + 2);
    expect(offered(nextTurn(taken))).toEqual([]);
  });
});

// Issue #2175: U.S.S. Oberth, Plasma Storm Depths, Briori Sector and Kreetassa, each with its real definition.
describe('Oberth, Plasma Storm Depths, Briori Sector and Kreetassa (#2175)', () => {
  const hand = (n: number, from = 1) => Array.from({ length: n }, (_, i) => deckCard(`h${i + from}`));
  const named = (id: string, name: string, extra: Record<string, unknown> = {}) =>
    deckCard(id, { name: name.toLowerCase(), originalName: name, ...extra });
  const personnelCard = (id: string) => named(id, `Crewman ${id}`, { type: 'personnel', cost: '2' });

  // "At the start of your first turn, if you command Earth, you may reveal this card from hand to make each player
  // draw a card."
  describe('U.S.S. Oberth', () => {
    const OBERTH = named('oberth', 'U.S.S. Oberth', { type: 'ship', cost: '2' });
    const EARTH = mission('earth', 'Earth, Lush and Beautiful Home', 'h', { title: 'earth' });
    const deck = [OBERTH, ...hand(6, 2), ...hand(3, 20)];

    it('is offered at Draw 7 with Earth, keeps the card in the hand, and draws a card', () => {
      expect(offered(draw7(table([HQ, NEAR], { drawDeck: deck })))).toEqual([]);
      const opening = draw7(table([EARTH, NEAR], { drawDeck: deck }));
      expect(offered(opening)).toEqual(['U.S.S. Oberth@oberth']);
      const taken = take(opening, 'oberth');
      expect(taken.table.hand.map((c) => c.id)).toContain('oberth');
      expect(taken.table.discard).toEqual([]);
      expect(taken.table.hand).toHaveLength(8);
      expect(lastText(taken)).toBe('U.S.S. Oberth: revealed U.S.S. Oberth from the hand, then drew 1 card');
      expect(pendingTriggerOf(taken)).toBeNull();
      expect(offered(nextTurn(skip(opening, 'oberth')))).toEqual([]);
    });

    it("logs the bot's draw as having no effect in a bot game", () => {
      const taken = take(draw7(table([EARTH, NEAR], { drawDeck: deck, opponent: 'bot' })), 'oberth');
      expect(lastText(taken)).toBe("U.S.S. Oberth: revealed U.S.S. Oberth from the hand, then drew 1 card, the bot's draw has no effect");
    });
  });

  // "At the start of your first turn, if each of your other missions is a non-headquarters [DQ] mission, you may
  // discard three cards (or two personnel) from hand to download a [Voy] ship."
  describe('Plasma Storm Depths Search for Missing Vessel', () => {
    const PLASMA = mission('plasma', 'Plasma Storm Depths Search for Missing Vessel', 's', { quadrant: 'd' });
    const delta = (id: string) => mission(id, `Delta ${id}`, 'p', { quadrant: 'd' });
    const VOY = named('voy', 'Voyager', { type: 'ship', icons: '[Voy]' });
    const OTHER = named('other', 'Other Ship', { type: 'ship', icons: '[Fed]' });
    const deckOf = (top: CardInstance[]) => [...top, ...hand(7 - top.length, 10), OTHER, VOY, deckCard('d1')];

    it('is offered only while every other mission is a non-headquarters [DQ] mission', () => {
      expect(offered(draw7(table([delta('m1'), PLASMA, delta('m2')], { drawDeck: deckOf([]) })))).toEqual([
        'Plasma Storm Depths Search for Missing Vessel@plasma',
      ]);
      expect(offered(draw7(table([HQ, PLASMA, delta('m2')], { drawDeck: deckOf([]) })))).toEqual([]);
      expect(offered(draw7(table([NEAR, PLASMA, delta('m2')], { drawDeck: deckOf([]) })))).toEqual([]);
      // Not at turn 2.
      expect(
        offered(nextTurn(initialGameState(table([delta('m1'), PLASMA], { hand: hand(3).map((c) => ({ ...c, face: 'up' as const })) })))),
      ).toEqual([]);
    });

    it('discards three cards, or two personnel, from hand to download a [Voy] ship', () => {
      const missions = [delta('m1'), PLASMA, delta('m2')];
      const opening = draw7(table(missions, { drawDeck: deckOf([personnelCard('p1'), personnelCard('p2')]) }));
      const target = pendingTriggersOf(opening)[0].target;
      const use = (option: number, ids: string[]) => send(opening, { type: 'useTrigger', target, option, ids });
      // Two cards that are not personnel pay neither option.
      expect(use(1, ['h10', 'h11'])).toBe(opening);
      expect(use(0, ['h10', 'h11'])).toBe(opening);
      const twoPersonnel = use(1, ['p1', 'p2']);
      expect(twoPersonnel.table.discard.map((c) => c.id)).toEqual(['p1', 'p2']);
      const threeCards = use(0, ['h10', 'h11', 'h12']);
      expect(threeCards.table.discard).toHaveLength(3);
      expect(send(threeCards, { type: 'effectStep', ids: ['other'] })).toBe(threeCards);
      expect(send(threeCards, { type: 'effectStep', ids: ['voy'] }).table.hand.map((c) => c.id)).toContain('voy');
    });

    it('is not offered while the hand can pay neither option', () => {
      const PLASMA_ONLY = table([delta('m1'), PLASMA], { drawDeck: hand(2), openingHand: 'pending' });
      expect(offered(send(initialGameState(PLASMA_ONLY), { type: 'drawOpeningHand' }))).toEqual([]);
    });
  });

  // "At the start of your first turn, you may reveal your hand. If you do not reveal an interrupt, you may shuffle your
  // hand into your deck, then draw seven cards."
  describe('Briori Sector Investigate Corrosion', () => {
    const BRIORI = mission('briori', 'Briori Sector Investigate Corrosion', 's');
    const deck = [...hand(7), ...hand(10, 20)];

    it('reveals the hand, then may shuffle it into the deck and draw seven', () => {
      const opening = draw7(table([HQ, BRIORI], { drawDeck: deck }));
      expect(offered(opening)).toEqual(['Briori Sector Investigate Corrosion@briori']);
      const revealed = take(opening, 'briori');
      expect(lastText(revealed)).toBe(
        'Briori Sector Investigate Corrosion: revealed the hand: Card h1, Card h2, Card h3, Card h4, Card h5, Card h6 and Card h7',
      );
      expect(revealed.table.hand).toEqual(opening.table.hand);
      const pending = pendingTriggerOf(revealed);
      expect(pending?.stage.lead.kind).toBe('shuffle');
      expect(pending?.stage.may).toBe(true);
      // #2660: the panel's prompt comes from the steps, not the card's clause.
      const { result } = renderHook(() =>
        useEffectStages({
          table: revealed.table,
          game: revealed,
          data: [],
          dispatch: jest.fn(),
          nameCardOptionsOf: () => ({ what: '', titles: [] }),
          setOpenHand: jest.fn(),
        }),
      );
      expect(result.current.triggerStep).toMatchObject({ step: 'attemptChange', text: 'Shuffle your hand into your deck, then draw 7' });
      const redrawn = send(revealed, { type: 'effectStep' });
      expect(redrawn.table.hand).toHaveLength(7);
      expect(redrawn.table.drawDeck).toHaveLength(opening.table.drawDeck.length);
      expect([...redrawn.table.hand, ...redrawn.table.drawDeck].map((c) => c.id).sort()).toEqual(
        [...opening.table.hand, ...opening.table.drawDeck].map((c) => c.id).sort(),
      );
      expect(lastText(redrawn)).toContain('shuffled 7 cards of the hand into the draw deck, drew 7 cards');
      expect(pendingTriggerOf(redrawn)).toBeNull();
      expect(offered(nextTurn(redrawn))).toEqual([]);
    });

    it('refuses the shuffle after it revealed an interrupt; the player ends the stage', () => {
      const withInterrupt = [named('int', 'Some Interrupt', { type: 'interrupt' }), ...deck.slice(1)];
      const revealed = take(draw7(table([HQ, BRIORI], { drawDeck: withInterrupt })), 'briori');
      expect(lastText(revealed)).toContain('Some Interrupt');
      expect(send(revealed, { type: 'effectStep' })).toBe(revealed);
      const ended = send(revealed, { type: 'effectSkip' });
      expect(pendingTriggerOf(ended)).toBeNull();
      expect(ended.table.hand).toEqual(revealed.table.hand);
    });
  });

  // "At the start of your first turn, you may download up to two Rituals. Place one in your core and discard the other."
  describe('Kreetassa Perform Intricate Ritual', () => {
    const KREETASSA = mission('kreetassa', 'Kreetassa Perform Intricate Ritual');
    const ritual = (id: string) => named(id, `Ritual ${id}`, { keywords: 'Ritual.' });
    const deck = [...hand(7), deckCard('d1'), ritual('r1'), deckCard('d2'), ritual('r2')];

    it('is offered at Draw 7, not at turn 2', () => {
      const opening = draw7(table([HQ, KREETASSA], { drawDeck: deck }));
      expect(offered(opening)).toEqual(['Kreetassa Perform Intricate Ritual@kreetassa']);
      expect(offered(nextTurn(skip(opening, 'kreetassa')))).toEqual([]);
      expect(offered(nextTurn(initialGameState(table([HQ, KREETASSA], { drawDeck: deck }))))).toEqual([]);
    });

    it('places the first Ritual picked in the core and discards the other', () => {
      const taken = take(draw7(table([HQ, KREETASSA], { drawDeck: deck })), 'kreetassa');
      expect(send(taken, { type: 'effectStep', ids: ['d1'] })).toBe(taken);
      const done = send(taken, { type: 'effectStep', ids: ['r2', 'r1'] });
      expect(done.table.core.map((c) => c.id)).toEqual(['r2']);
      expect(done.table.discard.map((c) => c.id)).toEqual(['r1']);
      expect(done.table.hand).toHaveLength(7);
      expect(lastText(done)).toBe(
        'Kreetassa Perform Intricate Ritual: downloaded Ritual r2 and Ritual r1, shuffled the draw deck, placed Ritual r2 in the core, discarded Ritual r1',
      );
      // One Ritual goes into the core.
      const one = send(taken, { type: 'effectStep', ids: ['r1'] });
      expect(one.table.core.map((c) => c.id)).toEqual(['r1']);
      expect(one.table.discard).toEqual([]);
    });

    // #3111: "A place is not a play" (Glossary › play and place, p. 18), so the Ritual's "When you play this event" is not due.
    it('places a Ritual with no draw', () => {
      const tea = named('tea', 'Klingon Tea Ceremony', { keywords: 'Ritual.' });
      const taken = take(draw7(table([HQ, KREETASSA], { drawDeck: [...hand(7), deckCard('d1'), tea] })), 'kreetassa');
      const done = send(taken, { type: 'effectStep', ids: ['tea'] });
      expect(done.table.core.map((c) => c.id)).toEqual(['tea']);
      expect(pendingPlayEffectOf(done)).toBeNull();
      expect(done.table.hand).toHaveLength(7);
    });
  });
});
