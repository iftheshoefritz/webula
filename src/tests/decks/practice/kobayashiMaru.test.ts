// Issue #3309: Kobayashi Maru Scenario, "When this dilemma is revealed, you may destroy any number of events in your
// core. Choose a personnel to be killed for each non-Ritual event in your core." The reveal offers the core's events,
// the Resolve waits until the player destroys or skips, and then counts the non-Ritual events left.
import { readFileSync } from 'fs';
import { join } from 'path';
import { deckFromTsv, extractDilemmas, extractDrawDeck, extractMissions, mergeDeckPiles } from '../../../app/decks/deckBuilderUtils';
import { BOT_KOBAYASHI_CORE, PRACTICE_BOT_KOBAYASHI_TSV, PRACTICE_DECK_TSV } from '../../../lib/practiceDeck';
import { chulaPileDeck } from '../../../lib/dilemmaBot/chulaPile';
import { collectorsKey } from '../../../lib/dilemmaBot/opponentPile';
import { BOT_REVEAL_FIXTURES, botResolveOf, fixtureBotLabelAttempt, revealPicksOf } from '../../../app/decks/practice/attempt';
import {
  TableAction,
  TableState,
  createCardInstances,
  initialTableState,
  revealOfferOf,
  tableReducer,
} from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// The rows are read by hand, normalised as `parseCardData` does, as `selectAgain.test.ts` does.
const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: any = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    if (row.type !== 'dilemma') row.dilemmatype = '';
    return row;
  });
})();

const [RITUAL, PLAIN_ONE, PLAIN_TWO] = BOT_KOBAYASHI_CORE;

// `?fixture=bot-kobayashi`: the bot table with Kobayashi Maru Scenario revealed on top at Bilana System's crew, and the
// three events the only ones of the core (`noCore`), as the page deals it. `withEvents: false` leaves them out: no event.
function dealKobayashi(withEvents = true): TableState {
  const { title, collectorsInfo } = BOT_REVEAL_FIXTURES['bot-kobayashi'];
  const botDeck = mergeDeckPiles(deckFromTsv(PRACTICE_DECK_TSV, data), chulaPileDeck(data), ['dilemmaPile']);
  const row = data.find((r) => r.collectorsinfo === collectorsKey(collectorsInfo));
  const deck = { ...botDeck, [row.collectorsinfo]: { count: 1, row: { ...row, count: 1, pile: 'dilemmaPile' } } };
  const events = extractDrawDeck(deckFromTsv(PRACTICE_BOT_KOBAYASHI_TSV, data));
  expect(events.map((c: any) => c.originalName)).toEqual(BOT_KOBAYASHI_CORE);
  const deal: TableAction = {
    type: 'resetWithPiles',
    cards: createCardInstances(extractDrawDeck(deck)),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    opponent: 'bot',
    noCore: true,
    ...(withEvents ? { extraCore: createCardInstances(events) } : {}),
  };
  let table = tableReducer(initialTableState, deal);
  const attempt = fixtureBotLabelAttempt(table, title);
  if (!attempt) throw new Error('no fixture attempt');
  table = tableReducer(table, attempt.start);
  table = tableReducer(table, { type: 'setAttemptPhase', phase: 'face' });
  for (const move of attempt.stack) table = tableReducer(table, move);
  const picks = revealPicksOf(tableReducer(table, { type: 'flip', id: attempt.revealId }), () => 0.5);
  return tableReducer(table, { type: 'flip', id: attempt.revealId, picks });
}

const idOf = (table: TableState, name: string) => table.core.find((c) => c.card.originalName === name)!.id;
const resolveOf = (table: TableState) => {
  const r = botResolveOf(table);
  if (!r.resolvable) throw new Error(r.reason);
  return r;
};

