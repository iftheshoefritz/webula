import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { eventDownloadOf, resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ruleWarningsOf, ruleWarningText } from '../../../app/decks/practice/playRules';
import { resolveModelOf } from '../../../lib/resolveModels';
import { downloadTakes } from '../../../lib/effectSteps';

// Issue #2538: the resolve of two events that place downloaded cards beneath Ferenginar.
// - Quark's Advice: "To play this event, you must command {Ferenginar}. Download a card and place it beneath your
//   Ferenginar. Destroy this event."
// - Call of the Nagus: "Download three [Fer] personnel. Choose an opponent to select two of those personnel to be placed
//   beneath your Ferenginar (discard them if you do not command Ferenginar). Then place the other personnel in your
//   hand. Destroy this event."
// The events are the published cards; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, affiliation = '') =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name });

const QUARK_TEXT =
  'To play this event, you must command {Ferenginar}. Download a card and place it beneath your Ferenginar. Destroy this event.';
const NAGUS_TEXT =
  'Download three [Fer] personnel. Choose an opponent to select two of those personnel to be placed beneath your Ferenginar (discard them if you do not command Ferenginar). Then place the other personnel in your hand. Destroy this event.';
const QUARK = card('ev', { type: 'event', name: "quark's advice", originalName: "Quark's Advice", gametext: QUARK_TEXT });
const NAGUS = card('ev', { type: 'event', name: 'call of the nagus', originalName: 'Call of the Nagus', gametext: NAGUS_TEXT });

const FERENGINAR = card('fer', {
  type: 'mission',
  name: 'ferenginar test hub',
  originalName: 'Ferenginar Test Hub',
  title: 'Ferenginar',
  missiontype: 'p',
});
const MOAB = card('moab', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' });

function table(opts: { ferenginar: boolean; drawDeck: CardInstance[]; hand: CardInstance[] }): TableState {
  return {
    ...initialTableState,
    hand: opts.hand,
    drawDeck: opts.drawDeck,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? MOAB : i === 1 && opts.ferenginar ? FERENGINAR : null,
      ships: [],
      awayTeam: [],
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
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
/** The `downloaded` events of the last entry (`downloadedEventsOf`). */
const downloaded = (game: GameState) =>
  gameEventsOf(game.log[game.log.length - 1], game.table).flatMap(({ step: _, ...e }) => (e.kind === 'downloaded' ? [e] : []));

describe("Quark's Advice (#2538)", () => {
  const deck = [event('anyEvent', 'Some Event'), person('anyone', 'Some Officer')];

  it('warns of a play with no Ferenginar, and of none with it', () => {
    const warn = (t: TableState) => ruleWarningsOf(t, QUARK, 'core', true).map(ruleWarningText);
    expect(warn(table({ ferenginar: false, hand: [QUARK], drawDeck: deck }))).toEqual(["Quark's Advice: you must command {Ferenginar}"]);
    expect(warn(table({ ferenginar: true, hand: [QUARK], drawDeck: deck }))).toEqual([]);
  });

  it('downloads any card beneath Ferenginar', () => {
    expect(resolveModelOf("Quark's Advice")?.steps.map((s) => s.kind)).toEqual(['download', 'shuffle']);
    const start = resolving(table({ ferenginar: true, hand: [QUARK], drawDeck: deck }));
    expect(offered(start)).toEqual(['anyEvent', 'anyone']);
    expect(step(start, { type: 'effectStep', ids: ['anyEvent', 'anyone'] })).toBe(start);
    const done = step(start, { type: 'effectStep', ids: ['anyEvent'] });
    expect(ids(done.table.missions[1].underMission)).toEqual(['anyEvent']);
    expect(ids(done.table.drawDeck)).toEqual(['anyone']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ev']);
    expect(lastText(done)).toContain('placed it beneath Ferenginar Test Hub');
    expect(downloaded(done)).toEqual([{ kind: 'downloaded', cards: [{ id: 'anyEvent', name: 'Some Event' }], to: 'beneathMission' }]);
  });

  it('has no destination without Ferenginar, and the player ends the stage', () => {
    const start = resolving(table({ ferenginar: false, hand: [QUARK], drawDeck: deck }));
    expect(step(start, { type: 'effectStep', ids: ['anyEvent'] })).toBe(start);
    const done = step(start, { type: 'move', id: 'ev', to: 'discard' });
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.drawDeck)).toEqual(['anyEvent', 'anyone']);
  });
});

describe('Call of the Nagus (#2538)', () => {
  const deck = [
    person('quark', 'Deck Quark', 'ferengi'),
    person('rom', 'Deck Rom', 'ferengi'),
    person('nog', 'Deck Nog', 'ferengi'),
    person('odo', 'Deck Odo', 'bajoran'),
  ];

  it('downloads only [Fer] personnel, three at most', () => {
    expect(resolveModelOf('Call of the Nagus')?.steps.map((s) => s.kind)).toEqual(['download', 'shuffle']);
    const start = resolving(table({ ferenginar: true, hand: [NAGUS], drawDeck: [...deck, person('zek', 'Deck Zek', 'ferengi')] }));
    expect(offered(start)).toEqual(['quark', 'rom', 'nog', 'zek']);
    expect(step(start, { type: 'effectStep', ids: ['quark', 'odo'] })).toBe(start);
    expect(step(start, { type: 'effectStep', ids: ['quark', 'rom', 'nog', 'zek'] })).toBe(start);
  });

  it('places the first two picked beneath Ferenginar and the third in the hand, the player selecting for the opponent', () => {
    const start = resolving(table({ ferenginar: true, hand: [NAGUS], drawDeck: deck }));
    const done = step(start, { type: 'effectStep', ids: ['rom', 'nog', 'quark'] });
    expect(ids(done.table.missions[1].underMission)).toEqual(['rom', 'nog']);
    expect(ids(done.table.hand)).toEqual(['quark']);
    expect(ids(done.table.drawDeck)).toEqual(['odo']);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['ev']);
    const text = lastText(done);
    expect(text).toContain('selected for the opponent');
    expect(text).toContain('placed Deck Rom beneath Ferenginar Test Hub');
    expect(text).toContain('placed Deck Nog beneath Ferenginar Test Hub');
    expect(text).toContain('placed Deck Quark into the hand');
    expect(downloaded(done)).toEqual([
      { kind: 'downloaded', cards: [{ id: 'rom', name: 'Deck Rom' }], to: 'beneathMission' },
      { kind: 'downloaded', cards: [{ id: 'nog', name: 'Deck Nog' }], to: 'beneathMission' },
      { kind: 'downloaded', cards: [{ id: 'quark', name: 'Deck Quark' }], to: 'hand' },
    ]);
  });

  it('discards the two without Ferenginar', () => {
    const start = resolving(table({ ferenginar: false, hand: [NAGUS], drawDeck: deck }));
    const done = step(start, { type: 'effectStep', ids: ['rom', 'nog', 'quark'] });
    expect(ids(done.table.discard)).toEqual(['rom', 'nog', 'ev']);
    expect(ids(done.table.hand)).toEqual(['quark']);
    expect(lastText(done)).toContain('placed Deck Rom in the discard pile');
  });
});
