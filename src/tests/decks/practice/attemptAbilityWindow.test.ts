// The state in progress of an attempt ability from the hand (#2675, part 3b of #2592): its interrupt goes on top of the
// resolving zone, the responses to its play are offered, and its change applies only when that window closes, on the
// table as it is then. A prevent drops the change and leaves the cost paid. Rulebook v4, Glossary › playing a card,
// steps 4–9, p. 18, and Glossary › actions › Response actions, p. 15. Relative Dimensions is the one real row; the rows
// that hear its play are invented.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { playWindowOpen } from '../../../app/decks/practice/game/pending';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { attributeOf } from '../../../lib/modifiers';
import type { GameEvent, RowResponse, TriggerRow } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';
import { DeckList } from '../../../types';

type Played = Extract<GameEvent, { kind: 'played' }>;
const rowOf = (title: string, where: (e: Played) => boolean): TriggerRow =>
  ({
    title,
    text: `${title}: when an interrupt is played, you may respond.`,
    source: 'core',
    event: { kind: 'played', where },
    may: true,
    steps: [],
  }) as unknown as TriggerRow;

// Hears the play of an interrupt into the resolving zone, and does nothing.
const ECHO_ROW = rowOf('Invented Echo', (e) => e.type === 'interrupt' && e.place === 'resolving');
// A prevent of the same play.
const SHIELD_ROW = rowOf('Invented Shield', (e) => e.type === 'interrupt' && e.place === 'resolving');
const ROWS = [ECHO_ROW, SHIELD_ROW];

jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return {
    ...actual,
    triggerRowsAt: (event: GameEvent) =>
      event.kind === 'played' ? [...actual.triggerRowsAt(event), ...ROWS] : actual.triggerRowsAt(event),
    triggerRowsOf: (name: string) => {
      const own = ROWS.filter((r) => r.title.toLowerCase() === name.toLowerCase());
      return own.length ? own : actual.triggerRowsOf(name);
    },
    responseOfRow: (row: TriggerRow): RowResponse =>
      row === SHIELD_ROW ? { kind: 'prevent', mandatory: false } : actual.responseOfRow(row),
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const invented = (id: string, name: string) =>
  ({
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    type: 'event',
    name: name.toLowerCase(),
    originalName: name,
    cost: '1',
  }) as unknown as CardInstance['card'];
const ECHO: CardInstance = { id: 'echo', card: invented('9V1', 'Invented Echo'), face: 'up' };
const SHIELD: CardInstance = { id: 'shield', card: invented('9V2', 'Invented Shield'), face: 'up' };

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission), with Callaghan in the crew,
// Relative Dimensions in the hand, and `core` in the core.
const deal = (core: CardInstance[]): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf('Callaghan'),
    hand: rowsOf('Relative Dimensions'),
  });
  return initialGameState({ ...table, core: [...table.core, ...core] });
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const crewOf = (s: GameState) => s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
const callaghanOf = (s: GameState) => (crewOf(s).crew ?? []).find((c) => c.card?.originalName === 'Callaghan')!.id;
const relativeOf = (s: GameState) => s.table.hand.find((c) => c.card?.originalName === 'Relative Dimensions')!.id;
const cunning = (s: GameState, id: string) =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), 'cunning');
const offered = (s: GameState) => (triggerWindowOf(s)?.offers ?? []).map((o) => o.name).sort();
const offerOf = (s: GameState, name: string) => triggerWindowOf(s)!.offers.find((o) => o.name === name)!.target;
const use = (core: CardInstance[] = [ECHO]) => {
  const start = deal(core);
  const callaghan = callaghanOf(start);
  const relative = relativeOf(start);
  const other = start.table.hand.find((c) => c.id !== relative)!.id;
  const used = run(start, { type: 'useAttemptAbility', id: relative, index: 0, targetId: callaghan, ids: [other] });
  return { start, used, callaghan, relative, other };
};
const shieldsOf = (s: GameState) => shipAttributesOnTable(s.table, crewOf(s), true).shields;

