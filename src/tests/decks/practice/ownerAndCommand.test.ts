// Issue #2447: ownership apart from command. Rulebook v4, Play and Draw Cards › Important Game Terms, p. 9: "You command
// each card you have in play. You do not command cards which are in your deck, dilemma pile, hand, or discard pile. …
// You remain the owner of a card for the entire game, even if an opponent takes command of that card."
import {
  commanderOf,
  createCardInstances,
  initialTableState,
  MISSION_SLOTS,
  ownerOf,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { commandedCardsOf, commandedNotOwnedOf, selectedCardsOf } from '../../../app/decks/practice/game/select';
import { costCandidates } from '../../../app/decks/practice/orders';
import type { CostStep } from '../../../lib/costSteps';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { personnel } from '../../../lib/tableView';
import { botTableFactsOfView } from '../../../lib/dilemmaBot/tableFacts';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import type { DeckList } from '../../../types';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Invented cards (AGENTS.md › Playtest cards).
const row = (collectorsinfo: string, type: string, name: string) => ({ collectorsinfo, name, originalName: name, imagefile: collectorsinfo, type });
const inst = (id: string, card: any, extra: Partial<CardInstance> = {}): CardInstance => ({ id, card, face: 'up', ...extra });
const MISSION = row('1M1', 'mission', 'Test Mission');
const PERSON = row('1P1', 'personnel', 'Test Person');

// A table with one of each place: the away team at slot 0, the draw deck, the hand, the discard pile, a card removed
// from the game, and the dilemma pile.
function startTable(away: CardInstance[] = [inst('a1', PERSON), inst('a2', PERSON)]): TableState {
  return {
    ...initialTableState,
    drawDeck: [inst('deck', PERSON, { face: 'down' })],
    hand: [inst('hand', PERSON)],
    discard: [inst('discard', PERSON), inst('removed', PERSON, { removedFromGame: true })],
    dilemmaPile: [inst('pile', row('1D1', 'dilemma', 'Test Dilemma'), { face: 'down' })],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? inst('m0', MISSION) : null,
      ships: [],
      awayTeam: i === 0 ? away : [],
      underMission: [],
    })),
  };
}

const find = (table: TableState, id: string): CardInstance =>
  [...table.drawDeck, ...table.hand, ...table.discard, ...table.dilemmaPile, ...(table.botCommanded ?? []), ...table.missions[0].awayTeam].find((c) => c.id === id)!;

describe('the owner and the commander of a card (#2447)', () => {
  it('owns a card with no fields by the player everywhere, and commands it only in play', () => {
    const table = startTable();
    for (const id of ['deck', 'hand', 'discard', 'removed', 'pile', 'a1']) expect([id, ownerOf(find(table, id))]).toEqual([id, 'player']);
    for (const id of ['deck', 'hand', 'discard', 'removed', 'pile']) expect([id, commanderOf(table, find(table, id))]).toEqual([id, null]);
    expect(commanderOf(table, find(table, 'a1'))).toBe('player');
  });

  it('makes the bot the commander of a card moved to its commanded place, and the player stays the owner', () => {
    const taken = tableReducer(startTable(), { type: 'move', id: 'a1', to: 'botCommanded' });
    const card = taken.botCommanded![0];
    expect(card.id).toBe('a1');
    expect(card.commander).toBe('bot');
    expect(ownerOf(card)).toBe('player');
    expect(commanderOf(taken, card)).toBe('bot');
  });

  it('clears the commander when the card leaves play: the player owns it, and nobody commands it', () => {
    const taken = tableReducer(startTable(), { type: 'move', id: 'a1', to: 'botCommanded' });
    const discarded = tableReducer(taken, { type: 'move', id: 'a1', to: 'discard' });
    const card = find(discarded, 'a1');
    expect(discarded.botCommanded).toEqual([]);
    expect(card.commander).toBeUndefined();
    expect(ownerOf(card)).toBe('player');
    expect(commanderOf(discarded, card)).toBeNull();
  });

  it('loads a save from before #2447, with no fields and no commanded place, unchanged', () => {
    const deck: DeckList = { mission: { count: 1, row: MISSION }, personnel: { count: 2, row: PERSON } };
    // The save holds only the cards of its deck: the mission and the two personnel of the away team.
    const table: TableState = { ...startTable(), drawDeck: [], hand: [], discard: [], dilemmaPile: [] };
    const save = toSavedGame(table, deck, 'builder');
    const { botCommanded, ...older } = save.table;
    expect(botCommanded).toEqual([]);
    const restored = fromSavedGame(JSON.stringify({ ...save, table: older }), deck)!;
    expect(restored.table).toEqual(table);
    expect(fromSavedGame(JSON.stringify(toSavedGame(restored.table, deck, 'builder')), deck)!.table).toEqual(table);
  });

  it('leaves a personnel the bot commands out of "you command", the table view and the bot facts', () => {
    const taken = tableReducer(startTable(), { type: 'move', id: 'a1', to: 'botCommanded' });
    expect(commandedCardsOf(taken).map((c) => c.id)).toEqual(['a2']);
    const view = tableViewOf(taken);
    expect(personnel(view, { unstopped: false }).map((c) => c.id)).toEqual(['a2']);
    expect(botTableFactsOfView(view, () => []).commanded).toHaveLength(1);
  });
});

