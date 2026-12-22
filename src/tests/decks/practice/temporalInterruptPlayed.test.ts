// Issue #2520: a played interrupt gives the `played` event. "You may execute only one order at a time. This includes
// playing interrupts" (Rulebook v4, 2. Execute Orders, p. 10), and "Interrupts have no cost." (Types of Cards ›
// Interrupt, p. 5). Each of the three plays of an interrupt, by an order, as a response from the hand and as an attempt
// ability, puts it in the resolving zone with one `played` event, whose responses come before its text resolves
// (Glossary › actions › Response actions, p. 15). The real Temporal interrupts are Quick Trip (an order), Temporal
// Delineation (a response at step 2.a) and Relative Dimensions (an attempt ability); Ohhhh! Nothing Happened! hears
// them in a bot game. The other cards are invented.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { playWindowOpen } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { TRIGGER_ROWS } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const real = (id: string, name: string): CardInstance => ({ id, card: rowsOf(name)[0] as CardInstance['card'], face: 'up' });
const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const dilemma = (id: string, name: string) =>
  card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name, dilemmatype: 'p' }, { face: 'down' });
const OHHHH = card('oh', {
  type: 'event',
  name: 'ohhhh! nothing happened!',
  originalName: 'Ohhhh! Nothing Happened!',
  keywords: 'Q. Temporal.',
});
const PILE = () => [dilemma('e1', 'Invented Echoes'), dilemma('t1', 'Invented Trap'), dilemma('r1', 'Invented Riddle')];

const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => o.name);
const takeOhhhh = (game: GameState) =>
  send(game, { type: 'useTrigger', target: pendingTriggersOf(game).find((o) => o.name === 'Ohhhh! Nothing Happened!')!.target });
const skipOhhhh = (game: GameState) =>
  send(game, { type: 'skipTrigger', target: pendingTriggersOf(game).find((o) => o.name === 'Ohhhh! Nothing Happened!')!.target });
const playedOf = (game: GameState) =>
  gameEventsOf(game.log[game.log.length - 1], game.table, game.log[game.log.length - 2]).filter((e) => e.kind === 'played');
const expectOnePlayed = (game: GameState, id: string, temporal: boolean) => {
  const played = playedOf(game);
  expect(played).toHaveLength(1);
  expect(played[0]).toMatchObject({ kind: 'played', card: { id }, type: 'interrupt', place: 'resolving' });
  expect(!!(played[0].kind === 'played' && played[0].traits?.keywords?.includes('temporal'))).toBe(temporal);
};

// The orders segment of a bot game, Ohhhh! in the core and the interrupt in the hand.
const ordersTable = (hand: CardInstance[], over: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  opponent: 'bot',
  segment: 'orders',
  core: [OHHHH],
  hand,
  dilemmaPile: PILE(),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' }),
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
  ...over,
});

describe('a Temporal interrupt played by an order (#2520): Quick Trip', () => {
  // "Order - Flip a dilemma pile."
  const used = () => send(initialGameState(ordersTable([real('qt', 'Quick Trip')])), { type: 'useOrder', id: 'qt', order: 1 });

  it('is in the resolving zone with one `played` event, and Ohhhh! is offered before the flip', () => {
    const game = used();
    expect(ids(game.table.resolving)).toEqual(['qt']);
    expectOnePlayed(game, 'qt', true);
    expect(offered(game)).toEqual(['Ohhhh! Nothing Happened!']);
    expect(playWindowOpen(game)).toBe(true);
    expect(ids(game.table.dilemmaPile)).toEqual(['e1', 't1', 'r1']);
  });

  it('uses Ohhhh! first: the named dilemma is removed and the event destroyed, then the flip runs', () => {
    const named = send(takeOhhhh(used()), { type: 'effectStep', name: 'Invented Trap' });
    expect(named.table.discard.find((c) => c.id === 'oh')).toBeDefined();
    expect(named.table.discard.find((c) => c.id === 't1')?.removedFromGame).toBe(true);
    expect(ids(named.table.resolving)).toEqual(['qt']);
    const pile = ids(named.table.dilemmaPile);
    expect([...pile].sort()).toEqual(['e1', 'r1']);
    const flipped = send(named, { type: 'effectStep' });
    expect(ids(flipped.table.dilemmaPile)).toEqual([...pile].reverse());
    expect(ids(flipped.table.resolving)).toEqual([]);
    expect(ids(flipped.table.discard)).toContain('qt');
  });

  it('skipping Ohhhh! lets the flip run as before', () => {
    const flipped = send(skipOhhhh(used()), { type: 'effectStep' });
    expect(ids(flipped.table.dilemmaPile)).toEqual(['r1', 't1', 'e1']);
    expect(ids(flipped.table.core)).toEqual(['oh']);
  });

  it('offers nothing in a game by hand, where the dilemma pile is the player’s own', () => {
    const game = send(initialGameState(ordersTable([real('qt', 'Quick Trip')], { opponent: undefined })), {
      type: 'useOrder',
      id: 'qt',
      order: 1,
    });
    expectOnePlayed(game, 'qt', true);
    expect(offered(game)).toEqual([]);
  });
});

