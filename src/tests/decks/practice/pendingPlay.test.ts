// The play of a card that enters play waits for the prevents of its play (#2057): Rulebook v4, Glossary › playing a
// card, steps 3–9, p. 18, and Glossary › actions › Response actions, p. 15. The play is pending (`TableState.heldPlay`)
// while an `aboutToPlay` offer stands; Skip or Pass lands it, and a prevent sends its card elsewhere with its cost paid.
// Invented cards and rows only.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText, segmentCounters } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import type { GameEvent, RowResponse, TriggerRow } from '../../../lib/triggers';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';
import type { DeckList } from '../../../types';

type AboutToPlay = Extract<GameEvent, { kind: 'aboutToPlay' }>;
type Played = Extract<GameEvent, { kind: 'played' }>;
const rowOf = <E>(title: string, kind: GameEvent['kind'], where: (e: E) => boolean, extra: Partial<TriggerRow> = {}): TriggerRow =>
  ({
    title,
    text: `${title}: when a card is about to be played, prevent that.`,
    source: 'core',
    event: { kind, where },
    may: true,
    steps: [],
    ...extra,
  }) as unknown as TriggerRow;

// A mandatory prevent of the play of the Invented Rogue.
const WARD_ROW = rowOf<AboutToPlay>('Invented Ward', 'aboutToPlay', (e) => e.card.name === 'Invented Rogue');
// An optional prevent of the play of any personnel.
const GATE_ROW = rowOf<AboutToPlay>('Invented Gate', 'aboutToPlay', (e) => e.type === 'personnel');
// An optional prevent of the play of an equipment, which places it on top of the deck.
const RUMOR_ROW = rowOf<AboutToPlay>('Invented Rumor', 'aboutToPlay', (e) => e.type === 'equipment', { preventedPlayTo: 'topOfDeck' });
// A "When … played" response to a personnel that entered play in an away team: steps 8–9.
const HERALD_ROW = rowOf<Played>('Invented Herald', 'played', (e) => e.type === 'personnel' && e.place === 'awayTeam');
const ABOUT_ROWS = [WARD_ROW, GATE_ROW, RUMOR_ROW];
const ROWS = [...ABOUT_ROWS, HERALD_ROW];

jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return {
    ...actual,
    triggerRowsAt: (event: GameEvent) =>
      event.kind === 'aboutToPlay'
        ? [...actual.triggerRowsAt(event), ...ABOUT_ROWS]
        : event.kind === 'played'
          ? [...actual.triggerRowsAt(event), HERALD_ROW]
          : actual.triggerRowsAt(event),
    triggerRowsAtStep: (step: string, kind: string) =>
      step === 'play.prevent' && kind === 'aboutToPlay' ? ABOUT_ROWS : actual.triggerRowsAtStep(step, kind),
    triggerRowsOf: (name: string) => {
      const own = ROWS.filter((r) => r.title.toLowerCase() === name.toLowerCase());
      return own.length ? own : actual.triggerRowsOf(name);
    },
    responseOfRow: (row: TriggerRow): RowResponse =>
      row === WARD_ROW
        ? { kind: 'prevent', mandatory: true }
        : row === GATE_ROW || row === RUMOR_ROW
          ? { kind: 'prevent', mandatory: false }
          : actual.responseOfRow(row),
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const row = (id: string, fields: Record<string, unknown>) =>
  ({ collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', ...fields }) as unknown as CardInstance['card'];
const card = (id: string, r: CardInstance['card'], extra: Partial<CardInstance> = {}): CardInstance => ({ id, card: r, face: 'up', ...extra });
const named = (id: string, type: string, name: string, cost: string, fields: Record<string, unknown> = {}) =>
  row(id, { type, name: name.toLowerCase(), originalName: name, cost, ...fields });
const personnel = (id: string, name: string, cost: string) =>
  named(id, 'personnel', name, cost, { affiliation: 'federation', skills: 'Leadership', integrity: '5', cunning: '5', strength: '5' });

const ROGUE = personnel('9P1', 'Invented Rogue', '2');
const SCOUT = personnel('9P2', 'Invented Scout', '1');
const KIT = named('9E1', 'equipment', 'Invented Kit', '1');
const PLAIN = named('9V9', 'event', 'Invented Plain', '1');
const PLANET = named('9M1', 'mission', 'Invented Planet', '', { missiontype: 'P', quadrant: 'A' });
const CORE_TITLES = ['Invented Ward', 'Invented Gate', 'Invented Rumor', 'Invented Herald'];
const CORE_ROWS = CORE_TITLES.map((title, i) => named(`9V${i + 1}`, 'event', title, '1'));
const core = (title: string) => card(title.toLowerCase().replace(/ /g, '-'), CORE_ROWS[CORE_TITLES.indexOf(title)]);
const deck = Object.fromEntries(
  [ROGUE, SCOUT, KIT, PLAIN, PLANET, ...CORE_ROWS].map((r) => [String(r.originalName), { count: 1, row: r }]),
) as unknown as DeckList;

const start = (coreCards: CardInstance[] = CORE_TITLES.map(core)): GameState =>
  initialGameState({
    ...initialTableState,
    segment: 'playAndDraw',
    hand: [card('rogue', ROGUE), card('scout', SCOUT), card('kit', KIT)],
    core: coreCards,
    drawDeck: Array.from({ length: 5 }, (_, i) => card(`d${i + 1}`, PLAIN, { face: 'down' })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', PLANET) : null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  } as TableState);

const run = (state: GameState, ...actions: GameAction[]): GameState =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
const toAwayTeam = (id: string): GameAction => ({ type: 'move', id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const offered = (game: GameState) => (triggerWindowOf(game)?.offers ?? []).map((o) => o.name).sort();
const offerOf = (game: GameState, name: string) => triggerWindowOf(game)!.offers.find((o) => o.name === name)!.target;
const use = (game: GameState, name: string) => run(game, { type: 'useTrigger', target: offerOf(game, name) });
const skip = (game: GameState, name: string) => run(game, { type: 'skipTrigger', target: offerOf(game, name) });
const counters = (game: GameState) => segmentCounters(game.log)?.cards ?? 0;
const last = (game: GameState) => game.log[game.log.length - 1];

describe('the pending play of a card that enters play (#2057)', () => {
  it('is its own step, play.prevent, before the play', () => {
    expect(STEP_OF_EVENT.aboutToPlay).toBe('play.prevent');
    expect(STEP_OF_EVENT.played).toBe('play.played');
  });

  it('"4. Active Player pays all costs of playing the card." before "5. Mandatory "prevent" response actions": the charge is spent and the card is still in the hand', () => {
    const held = run(start(), toAwayTeam('scout'));
    expect(held.table.heldPlay?.moves.map((m) => m.id)).toEqual(['scout']);
    expect(ids(held.table.hand)).toContain('scout');
    expect(held.table.missions[0].awayTeam).toEqual([]);
    expect(counters(held)).toBe(1);
    const entry = last(held);
    expect(entry).toMatchObject({ kind: 'move', held: true });
    // No `played` yet, and no "when you play" effect has started.
    const events = gameEventsOf(entry, held.table);
    expect(events.map((e) => e.kind)).toEqual(['aboutToPlay']);
    expect(events[0]).toMatchObject({ card: { id: 'scout', name: 'Invented Scout' }, type: 'personnel', place: 'awayTeam', missionIndex: 0 });
    expect(held.table.effect?.plays ?? []).toEqual([]);
    expect(logEntryText(entry)).toBe('Playing Invented Scout at Invented Planet (cost 1)');
    expect(offered(held)).toEqual(['Invented Gate']);
  });

  it('"5. Mandatory "prevent" response actions process" before "6. Optional": a mandatory prevent stands first, and Pass skips only optional offers', () => {
    const held = run(start(), toAwayTeam('rogue'));
    expect(offered(held)).toEqual(['Invented Ward']);
    expect(triggerWindowOf(held)?.pass).toEqual([]);
    const afterWard = skip(held, 'Invented Ward');
    expect(offered(afterWard)).toEqual(['Invented Gate']);
    expect(afterWard.table.heldPlay).toBeDefined();
  });

  it('"7. If the playing of the card has not been prevented, that card enters play at the location specified by the Active Player": Pass lands it, its charge counted once', () => {
    const held = run(start(), toAwayTeam('scout'));
    const landed = run(held, { type: 'passTriggers' });
    expect(landed.table.heldPlay).toBeUndefined();
    expect(ids(landed.table.missions[0].awayTeam)).toEqual(['scout']);
    expect(ids(landed.table.hand)).not.toContain('scout');
    expect(counters(landed)).toBe(1);
    expect(logEntryText(last(landed))).toBe('Played Invented Scout at Invented Planet (cost paid)');
  });

  it('"8. Mandatory "When . . . (play/plays/played)" response actions process": the played offers stand once it lands', () => {
    const landed = run(run(start(), toAwayTeam('scout')), { type: 'passTriggers' });
    expect(gameEventsOf(last(landed), landed.table).map((e) => e.kind)).toEqual(['played']);
    expect(offered(landed)).toEqual(['Invented Herald']);
  });

  it('"any costs of the prevented action remain paid": a prevent sends the card to the discard pile, and no other offer or `played` follows', () => {
    const held = run(start(), toAwayTeam('scout'));
    const prevented = use(held, 'Invented Gate');
    expect(prevented.table.heldPlay).toBeUndefined();
    expect(ids(prevented.table.discard)).toEqual(['scout']);
    expect(prevented.table.missions[0].awayTeam).toEqual([]);
    expect(counters(prevented)).toBe(1);
    expect(prevented.log.some((e) => gameEventsOf(e, prevented.table).some((ev) => ev.kind === 'played'))).toBe(false);
    expect(offered(prevented)).toEqual([]);
    expect(logEntryText(last(prevented))).toBe('Invented Gate: prevented the play of Invented Scout, and it went to the discard pile');
  });

  it("a prevent's row says where the card goes: the top of the draw deck", () => {
    const held = run(start(), toAwayTeam('kit'));
    expect(offered(held)).toEqual(['Invented Rumor']);
    const prevented = use(held, 'Invented Rumor');
    expect(prevented.table.drawDeck[0].id).toBe('kit');
    expect(counters(prevented)).toBe(1);
  });

  it('applies a play no row answers at once, in one entry, as before', () => {
    const plain = run(start([]), toAwayTeam('scout'));
    expect(plain.table.heldPlay).toBeUndefined();
    expect(ids(plain.table.missions[0].awayTeam)).toEqual(['scout']);
    expect(plain.log).toHaveLength(1);
    expect(last(plain)).not.toHaveProperty('held');
    expect(logEntryText(last(plain))).toBe('Played Invented Scout at Invented Planet (cost 1)');
  });

  it('undo: the undo of a prevent brings the pending play back with its offers, and one more takes back the play and its charge', () => {
    const held = run(start(), toAwayTeam('scout'));
    const prevented = use(held, 'Invented Gate');
    const back = run(prevented, { type: 'undo' });
    expect(back.table.heldPlay?.moves.map((m) => m.id)).toEqual(['scout']);
    expect(offered(back)).toEqual(['Invented Gate']);
    const before = run(back, { type: 'undo' });
    expect(before.table.heldPlay).toBeUndefined();
    expect(ids(before.table.hand)).toContain('scout');
    expect(before.log).toEqual([]);
    expect(counters(before)).toBe(0);
    // Redo and a save keep the pending play.
    const redone = run(before, { type: 'redo' });
    expect(redone.table.heldPlay?.moves.map((m) => m.id)).toEqual(['scout']);
    const json = JSON.stringify(toSavedGame(redone.table, deck, 'builder', undefined, undefined, redone.log));
    const restored = fromSavedGame(json, deck)!;
    expect(restored.table.heldPlay?.moves.map((m) => m.id)).toEqual(['scout']);
    expect(offered({ ...redone, table: restored.table, log: restored.log ?? [] })).toEqual(['Invented Gate']);
  });

  it('the turn waits and a second play is refused while an offer of the pending play stands; any other action lands it first', () => {
    const held = run(start(), toAwayTeam('scout'));
    expect(run(held, { type: 'advanceSegment' })).toBe(held);
    expect(run(held, toAwayTeam('rogue'))).toBe(held);
    const drawn = run(held, { type: 'drawCard', from: 'drawDeck', to: 'hand' });
    expect(drawn.table.heldPlay).toBeUndefined();
    expect(ids(drawn.table.missions[0].awayTeam)).toEqual(['scout']);
    expect(drawn.log.map((e) => e.kind)).toEqual(['move', 'move', 'draw']);
  });

  it('holds a drop of more than one card whole, and a prevent takes out only the answered card', () => {
    const both = run(start(), { type: 'batch', actions: [toAwayTeam('scout'), toAwayTeam('kit')] });
    expect(both.table.heldPlay?.moves.map((m) => m.id)).toEqual(['scout', 'kit']);
    expect(offered(both)).toEqual(['Invented Gate', 'Invented Rumor']);
    const prevented = use(both, 'Invented Rumor');
    expect(prevented.table.drawDeck[0].id).toBe('kit');
    expect(prevented.table.heldPlay?.moves.map((m) => m.id)).toEqual(['scout']);
    const landed = skip(prevented, 'Invented Gate');
    expect(landed.table.heldPlay).toBeUndefined();
    expect(ids(landed.table.missions[0].awayTeam)).toEqual(['scout']);
    expect(counters(landed)).toBe(2);
  });
});
