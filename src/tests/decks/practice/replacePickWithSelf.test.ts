// Issue #2917: Weyoun "Defective" Clone and Jack Crusher Beloved Father, personnel of the table that replace a randomly
// selected personnel present with themselves. The `replacePick` step of Dessert Disaster (#1847) names the test of the
// replaced pick and the replacement, here the row's source card itself: "any effects that were about to happen to the
// original card are transferred to the replacement" (Glossary › replace, p. 19), so the kept roll names him.
import { readFileSync } from 'fs';
import { join } from 'path';
import { deckFromTsv, extractDilemmas, extractDrawDeck, extractMissions, mergeDeckPiles } from '../../../app/decks/deckBuilderUtils';
import { PRACTICE_DECK_TSV } from '../../../lib/practiceDeck';
import { chulaPileDeck } from '../../../lib/dilemmaBot/chulaPile';
import { collectorsKey } from '../../../lib/dilemmaBot/opponentPile';
import { BOT_REVEAL_FIXTURES, botResolveOf, fixtureBotLabelAttempt, revealPicksOf } from '../../../app/decks/practice/attempt';
import {
  TableAction,
  TableState,
  createCardInstances,
  findInstanceAnywhere,
  initialTableState,
  replacePickOptionsOf,
  tableReducer,
} from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { onRevealedCard, triggerRowsOf } from '../../../lib/triggers';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const WEYOUN = 'Weyoun "Defective" Clone';
const JACK = 'Jack Crusher Beloved Father';

// The rows are read by hand, normalised as `parseCardData` does, as `selectAgain.test.ts` does.
const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"')));
  return rows.map((r) => {
    const row: any = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    if (row.type !== 'dilemma') row.dilemmatype = '';
    return row;
  });
})();

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

// The bot table of `?fixture=bot-select-again` (Hard of Heart revealed at Moab IV's away team) with `title` in that
// away team, or at mission 1 with `elsewhere`, and with no Let's Try That Again or Dessert Disaster.
function deal(title: string, seed: number, { elsewhere = false, stopped = false } = {}): { table: TableState; sourceId: string } {
  const { title: dilemma, collectorsInfo, awayTeamSlot } = BOT_REVEAL_FIXTURES['bot-select-again'];
  const botDeck = mergeDeckPiles(deckFromTsv(PRACTICE_DECK_TSV, data), chulaPileDeck(data), ['dilemmaPile']);
  const row = data.find((r) => r.collectorsinfo === collectorsKey(collectorsInfo));
  const deck = { ...botDeck, [row.collectorsinfo]: { count: 1, row: { ...row, count: 1, pile: 'dilemmaPile' } } };
  const cards = extractDrawDeck(deck);
  let table = tableReducer(initialTableState, {
    type: 'resetWithPiles',
    cards: createCardInstances([...cards, ...cards.filter((c: any) => c.type === 'personnel')]),
    missions: createCardInstances(extractMissions(deck), 'up'),
    dilemmas: createCardInstances(extractDilemmas(deck)),
    opponent: 'bot',
  });
  const [source] = createCardInstances([data.find((r) => r.originalName === title)], 'up');
  const slot = elsewhere ? 1 : awayTeamSlot!;
  table = {
    ...table,
    missions: table.missions.map((m, i) =>
      i === slot ? { ...m, awayTeam: [...m.awayTeam, { ...source, ...(stopped ? { stopped: true } : {}) }] } : m,
    ),
  };
  const attempt = fixtureBotLabelAttempt(table, dilemma, undefined, awayTeamSlot);
  if (!attempt) throw new Error('no fixture attempt');
  table = tableReducer(table, attempt.start);
  table = tableReducer(table, { type: 'setAttemptPhase', phase: 'face' });
  for (const move of attempt.stack) table = tableReducer(table, move);
  const flip: TableAction = {
    type: 'flip',
    id: attempt.revealId,
    picks: revealPicksOf(tableReducer(table, { type: 'flip', id: attempt.revealId }), seeded(seed)),
  };
  return { table: tableReducer(table, flip), sourceId: source.id };
}

const picksOf = (table: TableState) => table.attempt!.revealSnapshot!.picks!;
const cardOf = (table: TableState, id: string) => findInstanceAnywhere(table, id)!.instance.card;