describe('Kobayashi Maru Scenario (#3309)', () => {
  it('offers the events of the core at the reveal, while the Resolve asks for a kill per non-Ritual event', () => {
    const table = dealKobayashi();
    expect(table.dilemmaStack[0].card.originalName).toBe('Kobayashi Maru Scenario');
    const offer = revealOfferOf(table);
    expect(offer?.dilemmaId).toBe(table.dilemmaStack[0].id);
    expect(offer?.events.map((c) => c.card.originalName)).toEqual(BOT_KOBAYASHI_CORE);
    expect(resolveOf(table)).toMatchObject({ pending: expect.anything(), preview: 'Choose 2 personnel to be killed' });
  });

  it('destroys the picked events to the discard pile, then kills nobody, and one undo brings the events and the offer back', () => {
    const table = dealKobayashi();
    const ids = [idOf(table, PLAIN_ONE), idOf(table, PLAIN_TWO)];
    const game = gameReducer(initialGameState(table), { type: 'destroyRevealEvents', ids });
    expect(game.table.core.map((c) => c.card.originalName)).not.toContain(PLAIN_ONE);
    expect(game.table.discard.slice(-2).map((c) => c.id)).toEqual(ids);
    expect(game.table.attempt?.revealSnapshot?.revealOfferTaken).toBe(true);
    expect(revealOfferOf(game.table)).toBeUndefined();
    expect(game.log).toHaveLength(1);
    expect(logEntryText(game.log[0])).toBe(`Kobayashi Maru Scenario: destroyed ${PLAIN_ONE}, ${PLAIN_TWO}, to the discard pile`);
    const r = resolveOf(game.table);
    expect(r.pending).toBeFalsy();
    expect(r.changes).toEqual([]);
    const undone = gameReducer(game, { type: 'undo' });
    expect(undone.table).toEqual(table);
    expect(revealOfferOf(undone.table)?.events).toHaveLength(3);
  });

  // Medical Teams answers its own destroy: "When this event is destroyed, you may place each personnel here at your
  // headquarters mission."
  it('is heard as a destroy, with the cards placed on the event', () => {
    const dealt = dealKobayashi();
    const row = data.find((r) => r.originalName === 'Medical Teams');
    const [teams] = createCardInstances([row], 'up');
    const patient = dealt.missions.flatMap((m) => m.awayTeam).find((c) => c.card.type === 'personnel')!;
    const table: TableState = {
      ...dealt,
      missions: dealt.missions.map((m) => ({ ...m, awayTeam: m.awayTeam.filter((c) => c.id !== patient.id) })),
      core: [...dealt.core, { ...teams, placedOn: [patient] }],
    };
    const destroysOf = (g: GameState) => gameEventsOf(g.log[0], g.table).filter((e) => e.kind === 'destroyed');
    const game = gameReducer(initialGameState(table), { type: 'destroyRevealEvents', ids: [teams.id] });
    expect(game.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([teams.id, patient.id]));
    expect(destroysOf(game)).toMatchObject([{ kind: 'destroyed', cards: [{ id: teams.id }], placedOn: [[{ id: patient.id }]] }]);
    expect(pendingTriggersOf(game).map((o) => o.name)).toContain('Medical Teams');
    const skipped = gameReducer(initialGameState(table), { type: 'destroyRevealEvents', ids: [] });
    expect(destroysOf(skipped)).toEqual([]);
  });

  it('asks for the smaller number of kills after a destroy of one', () => {
    const table = dealKobayashi();
    const after = tableReducer(table, { type: 'destroyRevealEvents', ids: [idOf(table, PLAIN_ONE), idOf(table, RITUAL)] });
    expect(resolveOf(after).preview).toBe('Choose 1 personnel to be killed');
  });

  it('skips with no event: the core and the count stay, and the offer is gone', () => {
    const table = dealKobayashi();
    const game = gameReducer(initialGameState(table), { type: 'destroyRevealEvents', ids: [] });
    expect(game.table.core).toEqual(table.core);
    expect(revealOfferOf(game.table)).toBeUndefined();
    expect(logEntryText(game.log[0])).toBe('Kobayashi Maru Scenario: destroyed no event');
    expect(resolveOf(game.table).preview).toBe('Choose 2 personnel to be killed');
  });

  it('refuses a card that is not an event of the core', () => {
    const table = dealKobayashi();
    expect(tableReducer(table, { type: 'destroyRevealEvents', ids: [table.hand[0]?.id ?? 'nope'] })).toBe(table);
  });

  it('has no offer with no event in the core, or once resolved', () => {
    expect(revealOfferOf(dealKobayashi(false))).toBeUndefined();
    const table = dealKobayashi();
    const resolved = {
      ...table,
      attempt: { ...table.attempt!, revealSnapshot: { ...table.attempt!.revealSnapshot!, resolved: true as const } },
    };
    expect(revealOfferOf(resolved)).toBeUndefined();
  });
});
