import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { resolveStageOf } from '../../../app/decks/practice/game/pending';
import { handPlaceCandidates } from '../../../app/decks/practice/game/placeTo';
import { destroyEventCandidates } from '../../../app/decks/practice/orders';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ruleWarningsOf, ruleWarningText } from '../../../app/decks/practice/playRules';
import { resolveModelOf } from '../../../lib/resolveModels';

// Issue #2547 (part 1 of #2471): the resolve of two events.
// - Worth the Price: "To play this event, you must command two [Fer] personnel. Destroy an event. The player who
//   commands that event may draw cards equal to its cost. Destroy this event."
// - Common Ground: "To play this event, you must command three [TNG] personnel. Starting with the player to your left,
//   each player may place a personnel from hand on a headquarters mission where that personnel could be played. (Yours
//   must be a [TNG] personnel.) Destroy this event."
// The events and Earth are the published cards; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, affiliation: string, icons = '') =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation,
    icons,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const event = (id: string, name: string, cost = '1') => card(id, { type: 'event', name: name.toLowerCase(), originalName: name, cost });

const WORTH_TEXT =
  'To play this event, you must command two [Fer] personnel. Destroy an event. The player who commands that event may draw cards equal to its cost. Destroy this event.';
const COMMON_TEXT =
  'To play this event, you must command three [TNG] personnel. Starting with the player to your left, each player may place a personnel from hand on a headquarters mission where that personnel could be played. (Yours must be a [TNG] personnel.) Destroy this event.';
const WORTH = card('ev', { type: 'event', name: 'worth the price', originalName: 'Worth the Price', cost: '0', gametext: WORTH_TEXT });
const COMMON = card('ev', { type: 'event', name: 'common ground', originalName: 'Common Ground', gametext: COMMON_TEXT });

// Earth admits [TNG] cards, Romulus [Rom] cards (`printedHeadquartersRule`).
const EARTH = card('earth', {
  type: 'mission',
  name: 'earth cradle of the federation',
  originalName: 'Earth Cradle of the Federation',
  missiontype: 'h',
});
const ROMULUS = card('romulus', {
  type: 'mission',
  name: 'romulus seat of power',
  originalName: 'Romulus Seat of Power',
  missiontype: 'h',
});
const MOAB = card('moab', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' });

function table(opts: {
  hand: CardInstance[];
  core?: CardInstance[];
  drawDeck?: CardInstance[];
  awayTeam?: CardInstance[];
  hq?: CardInstance | null;
}) {
  return {
    ...initialTableState,
    hand: opts.hand,
    core: opts.core ?? [],
    drawDeck: opts.drawDeck ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? (opts.hq === undefined ? EARTH : opts.hq) : i === 1 ? MOAB : null,
      ships: [],
      awayTeam: i === 1 ? (opts.awayTeam ?? []) : [],
      underMission: [],
    })),
  } as TableState;
}

const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const resolving = (t: TableState) => step(initialGameState(t), { type: 'move', id: 'ev', to: 'resolving' });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const lastEvents = (game: GameState) => gameEventsOf(game.log[game.log.length - 1], game.table).map(({ step: _, ...e }) => e);