// A seed whose kept roll leaves the source unpicked and picks a personnel `replaced` passes.
function dealWithSwap(title: string, replaced: (card: any) => boolean) {
  for (let seed = 1; seed < 300; seed++) {
    const dealt = deal(title, seed);
    const picked = picksOf(dealt.table).flat();
    if (!picked.includes(dealt.sourceId) && picked.some((id) => replaced(cardOf(dealt.table, id)))) return { ...dealt, seed };
  }
  throw new Error(`no seed gives ${title} a swap`);
}

const COST_4 = (card: any) => Number(card.cost) >= 4;
const FED = (card: any) => card.affiliation === 'federation';

describe.each([
  [
    WEYOUN,
    COST_4,
    'When a personnel present who has a cost of 4 or more is randomly selected by a dilemma, you may replace him or her with this personnel.',
  ],
  [JACK, FED, 'When your [Fed] personnel present is randomly selected by a dilemma, you may replace him or her with this personnel.'],
])('%s (#2917)', (title, replaced, text) => {
  it('has one row on the revealed card, from the table, with the card text', () => {
    const rows = triggerRowsOf(title);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: 'table', may: true, text, event: { kind: 'dilemmaRevealed' } });
    expect(onRevealedCard(rows[0])).toBe(true);
  });

  it('offers the picks it may replace, and itself as the replacement', () => {
    const { table, sourceId } = dealWithSwap(title, replaced);
    const options = replacePickOptionsOf(table);
    expect(options).toHaveLength(1);
    expect(options[0].cardId).toBe(sourceId);
    expect(options[0].to).toEqual([sourceId]);
    const picked = picksOf(table).flat();
    expect(options[0].from).toEqual(table.missions[0].awayTeam.filter((c) => picked.includes(c.id) && replaced(c.card)).map((c) => c.id));
  });

  it('puts itself in the picks, stays in the away team, the Resolve acts on it, and one undo restores the table', () => {
    const { table, sourceId } = dealWithSwap(title, replaced);
    const {
      from: [from],
    } = replacePickOptionsOf(table)[0];
    const game = gameReducer(initialGameState(table), { type: 'replacePick', cardId: sourceId, from, to: sourceId });
    expect(picksOf(game.table).flat()).toContain(sourceId);
    expect(picksOf(game.table).flat()).not.toContain(from);
    expect(game.table.missions[0].awayTeam.some((c) => c.id === sourceId)).toBe(true);
    expect(game.table.discard.some((c) => c.id === sourceId)).toBe(false);
    expect(logEntryText(game.log[0])).toMatch(/^.+: replaced .+ with .+ in the selection of Hard of Heart/);
    const r = botResolveOf(game.table);
    if (!r.resolvable) throw new Error(r.reason);
    const changed = r.changes.flatMap((c) => c.ids);
    expect(changed).not.toContain(from);
    if (changed.length) expect(changed).toContain(sourceId);
    // Picked now, it is no replacement for another pick.
    expect(replacePickOptionsOf(game.table)).toEqual([]);
    expect(gameReducer(game, { type: 'undo' }).table).toEqual(table);
  });

  it('offers nothing when it is stopped, or at another mission, and lists no offer chip', () => {
    const { table, seed } = dealWithSwap(title, replaced);
    expect(replacePickOptionsOf(deal(title, seed, { stopped: true }).table)).toEqual([]);
    expect(replacePickOptionsOf(deal(title, seed, { elsewhere: true }).table)).toEqual([]);
    const log = [{ kind: 'flip', cards: [{ name: table.dilemmaStack[0].card.originalName, face: 'up' }] } as never];
    expect(pendingTriggersOf({ table, log }).map((o) => o.row.title)).not.toContain(title);
  });

  it('refuses a swap of a pick its text does not name', () => {
    const { table, sourceId } = dealWithSwap(title, replaced);
    const other = picksOf(table)
      .flat()
      .find((id) => !replaced(cardOf(table, id)));
    if (other) expect(tableReducer(table, { type: 'replacePick', cardId: sourceId, from: other, to: sourceId })).toBe(table);
  });
});