describe('the selector "you command but do not own" (#2447)', () => {
  const table = startTable([inst('a1', PERSON), inst('borg', PERSON, { owner: 'bot' })]);

  it('gives a bot-owned personnel in an away team, never the player\'s own', () => {
    expect(commandedNotOwnedOf(table).map((c) => c.id)).toEqual(['borg']);
    expect(selectedCardsOf({ kind: 'commandedNotOwned', test: [{ types: ['personnel'] }] }, undefined, table)).toEqual(['borg']);
    expect(selectedCardsOf({ kind: 'commandedNotOwned', test: [{ types: ['personnel'] }] }, undefined, startTable())).toEqual([]);
  });

  it('gives the same cards as a cost\'s place', () => {
    const step = { kind: 'place', of: { kind: 'commandedNotOwned', test: [{ types: ['personnel'] }], text: 'a personnel you command but do not own' }, to: { kind: 'drawDeckBottom' } } satisfies CostStep;
    expect(costCandidates(table, step, 'm0').map((c) => c.id)).toEqual(['borg']);
  });
});

describe('?fixture=bot-resolve-space-seed (#2447)', () => {
  it('takes command of the two personnel of its selection, with one commandLost, and one undo puts them back', () => {
    const table = dealRevealFixtureWithDeck('bot-resolve-space-seed', true).table;
    const top = table.dilemmaStack[0];
    expect(top.card.originalName).toContain('Space Seed');
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.preview).toMatch(/Takes command of/);
    expect(r.changes.map((c) => c.op)).toEqual(['takeCommand']);
    const picks = r.changes[0].ids;
    expect(picks).toHaveLength(2);
    const start = initialGameState(table);
    const game = gameReducer(start, { type: 'resolveDilemma', dilemmaId: top.id, dilemma: 'Space Seed', changes: r.changes, notes: r.notes, move: r.move });

    const commanded = game.table.botCommanded!;
    expect(commanded.map((c) => c.id).sort()).toEqual([...picks].sort());
    expect(game.table.botBrig).toEqual([]);
    expect(game.table.missions[0].awayTeam.some((c) => picks.includes(c.id))).toBe(false);
    for (const card of commanded) {
      expect(ownerOf(card)).toBe('player');
      expect(card.commander).toBe('bot');
      expect(card.stopped).toBeUndefined();
    }

    const entry = game.log[game.log.length - 1];
    expect(logEntryText(entry)).toMatch(/^Resolved Space Seed: the bot took command of /);
    const lost = gameEventsOf(entry, game.table).filter((e) => e.kind === 'commandLost');
    expect(lost).toEqual([
      expect.objectContaining({
        kind: 'commandLost',
        cards: expect.arrayContaining(commanded.map((c) => expect.objectContaining({ id: c.id }))),
        cause: { id: top.id, name: expect.stringContaining('Space Seed'), owner: 'bot' },
      }),
    ]);
    expect(gameReducer(game, { type: 'undo' }).table).toEqual(table);
  });

  it('gives no commandLost for a stop, a kill or a capture into the brig', () => {
    const table = dealRevealFixtureWithDeck('bot-label').table;
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    const top = table.dilemmaStack[0];
    const game = gameReducer(initialGameState(table), { type: 'resolveDilemma', dilemmaId: top.id, dilemma: 'Well-Prepared Defenses', changes: r.changes, notes: r.notes, move: r.move });
    const entry = game.log[game.log.length - 1];
    const kinds = gameEventsOf(entry, game.table).map((e) => e.kind);
    expect(kinds).toContain('stopped');
    expect(kinds).not.toContain('commandLost');

    for (const op of ['kill', 'brig'] as const) {
      const other = { ...entry, ops: [{ op, cards: ['Test Person'] }] } as typeof entry;
      expect(gameEventsOf(other, game.table).map((e) => e.kind)).not.toContain('commandLost');
    }
  });
});

it('deals no card into the commanded place on a new game', () => {
  const cards = createCardInstances([PERSON, PERSON]);
  const dealt = tableReducer(initialTableState, { type: 'reset', cards, missions: [], dilemmas: [] });
  expect(dealt.botCommanded).toEqual([]);
});