describe('Worth the Price (#2547)', () => {
  const deck = ['d1', 'd2', 'd3', 'd4'].map((id) => event(id, `Deck ${id}`));
  const ferengi = [person('f1', 'Invented Broker', 'ferengi'), person('f2', 'Invented Lender', 'ferengi')];

  it('warns of a play with fewer than two [Fer] personnel', () => {
    const warn = (t: TableState) => ruleWarningsOf(t, WORTH, 'core', true).map(ruleWarningText);
    expect(warn(table({ hand: [WORTH], awayTeam: ferengi.slice(0, 1) }))).toEqual([
      'Worth the Price: you must command two [Fer] personnel',
    ]);
    expect(warn(table({ hand: [WORTH], awayTeam: ferengi }))).toEqual([]);
  });

  it('destroys an event in play and draws cards equal to its cost', () => {
    expect(resolveModelOf('Worth the Price')?.steps.map((s) => s.kind)).toEqual(['destroy', 'draw']);
    const costly = event('costly', 'Invented Costly Event', '3');
    const start = resolving(table({ hand: [WORTH], core: [costly], drawDeck: deck, awayTeam: ferengi }));
    expect(resolveStageOf(start)?.lead.kind).toBe('destroy');
    // This event is resolving, not in play, so it is no candidate.
    expect(ids(destroyEventCandidates(start.table))).toEqual(['costly']);
    const done = step(start, { type: 'effectStep', ids: ['costly'] });
    expect(ids(done.table.core)).toEqual([]);
    expect(ids(done.table.hand)).toEqual(['d1', 'd2', 'd3']);
    expect(ids(done.table.drawDeck)).toEqual(['d4']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard).sort()).toEqual(['costly', 'ev']);
    const text = lastText(done);
    expect(text).toMatch(/destroyed Invented Costly Event/i);
    expect(text).toContain('drew 3');
  });

  it('draws none for an event of cost 0, and draws what a short deck holds', () => {
    const free = event('free', 'Invented Free Event', '0');
    const none = step(resolving(table({ hand: [WORTH], core: [free], drawDeck: deck })), { type: 'effectStep', ids: ['free'] });
    expect(ids(none.table.hand)).toEqual([]);
    expect(ids(none.table.drawDeck)).toEqual(ids(deck));
    const costly = event('costly', 'Invented Costly Event', '5');
    const short = step(resolving(table({ hand: [WORTH], core: [costly], drawDeck: deck.slice(0, 2) })), {
      type: 'effectStep',
      ids: ['costly'],
    });
    expect(ids(short.table.hand)).toEqual(['d1', 'd2']);
  });

  it('has no effect with no event in play', () => {
    const start = resolving(table({ hand: [WORTH], drawDeck: deck }));
    const done = step(start, { type: 'effectStep', ids: [] });
    expect(ids(done.table.hand)).toEqual([]);
    expect(ids(done.table.drawDeck)).toEqual(ids(deck));
    expect(done.table.resolving).toEqual([]);
    expect(lastText(done)).toMatch(/destroyed no event/i);
  });
});

describe('Common Ground (#2547)', () => {
  const tngFed = person('tng', 'Invented Ensign', 'federation', '[tng]');
  const plainFed = person('plain', 'Invented Crewman', 'federation');
  const tngRom = person('rom', 'Invented Centurion', 'romulan', '[tng]');
  const plainRom = person('plainRom', 'Invented Sublieutenant', 'romulan');
  const offered = (game: GameState) => {
    const lead = resolveStageOf(game)?.lead;
    if (lead?.kind !== 'place') throw new Error(`not a place: ${lead?.kind}`);
    return ids(handPlaceCandidates(game.table, lead));
  };

  it('offers only a [TNG] personnel of the hand that a headquarters admits', () => {
    expect(resolveModelOf('Common Ground')?.steps.map((s) => s.kind)).toEqual(['place']);
    expect(offered(resolving(table({ hand: [COMMON, tngFed, plainFed] })))).toEqual(['tng']);
    // Romulus admits the [Rom] personnel, and of them only the [TNG] one is offered.
    expect(offered(resolving(table({ hq: ROMULUS, hand: [COMMON, tngFed, plainRom, tngRom] })))).toEqual(['rom']);
    // With no headquarters mission, none.
    expect(offered(resolving(table({ hq: null, hand: [COMMON, tngFed] })))).toEqual([]);
  });

  it('places the picked personnel at the headquarters mission, with no play', () => {
    const start = resolving(table({ hand: [COMMON, tngFed, plainFed] }));
    expect(step(start, { type: 'effectStep', ids: ['plain'] })).toBe(start);
    expect(step(start, { type: 'effectStep', ids: ['tng', 'plain'] })).toBe(start);
    const done = step(start, { type: 'effectStep', ids: ['tng'] });
    expect(ids(done.table.missions[0].awayTeam)).toEqual(['tng']);
    expect(ids(done.table.hand)).toEqual(['plain']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ev']);
    expect(lastText(done)).toMatch(/placed Invented Ensign from hand at Earth Cradle of the Federation/i);
    const events = lastEvents(done);
    expect(events).toContainEqual({
      kind: 'placed',
      cards: [{ id: 'tng', name: 'Invented Ensign' }],
      to: 'headquarters',
      missionIndex: 0,
    });
    expect(events.some((e) => e.kind === 'played' && JSON.stringify(e).includes('Invented Ensign'))).toBe(false);
  });

  it('may place none', () => {
    const start = resolving(table({ hand: [COMMON, tngFed] }));
    const done = step(start, { type: 'effectStep', ids: [] });
    expect(ids(done.table.hand)).toEqual(['tng']);
    expect(ids(done.table.missions[0].awayTeam)).toEqual([]);
    expect(done.table.resolving).toEqual([]);
    expect(lastText(done)).toMatch(/placed no card from hand/i);
  });
});
