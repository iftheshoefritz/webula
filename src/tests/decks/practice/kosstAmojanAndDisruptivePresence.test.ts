import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { resolveModelOf } from '../../../lib/resolveModels';

// Issue #2531: the resolve of two events that discard a personnel from hand as their cost.
// - Invocation of Kosst Amojan: "Discard a unique [Baj] personnel from hand to choose one: take two personnel from
//   your discard pile into hand; or download a personnel. Destroy this event."
// - Disruptive Presence: "Discard a personnel from hand to download a personnel with the same affiliation as that
//   discarded personnel, then discard a random card from hand. Destroy this event."
// The events are the published cards; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const ofType = (id: string, type: string, name: string) => card(id, { type, name: name.toLowerCase(), originalName: name });
const person = (id: string, name: string, affiliation: string, unique = 'n') =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation,
    unique,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });

const KOSST_TEXT =
  'Discard a unique [Baj] personnel from hand to choose one: take two personnel from your discard pile into hand; or download a personnel. Destroy this event.';
const DISRUPTIVE_TEXT =
  'Discard a personnel from hand to download a personnel with the same affiliation as that discarded personnel, then discard a random card from hand. Destroy this event.';
const KOSST = card('ev', {
  type: 'event',
  name: 'invocation of kosst amojan',
  originalName: 'Invocation of Kosst Amojan',
  cost: '2',
  gametext: KOSST_TEXT,
});
const DISRUPTIVE = card('ev', {
  type: 'event',
  name: 'disruptive presence',
  originalName: 'Disruptive Presence',
  cost: '0',
  gametext: DISRUPTIVE_TEXT,
});

function table(hand: CardInstance[], drawDeck: CardInstance[], discard: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck,
    discard,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' }) : null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const step = (game: GameState, action: GameAction) => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const resolving = (t: TableState) => step(initialGameState(t), { type: 'move', id: 'ev', to: 'resolving' });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastLog = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('Invocation of Kosst Amojan (#2531)', () => {
  const hand = [
    person('baj', 'Unique Vedek', 'bajoran', 'y'),
    person('bajCommon', 'Common Monk', 'bajoran'),
    person('fed', 'Unique Ensign', 'federation', 'y'),
    KOSST,
  ];
  const deck = [ofType('d1', 'event', 'Deck Event'), person('d2', 'Deck Person', 'klingon'), ofType('d3', 'ship', 'Deck Ship')];
  const discard = [person('p1', 'Gone One', 'romulan'), ofType('e1', 'equipment', 'Gone Tool'), person('p2', 'Gone Two', 'ferengi')];

  it('discards a unique [Baj] personnel only, then offers the two options', () => {
    expect(resolveModelOf('Invocation of Kosst Amojan')?.steps.map((s) => s.kind)).toEqual(['discard', 'chooseOne']);
    const game = resolving(table(hand, deck, discard));
    expect(resolveStageOf(game)?.lead.kind).toBe('discard');
    expect(step(game, { type: 'effectStep', ids: ['bajCommon'] })).toBe(game);
    expect(step(game, { type: 'effectStep', ids: ['fed'] })).toBe(game);
    const paid = step(game, { type: 'effectStep', ids: ['baj'] });
    expect(ids(paid.table.discard)).toContain('baj');
    const lead = resolveStageOf(paid)?.lead;
    expect(lead?.kind === 'chooseOne' && lead.options.map((o) => o.text)).toEqual([
      'take two personnel from your discard pile into hand',
      'download a personnel',
    ]);
  });

  it('refuses the discard with no unique [Baj] personnel in hand', () => {
    const game = resolving(table([person('bajCommon', 'Common Monk', 'bajoran'), KOSST], deck, discard));
    expect(step(game, { type: 'effectStep', ids: [] })).toBe(game);
    expect(step(game, { type: 'effectStep', ids: ['bajCommon'] })).toBe(game);
  });

  it('takes exactly two personnel of the discard pile into hand', () => {
    const paid = step(resolving(table(hand, deck, discard)), { type: 'effectStep', ids: ['baj'] });
    const chosen = step(paid, { type: 'effectStep', option: 0 });
    expect(resolveStageOf(chosen)?.lead.kind).toBe('take');
    // The Vedek just discarded is a personnel of the discard pile too, so three are there: one is not enough.
    expect(step(chosen, { type: 'effectStep', ids: ['p1'] })).toBe(chosen);
    expect(step(chosen, { type: 'effectStep', ids: ['p1', 'e1'] })).toBe(chosen);
    expect(step(chosen, { type: 'effectStep', ids: ['p1', 'p2', 'baj'] })).toBe(chosen);
    const done = step(chosen, { type: 'effectStep', ids: ['p1', 'p2'] });
    expect(ids(done.table.hand)).toEqual(['bajCommon', 'fed', 'p1', 'p2']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard).sort()).toEqual(['baj', 'e1', 'ev']);
  });

  it('takes the one personnel there when fewer than two are', () => {
    const paid = step(resolving(table(hand, deck, [ofType('e1', 'equipment', 'Gone Tool')])), { type: 'effectStep', ids: ['baj'] });
    const chosen = step(paid, { type: 'effectStep', option: 0 });
    expect(step(chosen, { type: 'effectStep', ids: [] })).toBe(chosen);
    const done = step(chosen, { type: 'effectStep', ids: ['baj'] });
    expect(ids(done.table.hand)).toEqual(['bajCommon', 'fed', 'baj']);
  });

  it('downloads a personnel only', () => {
    const paid = step(resolving(table(hand, deck, discard)), { type: 'effectStep', ids: ['baj'] });
    const chosen = step(paid, { type: 'effectStep', option: 1 });
    expect(resolveStageOf(chosen)?.lead.kind).toBe('download');
    expect(step(chosen, { type: 'effectStep', ids: ['d3'] })).toBe(chosen);
    const done = step(chosen, { type: 'effectStep', ids: ['d2'] });
    expect(ids(done.table.hand)).toEqual(['bajCommon', 'fed', 'd2']);
    expect(ids(done.table.drawDeck).sort()).toEqual(['d1', 'd3']);
    expect(done.table.resolving).toEqual([]);
  });
});