describe('an attempt ability from the hand: the responses to its play before its change (#2675)', () => {
  it('offers a row that hears the play while the interrupt is on top, and the change waits', () => {
    const { start, used, callaghan, relative, other } = use();
    expect(ids(used.table.resolving)).toEqual([relative]);
    expect(offered(used)).toEqual(['Invented Echo']);
    expect(playWindowOpen(used)).toBe(true);
    // The cost is paid, the change is not made.
    expect(ids(used.table.discard)).toContain(other);
    expect(cunning(used, callaghan)).toBe(cunning(start, callaghan));
    expect(used.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed', played: 'discarded', awaiting: true, changes: {} });
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^Relative Dimensions: played it, discarded .+$/);
    // Nothing moves the card out while the window stands.
    expect(run(used, { type: 'move', id: relative, to: 'discard' })).toBe(used);
  });

  it.each([
    ['skip', (s: GameState) => run(s, { type: 'skipTrigger', target: offerOf(s, 'Invented Echo') })],
    ['pass', (s: GameState) => run(s, { type: 'passTriggers' })],
    ['use', (s: GameState) => run(s, { type: 'useTrigger', target: offerOf(s, 'Invented Echo') })],
  ])('after a %s, the change applies and the interrupt goes to the discard pile', (_, close) => {
    const { start, used, callaghan, relative } = use();
    const shields = shieldsOf(start);
    expect(shields).toBeGreaterThan(0);
    const done = close(used);
    expect(done.table.resolving).toEqual([]);
    expect(ids(done.table.discard)).toContain(relative);
    expect(cunning(done, callaghan)).toBe(cunning(start, callaghan) + shields);
    expect(done.table.effect?.resolving).toBeUndefined();
    const effect = done.log.at(-1)!;
    expect(effect).toMatchObject({ kind: 'attemptAbilityEffect', entry: used.log.length - 1, target: 'Callaghan' });
    expect(logEntryText(effect)).toMatch(/^Relative Dimensions: made Callaghan .+ until the end of this mission attempt$/);
    // Undo takes back the change, then the step that closed the window, then the play.
    const unchanged = gameReducer(done, { type: 'undo' });
    expect(cunning(unchanged, callaghan)).toBe(cunning(start, callaghan));
    expect(ids(unchanged.table.resolving)).toEqual([relative]);
    const reopened = gameReducer(unchanged, { type: 'undo' });
    expect(offered(reopened)).toEqual(['Invented Echo']);
    const back = gameReducer(reopened, { type: 'undo' });
    expect(back.table.resolving).toEqual([]);
    expect(ids(back.table.hand)).toContain(relative);
  });

  it('reads its amounts on the table when the window closes, and a target that has left gets no change', () => {
    const { start, used, callaghan } = use();
    // A response could take the target out of the attempt; here it is taken out of the crew by hand.
    const left = { ...used, table: withoutCard(used, callaghan) };
    const done = run(left, { type: 'passTriggers' });
    expect(done.table.resolving).toEqual([]);
    expect(done.log.at(-1)).toMatchObject({ kind: 'attemptAbilityEffect', noChange: true });
    expect(logEntryText(done.log.at(-1)!)).toBe('Relative Dimensions: no change, its target had left');
    expect(start.table.attempt?.timed ?? []).toEqual(done.table.attempt?.timed ?? []);
  });

  it('a save in the middle of the open window loads with the same window and the same choices', () => {
    const { start, used, callaghan } = use();
    const deck = deckOf(start);
    const json = JSON.stringify(toSavedGame(used.table, deck, 'builder', undefined, undefined, used.log));
    const restored = fromSavedGame(json, deck)!;
    expect(restored.table.effect?.resolving).toEqual(used.table.effect?.resolving);
    expect(triggerWindowOf(restored)?.offers.map((o) => o.target)).toEqual(triggerWindowOf(used)?.offers.map((o) => o.target));
    const done = run(restored, { type: 'passTriggers' });
    expect(cunning(done, callaghan)).toBe(cunning(start, callaghan) + shieldsOf(start));
  });

  it('prevented: no change, its cost stays paid, and it goes to the discard pile', () => {
    const { start, used, callaghan, relative, other } = use([SHIELD, ECHO]);
    expect(triggerWindowOf(used)?.stage).toBe('prevent');
    const prevented = run(used, { type: 'useTrigger', target: offerOf(used, 'Invented Shield') });
    expect(prevented.table.resolving).toEqual([]);
    expect(ids(prevented.table.discard)).toEqual(expect.arrayContaining([relative, other]));
    expect(cunning(prevented, callaghan)).toBe(cunning(start, callaghan));
    expect(prevented.log.map((e) => e.kind).slice(-2)).toEqual(['attemptAbilityUsed', 'triggerUsed']);
    expect(offered(prevented)).toEqual([]);
  });

  it('with no response, goes through in one action with one undo step, as before', () => {
    const { start, used, callaghan, relative } = use([]);
    expect(used.table.resolving).toEqual([]);
    expect(ids(used.table.discard)).toContain(relative);
    expect(cunning(used, callaghan)).toBe(cunning(start, callaghan) + shieldsOf(start));
    expect(used.log.map((e) => e.kind).slice(start.log.length)).toEqual(['attemptAbilityUsed']);
    expect(used.undo).toHaveLength(start.undo.length + 1);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^Relative Dimensions: played it, discarded .+, made Callaghan .+$/);
  });
});

// The table of `s` with the card `id` taken out of its crew, as if it had left the attempting group.
function withoutCard(s: GameState, id: string) {
  const t = s.table;
  return {
    ...t,
    missions: t.missions.map((m) => ({ ...m, ships: m.ships.map((sh) => ({ ...sh, crew: (sh.crew ?? []).filter((c) => c.id !== id) })) })),
  };
}

// A deck of every card on the table of `s`, by title, for a save round trip.
function deckOf(s: GameState): DeckList {
  const rows = new Map<string, unknown>();
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== 'object') return;
    const card = (value as { card?: { originalName?: string } }).card;
    if (card?.originalName) rows.set(card.originalName, card);
    Object.values(value).forEach(walk);
  };
  walk(s.table);
  return Object.fromEntries([...rows].map(([name, row]) => [name, { count: 1, row }])) as unknown as DeckList;
}
