import { readFileSync } from 'fs';
import { join } from 'path';
import { cardTitleOf } from '../../../lib/cardTitle';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame, toSavedHistory } from '../../../app/decks/practice/savedGame';
import { timingOf } from '../../../app/decks/practice/timing';
import type { DeckList } from '../../../types';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { botStartSplits, pendingTriggersOf } from '../../../app/decks/practice/triggers';

// Issue #2657: the cards of step 2.c, "when you have drawn dilemmas", in a solo game, read from the card data. Every
// other card is invented. "b. Opponent draws dilemmas from his or her dilemma pile equal to the number announced …
// c. "When . . . drawn dilemmas" triggers process. d. Opponent selects any number (0 or more) of dilemmas from those
// drawn, uses them to form the dilemma stack" (Rulebook v4, Glossary › attempting missions, p. 16). Interrupts: "All
// interrupt response actions are optional" (Glossary › actions › Response actions, p. 15).

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    return row;
  });
})();
const rowOf = (title: string) => {
  const row = data.find((r) => cardTitleOf(r.originalName) === title);
  if (!row) throw new Error(`no card ${title}`);
  return row;
};
const real = (id: string, title: string): CardInstance => ({ id, card: rowOf(title) as unknown as CardInstance['card'], face: 'up' });
const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, name: string, icons = '') =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    cost: '2',
    skills: 'Diplomacy',
    icons,
  });
const FAR = card('far', {
  type: 'mission',
  name: 'far rock',
  originalName: 'Far Rock',
  missiontype: 'p',
  quadrant: 'a',
  affiliation: '[Fed]',
  skills: 'Diplomacy',
  points: '35',
});
const dilemma = (id: string) =>
  card(id, {
    type: 'dilemma',
    name: `snare ${id}`,
    originalName: `Snare ${id}`,
    dilemmatype: 'p',
    cost: '1',
    gametext: 'Randomly select a personnel to be stopped.',
  });
const PILE = ['d1', 'd2', 'd3', 'd4', 'd5'].map(dilemma);
const DECK = ['k1', 'k2', 'k3', 'k4'].map((id) => card(id, { type: 'event', name: `deck ${id}`, originalName: `Deck ${id}` }));
const filler = (id: string) => card(id, { type: 'event', name: `filler ${id}`, originalName: `Filler ${id}` });

function table(awayTeam: CardInstance[], more: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    dilemmaPile: PILE.map((c) => ({ ...c, face: 'down' as const })),
    drawDeck: DECK,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? FAR : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...more,
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const start = (game: GameState, personnel: number) => send(game, { type: 'startAttempt', missionIndex: 0, personnel, subtract: 0 });
const offerNamed = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name.startsWith(name));
const use = (game: GameState, name: string, more: { ids?: string[]; option?: number } = {}) =>
  send(game, { type: 'useTrigger', target: offerNamed(game, name)!.target, ...more });