describe('Disruptive Presence (#2531)', () => {
  const hand = [person('kli', 'Hand Warrior', 'klingon'), ofType('h2', 'equipment', 'Hand Tool'), DISRUPTIVE];
  const deck = [
    person('dRom', 'Deck Romulan', 'romulan'),
    person('dKli', 'Deck Klingon', 'klingon'),
    ofType('dShip', 'ship', 'Deck Ship'),
    person('dDual', 'Deck Envoy', 'Federation/Klingon'),
  ];

  it('downloads only a personnel of the discarded personnel affiliation, then discards a card of the hand at random', () => {
    expect(resolveModelOf('Disruptive Presence')?.steps.map((s) => s.kind)).toEqual(['discard', 'download', 'shuffle', 'discard']);
    const game = resolving(table(hand, deck));
    expect(step(game, { type: 'effectStep', ids: ['h2'] })).toBe(game);
    const paid = step(game, { type: 'effectStep', ids: ['kli'] });
    expect(resolveStageOf(paid)?.lead.kind).toBe('download');
    expect(step(paid, { type: 'effectStep', ids: ['dRom'] })).toBe(paid);
    expect(step(paid, { type: 'effectStep', ids: ['dShip'] })).toBe(paid);
    // A roll of 0.9 takes the last card of the hand, the Klingon just downloaded.
    const done = gameReducer(paid, withShuffleOrders(paid.table, { type: 'effectStep', ids: ['dKli'], roll: 0.9 }, paid.log));
    expect(ids(done.table.hand)).toEqual(['h2']);
    expect(ids(done.table.discard)).toEqual(['kli', 'dKli', 'ev']);
    expect(done.table.resolving).toEqual([]);
    expect(lastLog(done)).toContain('discarded Deck Klingon at random from hand');
    const entry = [...done.log].reverse().find((e) => e.kind === 'effectStep')!;
    expect(gameEventsOf(entry, done.table)).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'discarded', from: 'hand', count: 1 })]),
    );
  });

  it('downloads a personnel of either affiliation of a dual-affiliation discard', () => {
    const dual = [person('envoy', 'Hand Envoy', 'Federation/Klingon'), DISRUPTIVE];
    const fed = person('dFed', 'Deck Officer', 'federation');
    const paid = step(resolving(table(dual, [...deck, fed])), { type: 'effectStep', ids: ['envoy'] });
    expect(step(paid, { type: 'effectStep', ids: ['dRom'] })).toBe(paid);
    expect(step(paid, { type: 'effectStep', ids: ['dKli'] }).table.resolving).toEqual([]);
    expect(step(paid, { type: 'effectStep', ids: ['dFed'] }).table.resolving).toEqual([]);
  });

  it('replays the same random card on undo and redo', () => {
    const paid = step(resolving(table(hand, deck)), { type: 'effectStep', ids: ['kli'] });
    const done = step(paid, { type: 'effectStep', ids: ['dKli'] });
    const discarded = done.table.discard.find((c) => c.id === 'h2' || c.id === 'dKli')!.id;
    const undone = gameReducer(done, { type: 'undo' });
    expect(undone.table).toBe(paid.table);
    const redone = gameReducer(undone, { type: 'redo' });
    expect(redone.table.discard.find((c) => c.id === 'h2' || c.id === 'dKli')!.id).toBe(discarded);
  });

  // The stage downloads, shuffles and discards at random (#3222): its action carries both the shuffle's order and the
  // discard's roll, and an action that has both keeps both.
  it('rolls both the order of the shuffle and the random discard of one stage', () => {
    const paid = step(resolving(table(hand, deck)), { type: 'effectStep', ids: ['kli'] });
    const rolled = withShuffleOrders(paid.table, { type: 'effectStep', ids: ['dKli'] }, paid.log);
    expect(rolled).toEqual(expect.objectContaining({ order: expect.any(Array), roll: expect.any(Number) }));
    const kept = { type: 'effectStep' as const, ids: ['dKli'], order: ['dRom', 'dShip', 'dDual'], roll: 0.5 };
    expect(withShuffleOrders(paid.table, kept, paid.log)).toEqual(expect.objectContaining({ order: kept.order, roll: 0.5 }));
  });

  it('refuses a download stage that carries no roll while the hand holds a card', () => {
    const paid = step(resolving(table(hand, deck)), { type: 'effectStep', ids: ['kli'] });
    expect(gameReducer(paid, { type: 'effectStep', ids: ['dKli'], order: ['dRom', 'dShip', 'dDual'] })).toBe(paid);
  });
});
