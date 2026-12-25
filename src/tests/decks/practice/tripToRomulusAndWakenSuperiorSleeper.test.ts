import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { eventDownloadOf, resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { chooseOnePayable } from '../../../app/decks/practice/orders';
import { resolveModelOf } from '../../../lib/resolveModels';
import { downloadTakes } from '../../../lib/effectSteps';

// Issue #2537: the resolve of two events that choose one of two downloads or takes.
// - How Would You Like a Trip to Romulus?: "Choose one: download a Commander that corresponds with your ship; or
//   download a ship that corresponds with your Commander. Destroy this event."
// - Waken Superior Sleeper: "Choose one: download a [Pa] Genetically Enhanced personnel, or take a [Pa] Genetically
//   Enhanced personnel from your discard pile and place him or her on the bottom of his or her owner's deck. Then, if you
//   command {Khan Noonien Singh}, you may shuffle this event into your deck. Otherwise, destroy this event."
// The events are the published cards; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, keywords = '', icons = '') =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    keywords,
    icons,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const ship = (id: string, name: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'ship', name: name.toLowerCase(), originalName: name }, extra);

const TRIP_TEXT =
  'Choose one: download a Commander that corresponds with your ship; or download a ship that corresponds with your Commander. Destroy this event.';
const WAKEN_TEXT =
  "Choose one: download a [Pa] Genetically Enhanced personnel, or take a [Pa] Genetically Enhanced personnel from your discard pile and place him or her on the bottom of his or her owner's deck. Then, if you command {Khan Noonien Singh}, you may shuffle this event into your deck. Otherwise, destroy this event.";
const TRIP = card('ev', {
  type: 'event',
  name: 'how would you like a trip to romulus?',
  originalName: 'How Would You Like a Trip to Romulus?',
  gametext: TRIP_TEXT,
});
const WAKEN = card('ev', { type: 'event', name: 'waken superior sleeper', originalName: 'Waken Superior Sleeper', gametext: WAKEN_TEXT });

function table(opts: {
  ships?: CardInstance[];
  awayTeam?: CardInstance[];
  drawDeck: CardInstance[];
  discard?: CardInstance[];
  hand: CardInstance[];
}) {
  return {
    ...initialTableState,
    hand: opts.hand,
    drawDeck: opts.drawDeck,
    discard: opts.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' }) : null,
      ships: i === 0 ? (opts.ships ?? []) : [],
      awayTeam: i === 0 ? (opts.awayTeam ?? []) : [],
      underMission: [],
    })),
  } as TableState;
}

const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const resolving = (t: TableState) => step(initialGameState(t), { type: 'move', id: 'ev', to: 'resolving' });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
/** The cards of the draw deck the download of the stage in progress offers, as the panel builds them. */
const offered = (game: GameState) => {
  const lead = resolveStageOf(game)?.lead;
  if (lead?.kind !== 'download' || lead.of.kind !== 'test') throw new Error(`not a download: ${lead?.kind}`);
  const of = eventDownloadOf(game, null, lead.of);
  return ids(game.table.drawDeck.filter((c) => downloadTakes(of, c.card)));
};