const team = () => [person('b', 'Bea'), person('c', 'Cal')];
const drawOne = (game: GameState) => send(game, { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand', counted: true });
const drawAll = (game: GameState) => {
  let next = game;
  while (next.table.attempt!.drawn < next.table.attempt!.draw && next.table.dilemmaPile.length) next = drawOne(next);
  return next;
};
const step = (game: GameState, ids: string[]) => send(game, { type: 'effectStep', ids } as GameAction);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('Second Breakfast (#2657)', () => {
  // "When you have drawn dilemmas, you may discard a card from hand to return up to two of those dilemmas to your
  // dilemma pile and draw an equal number of dilemmas."
  const breakfast = () => real('sb', 'Second Breakfast');
  const drawn = (more: Partial<TableState> = {}) =>
    drawAll(start(initialGameState(table(team(), { hand: [breakfast(), filler('h1')], ...more })), 2));

  it('is offered once the whole draw is done, not after the first of two draws', () => {
    const started = start(initialGameState(table(team(), { hand: [breakfast(), filler('h1')] })), 2);
    expect(offerNamed(started, 'Second Breakfast')).toBeUndefined();
    expect(offerNamed(drawOne(started), 'Second Breakfast')).toBeUndefined();
    const done = drawOne(drawOne(started));
    const offer = offerNamed(done, 'Second Breakfast');
    expect(offer?.event).toMatchObject({ kind: 'dilemmasDrawn', step: 'attempt.drawnDilemmas', count: 2, missionIndex: 0 });
    expect(offer?.row.may).toBe(true);
    expect(timingOf(done.log, done.table).step).toBe('attempt.drawnDilemmas');
  });

  it('returns up to two of the drawn dilemmas face up to the bottom of the pile, and draws as many, counted', () => {
    const game = drawn();
    expect(ids(game.table.dilemmaHand)).toEqual(['d1', 'd2']);
    const paid = use(game, 'Second Breakfast', { ids: ['h1'] });
    expect(ids(paid.table.hand)).toEqual([]);
    // The interrupt resolves in the resolving zone while its steps run (#2595), then goes to the discard pile.
    expect([ids(paid.table.resolving), ids(paid.table.discard)]).toEqual([['sb'], ['h1']]);
    expect(step(paid, ['d1', 'd2', 'd3'])).toBe(paid);
    const done = step(paid, ['d2']);
    expect([ids(done.table.resolving), ids(done.table.discard).sort()]).toEqual([[], ['h1', 'sb']]);
    expect(ids(done.table.dilemmaHand)).toEqual(['d1', 'd3']);
    expect(done.table.dilemmaPile.at(-1)).toMatchObject({ id: 'd2', face: 'up' });
    expect(done.table.attempt).toMatchObject({ draw: 2, drawn: 3 });
    expect(logEntryText(done.log.at(-1)!)).toContain('returned Snare d2 to the bottom of the dilemma pile');
    expect(logEntryText(done.log.at(-1)!)).toContain('drew 1 dilemma');
    // The window stays open, but the card is used.
    expect(offerNamed(done, 'Second Breakfast')).toBeUndefined();
    // Undo puts the dilemmas back.
    const undone = send(done, { type: 'undo' } as GameAction);
    expect(ids(undone.table.dilemmaHand)).toEqual(['d1', 'd2']);
  });

  it('is not offered once a drawn dilemma went to the stack, nor in a bot game', () => {
    const game = drawn();
    const stacked = send(game, { type: 'move', id: 'd1', to: 'dilemmaStack' });
    expect(offerNamed(stacked, 'Second Breakfast')).toBeUndefined();
    const bot = initialGameState(table(team(), { hand: [breakfast(), filler('h1')], opponent: 'bot' }));
    expect(botStartSplits(bot, { type: 'startAttempt', missionIndex: 0, personnel: 2, subtract: 0, botDraw: 2, botSpend: 2 })).toBe(false);
  });

  it('stands after a reload of an attempt waiting in the window', () => {
    const game = drawn();
    const cards = [FAR, breakfast(), filler('h1'), ...team(), ...PILE, ...DECK];
    const deck: DeckList = Object.fromEntries(cards.map((c) => [c.id, { count: 1, row: c.card }]));
    const restored = fromSavedGame(
      JSON.stringify(toSavedGame(game.table, deck, 'builder', undefined, undefined, game.log)),
      deck,
      toSavedHistory(game, deck),
    )!;
    const reloaded = { table: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo };
    expect(offerNamed(reloaded, 'Second Breakfast')?.event).toMatchObject({ kind: 'dilemmasDrawn', count: 2 });
  });
});

describe('Frantic Probe (#2657)', () => {
  // "When you have drawn dilemmas, you may remove one or more of those dilemmas from the game to draw an additional
  // dilemma." Its Order stays with #2442.
  const probe = () => real('fp', 'Frantic Probe');

  it('removes one or more of the drawn dilemmas from the game, and draws exactly one more', () => {
    const game = drawAll(start(initialGameState(table(team(), { hand: [probe()] })), 2));
    const paid = use(game, 'Frantic Probe');
    expect([ids(paid.table.resolving), ids(paid.table.discard)]).toEqual([['fp'], []]);
    expect(step(paid, [])).toBe(paid);
    const done = step(paid, ['d1', 'd2']);
    expect(ids(done.table.dilemmaHand)).toEqual(['d3']);
    expect(done.table.discard.filter((c) => c.removedFromGame).map((c) => c.id)).toEqual(['d1', 'd2']);
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.filter((c) => !c.removedFromGame).map((c) => c.id)).toEqual(['fp']);
    expect(done.table.attempt?.drawn).toBe(3);
    expect(logEntryText(done.log.at(-1)!)).toContain('removed Snare d1 and Snare d2 of the dilemmas drawn from the game');
  });

  it('is not offered with no dilemma drawn', () => {
    const empty = drawAll(start(initialGameState(table(team(), { hand: [probe()], dilemmaPile: [] })), 2));
    expect(offerNamed(empty, 'Frantic Probe')).toBeUndefined();
  });

  it('shuffles the pile when its draw reaches a face-up dilemma', () => {
    const pile = [
      { ...dilemma('d1'), face: 'down' as const },
      { ...dilemma('d2'), face: 'down' as const },
      { ...dilemma('u1'), face: 'up' as const },
    ];
    const game = drawAll(start(initialGameState(table(team(), { hand: [probe()], dilemmaPile: pile })), 2));
    const done = step(use(game, 'Frantic Probe'), ['d1']);
    expect(ids(done.table.dilemmaHand)).toEqual(['d2', 'u1']);
    expect(done.table.dilemmaPile).toEqual([]);
    expect(logEntryText(done.log.at(-1)!)).toContain('shuffled the dilemma pile');
  });
});