describe('a non-Temporal interrupt (#2520)', () => {
  it("Fajo's Menagerie, by an order, gives its `played` event and offers neither Ohhhh! nor a personnel's row", () => {
    const vip = card('vip', { type: 'event', name: 'vip welcome', originalName: 'VIP Welcome' });
    const game = send(initialGameState(ordersTable([real('fm', "Fajo's Menagerie")], { core: [OHHHH, vip] })), {
      type: 'useOrder',
      id: 'fm',
      order: 0,
    });
    expect(ids(game.table.resolving)).toEqual(['fm']);
    expectOnePlayed(game, 'fm', false);
    expect(offered(game)).toEqual([]);
  });

  it('a Temporal interrupt does not offer VIP Welcome, whose row hears a personnel', () => {
    const vip = card('vip', { type: 'event', name: 'vip welcome', originalName: 'VIP Welcome' });
    const game = send(initialGameState(ordersTable([real('qt', 'Quick Trip')], { core: [OHHHH, vip] })), {
      type: 'useOrder',
      id: 'qt',
      order: 1,
    });
    expect(offered(game)).toEqual(['Ohhhh! Nothing Happened!']);
  });
});

describe('a Temporal interrupt played as an attempt ability (#2520): Relative Dimensions', () => {
  // `?fixture=bot-drills`: a bot game, Bynars' Password revealed at Bilana System, a space mission; Callaghan in the
  // crew, Relative Dimensions in the hand, Ohhhh! in the core.
  const used = () => {
    const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
      crew: rowsOf('Callaghan'),
      hand: rowsOf('Relative Dimensions'),
    });
    const start = initialGameState({ ...table, core: [...table.core, OHHHH] });
    const ship = start.table.missions[start.table.attempt!.missionIndex].ships.find((s) => s.id === start.table.attempt!.shipId)!;
    const callaghan = ship.crew!.find((c) => c.card?.originalName === 'Callaghan')!.id;
    const relative = start.table.hand.find((c) => c.card?.originalName === 'Relative Dimensions')!.id;
    const other = start.table.hand.find((c) => c.id !== relative)!.id;
    const game = gameReducer(start, { type: 'useAttemptAbility', id: relative, index: 0, targetId: callaghan, ids: [other] });
    return { game, relative };
  };

  it('is in the resolving zone with one `played` event, and Ohhhh! is offered before its change', () => {
    const { game, relative } = used();
    expect(ids(game.table.resolving)).toEqual([relative]);
    expectOnePlayed(game, relative, true);
    expect(offered(game)).toContain('Ohhhh! Nothing Happened!');
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed', awaiting: true });
  });

  it('uses Ohhhh! before the interrupt resolves, which then goes to the discard pile', () => {
    const { game, relative } = used();
    const taken = takeOhhhh(game);
    expect(ids(taken.table.resolving)).toEqual([relative]);
    const named = send(taken, { type: 'effectStep', name: String(game.table.dilemmaPile[0]?.card?.originalName ?? 'Invented Absent') });
    expect(ids(named.table.core)).not.toContain('oh');
    expect(ids(named.table.resolving)).toEqual([]);
    expect(ids(named.table.discard)).toContain(relative);
  });
});

describe('a Temporal interrupt played as a response from the hand (#2520): Temporal Delineation', () => {
  // A solo game: the row listens to the player's own dilemma pile only, so in a bot game it is not offered, and Ohhhh!
  // listens in a bot game only. Its play still gives the `played` event, at step 2.a.
  const team = () =>
    ['p1', 'p2'].map((id) => card(id, { type: 'personnel', name: id, originalName: id, affiliation: 'federation', skills: 'Diplomacy' }));
  const start = () => {
    const table: TableState = {
      ...initialTableState,
      hand: [real('td', 'Temporal Delineation')],
      core: [OHHHH],
      dilemmaPile: PILE(),
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission:
          i === 0
            ? card('m0', {
                type: 'mission',
                name: 'far rock',
                originalName: 'Far Rock',
                missiontype: 'p',
                quadrant: 'a',
                affiliation: '[Fed]',
                skills: 'Diplomacy',
                points: '35',
              })
            : null,
        ships: [],
        awayTeam: i === 0 ? team() : [],
        underMission: [],
      })),
    };
    return send(initialGameState(table), { type: 'startAttempt', missionIndex: 0, personnel: 2, subtract: 0 });
  };

  it('at "about to draw dilemmas", its use plays it into the resolving zone with one `played` event', () => {
    const started = start();
    const offer = pendingTriggersOf(started).find((o) => o.name === 'Temporal Delineation');
    expect(offer).toBeDefined();
    const game = send(started, { type: 'useTrigger', target: offer!.target });
    expect(ids(game.table.resolving)).toEqual(['td']);
    expect(game.table.discard).toEqual([]);
    expectOnePlayed(game, 'td', true);
    // Ohhhh! is not offered in a game by hand, and the attempt stays at step 2.a while the card resolves.
    expect(offered(game)).toEqual([]);
    expect(game.table.attempt).toMatchObject({ draw: 2 });
  });
});

describe('the trigger rows of an interrupt in the hand (#2520)', () => {
  // "Interrupts have no cost." (Types of Cards › Interrupt, p. 5) A discard or destroy of the card itself as a cost
  // would move it before its use plays it, so it would not pass through the resolving zone or give its `played` event.
  it('have no discard or destroy of the card itself in their cost', () => {
    const typeOf = (title: string) =>
      (cardData as { originalName?: string; type?: string }[]).find((c) => c.originalName === title)?.type ?? '';
    const selfCost = TRIGGER_ROWS.filter(
      (r) =>
        r.source === 'hand' &&
        typeOf(r.title) === 'interrupt' &&
        (r.useCost ?? []).some((c) => (c.kind === 'discard' || c.kind === 'destroy') && c.of.kind === 'thisCard'),
    );
    expect(selfCost.map((r) => r.title)).toEqual([]);
    expect(typeOf('Temporal Delineation')).toBe('interrupt');
  });
});