describe('How Would You Like a Trip to Romulus? (#2537)', () => {
  const deck = [
    person('cmdReliant', 'Deck Captain', 'Commander: U.S.S. Reliant.'),
    person('cmdOther', 'Other Captain', 'Commander: Other Ship.'),
    person('plain', 'Deck Ensign'),
    ship('reliant', 'U.S.S. Reliant'),
    ship('stranger', 'Stranger Ship'),
  ];

  it('offers the two options', () => {
    expect(resolveModelOf('How Would You Like a Trip to Romulus?')?.steps.map((s) => s.kind)).toEqual(['chooseOne']);
    const lead = resolveStageOf(resolving(table({ hand: [TRIP], drawDeck: deck })))?.lead;
    expect(lead?.kind === 'chooseOne' && lead.options.map((o) => o.text)).toEqual([
      'download a Commander that corresponds with your ship',
      'download a ship that corresponds with your Commander',
    ]);
  });

  it('downloads only the Commander of a ship the player commands, stopped or not', () => {
    const t = table({ hand: [TRIP], drawDeck: deck, ships: [ship('myReliant', 'U.S.S. Reliant', { stopped: true })] });
    const chosen = step(resolving(t), { type: 'effectStep', option: 0 });
    expect(offered(chosen)).toEqual(['cmdReliant']);
    expect(step(chosen, { type: 'effectStep', ids: ['cmdOther'] })).toBe(chosen);
    expect(step(chosen, { type: 'effectStep', ids: ['plain'] })).toBe(chosen);
    const done = step(chosen, { type: 'effectStep', ids: ['cmdReliant'] });
    expect(ids(done.table.hand)).toEqual(['cmdReliant']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ev']);
  });

  it('downloads only the ship of a Commander the player commands', () => {
    const t = table({
      hand: [TRIP],
      drawDeck: deck,
      awayTeam: [person('khan', 'Table Captain', 'Commander: U.S.S. Reliant. Genetically Enhanced.')],
    });
    const chosen = step(resolving(t), { type: 'effectStep', option: 1 });
    expect(offered(chosen)).toEqual(['reliant']);
    expect(step(chosen, { type: 'effectStep', ids: ['stranger'] })).toBe(chosen);
    const done = step(chosen, { type: 'effectStep', ids: ['reliant'] });
    expect(ids(done.table.hand)).toEqual(['reliant']);
  });

  it('offers nothing when nothing corresponds, and the event is discarded with no card', () => {
    const t = table({ hand: [TRIP], drawDeck: deck, ships: [ship('mine', 'Stranger Ship')], awayTeam: [person('p', 'Plain Officer')] });
    const first = step(resolving(t), { type: 'effectStep', option: 0 });
    expect(offered(first)).toEqual([]);
    const second = step(resolving(t), { type: 'effectStep', option: 1 });
    expect(offered(second)).toEqual([]);
    expect(step(second, { type: 'effectStep', ids: ['reliant'] })).toBe(second);
    // The panel's Discard ends the resolve, the event destroyed with no card downloaded.
    const done = step(second, { type: 'move', id: 'ev', to: 'discard' });
    expect(done.table.resolving).toEqual([]);
    expect(done.table.hand).toEqual([]);
  });
});

describe('Waken Superior Sleeper (#2537)', () => {
  const deck = [
    person('dGe', 'Deck Sleeper', 'Genetically Enhanced.', '[Cmd][Pa]'),
    person('dPa', 'Deck Pa', '', '[Pa]'),
    person('dGeOnly', 'Deck Augment', 'Genetically Enhanced.'),
  ];
  const discard = [person('gGe', 'Gone Sleeper', 'Genetically Enhanced.', '[Pa]'), person('gPa', 'Gone Pa', '', '[Pa]')];

  const khan = person('khan', 'Khan Noonien Singh', 'Genetically Enhanced.', '[Pa]');
  /** The options of the choice in progress the player may take. */
  const choices = (game: GameState) => {
    const lead = resolveStageOf(game)?.lead;
    if (lead?.kind !== 'chooseOne') throw new Error(`not a choice: ${lead?.kind}`);
    return lead.options.filter((o) => chooseOnePayable(game.table, o, 'ev')).map((o) => o.text);
  };
  const DESTROY = 'destroy this event';
  const SHUFFLE = 'shuffle this event into your deck';

  it('downloads only a [Pa] Genetically Enhanced personnel, and with no Khan is destroyed', () => {
    expect(resolveModelOf('Waken Superior Sleeper')?.steps.map((s) => s.kind)).toEqual(['chooseOne', 'chooseOne']);
    const chosen = step(resolving(table({ hand: [WAKEN], drawDeck: deck, discard })), { type: 'effectStep', option: 0 });
    expect(offered(chosen)).toEqual(['dGe']);
    expect(step(chosen, { type: 'effectStep', ids: ['dPa'] })).toBe(chosen);
    const taken = step(chosen, { type: 'effectStep', ids: ['dGe'] });
    expect(ids(taken.table.hand)).toEqual(['dGe']);
    expect(choices(taken)).toEqual([DESTROY]);
    // The shuffle is refused without Khan.
    expect(step(taken, { type: 'effectStep', option: 0 })).toBe(taken);
    const done = step(taken, { type: 'effectStep', option: 1 });
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['gGe', 'gPa', 'ev']);
  });

  it('places a [Pa] Genetically Enhanced personnel of the discard pile on the bottom of the deck', () => {
    const chosen = step(resolving(table({ hand: [WAKEN], drawDeck: deck, discard })), { type: 'effectStep', option: 1 });
    expect(resolveStageOf(chosen)?.lead.kind).toBe('place');
    expect(step(chosen, { type: 'effectStep', ids: ['gPa'] })).toBe(chosen);
    const placed = step(chosen, { type: 'effectStep', ids: ['gGe'] });
    expect(ids(placed.table.drawDeck)).toEqual(['dGe', 'dPa', 'dGeOnly', 'gGe']);
    expect(choices(placed)).toEqual([DESTROY]);
  });

  it('may be shuffled into the deck while the player commands Khan (#3072)', () => {
    const start = resolving(table({ hand: [WAKEN], drawDeck: deck, discard, awayTeam: [khan] }));
    const taken = step(step(start, { type: 'effectStep', option: 0 }), { type: 'effectStep', ids: ['dGe'] });
    expect(choices(taken)).toEqual([SHUFFLE, DESTROY]);
    const picked = step(taken, { type: 'effectStep', option: 0 });
    const done = step(picked, { type: 'effectStep' });
    expect(done.table.resolving).toEqual([]);
    expect(done.table.effect?.resolving ?? []).toEqual([]);
    expect(ids(done.table.drawDeck).sort()).toEqual(['dGeOnly', 'dPa', 'ev']);
    expect(ids(done.table.discard)).toEqual(['gGe', 'gPa']);
    expect(done.log[done.log.length - 1]).toMatchObject({ kind: 'effectStep', ended: true });
    // "you may": the player may destroy it instead.
    const destroyed = step(taken, { type: 'effectStep', option: 1 });
    expect(ids(destroyed.table.discard)).toEqual(['gGe', 'gPa', 'ev']);
  });

  it('goes on to the choice when the download or the take has no card (#3072)', () => {
    const start = resolving(table({ hand: [WAKEN], drawDeck: [deck[1]], awayTeam: [khan] }));
    for (const option of [0, 1]) {
      const none = step(step(start, { type: 'effectStep', option }), { type: 'effectStep', ids: [] });
      expect(choices(none)).toEqual([SHUFFLE, DESTROY]);
    }
  });
});
