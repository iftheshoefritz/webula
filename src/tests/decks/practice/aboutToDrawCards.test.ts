import { readFileSync } from 'fs';
import { join } from 'path';
import { cardTitleOf } from '../../../lib/cardTitle';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame, toSavedHistory } from '../../../app/decks/practice/savedGame';
import type { DeckList } from '../../../types';
import {
  drawFromDilemmaPile,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { botDrawHeldBy, botDrawWaiting, botStartSplits, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2152 (part B of #2086): the cards of step 2.a, "about to draw dilemmas", read from the card data. Every
// other card is invented. "2. Draw Dilemmas a. "When . . . about to draw dilemmas" triggers process. b. Opponent
// draws dilemmas from his or her dilemma pile equal to the number announced (plus or minus any modifiers, minimum 0)."
// (Rulebook v4, Glossary › attempting missions, p. 16). Interrupts: "All interrupt response actions are optional"
// (Glossary › actions › Response actions, p. 15).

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
const gear = (id: string) => card(id, { type: 'equipment', name: `gear ${id}`, originalName: `Gear ${id}` });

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
const at2a = { kind: 'aboutToDrawDilemmas', step: 'attempt.aboutToDrawDilemmas', missionIndex: 0 };

describe('Damar Useful Adjutant (#2152)', () => {
  // "When an opponent is about to draw dilemmas, if this personnel is attempting a mission, you may discard a card from
  // hand to subtract one from the number he or she can draw. You may do this only once each turn."
  const damar = () => real('damar', 'Damar Useful Adjutant');

  it('is offered at 2.a while he attempts, and his discard lowers the draw only; the spend stays, as the card reads', () => {
    const started = start(initialGameState(table([damar(), ...team()], { hand: [filler('h1')] })), 3);
    const offer = offerNamed(started, 'Damar');
    expect(offer?.event).toMatchObject(at2a);
    expect(offer?.row.may).toBe(true);
    const used = use(started, 'Damar', { ids: ['h1'] });
    expect(used.table.attempt).toMatchObject({ draw: 2, spend: 3 });
    expect(used.table.discard.map((c) => c.id)).toEqual(['h1']);
    expect(send(used, { type: 'undo' } as GameAction).table.attempt?.draw).toBe(3);
  });

  it('is not offered with an empty hand, nor when he is not in the attempt', () => {
    expect(offerNamed(start(initialGameState(table([damar(), ...team()])), 3), 'Damar')).toBeUndefined();
    const elsewhere = table(team(), { hand: [filler('h1')], core: [damar()] });
    expect(offerNamed(start(initialGameState(elsewhere), 2), 'Damar')).toBeUndefined();
  });

  it('in a bot game, the Start waits for him, and the bot draws one fewer', () => {
    const game = initialGameState(table([damar(), ...team()], { hand: [filler('h1')], opponent: 'bot' }));
    const begin = { type: 'startAttempt' as const, missionIndex: 0, personnel: 3, subtract: 0, botDraw: 3, botSpend: 3 };
    expect(botStartSplits(game, begin)).toBe(true);
    const used = use(send(game, { ...begin, botSplit: true }), 'Damar', { ids: ['h1'] });
    expect(botDrawWaiting(used)).toBe(true);
    const { drawn, pile } = drawFromDilemmaPile(used.table.dilemmaPile, used.table.attempt!.draw);
    const drew = send(used, { type: 'botDrawDilemmas', pile, drawn: drawn.map((c) => c.id), stack: drawn.map((c) => c.id), random: false });
    expect(drew.log.at(-1)).toMatchObject({ kind: 'botDrew', draw: 2, spend: 3, drew: 2 });
  });

  it("in a bot game, his optional offer never holds the bot's draw, which declines it; one undo brings it back (#3138)", () => {
    const game = initialGameState(table([damar(), ...team()], { hand: [filler('h1')], opponent: 'bot' }));
    const begin = { type: 'startAttempt' as const, missionIndex: 0, personnel: 3, subtract: 0, botDraw: 3, botSpend: 3 };
    const started = send(game, { ...begin, botSplit: true });
    expect(offerNamed(started, 'Damar')).toBeDefined();
    expect(botDrawWaiting(started)).toBe(false);
    expect(botDrawWaiting(started, true)).toBe(true);
    expect(botDrawHeldBy(started)).toBeNull();
    const { drawn, pile } = drawFromDilemmaPile(started.table.dilemmaPile, started.table.attempt!.draw);
    const drew = send(started, {
      type: 'botDrawDilemmas',
      pile,
      drawn: drawn.map((c) => c.id),
      stack: drawn.map((c) => c.id),
      random: false,
    });
    expect(drew.log).toHaveLength(started.log.length + 1);
    expect(drew.log.at(-1)).toMatchObject({ kind: 'botDrew', draw: 3, drew: 3, declined: { cards: ['Damar Useful Adjutant'] } });
    expect(logEntryText(drew.log.at(-1)!)).toMatch(/^Passed: Damar Useful Adjutant; /);
    expect(offerNamed(drew, 'Damar')).toBeUndefined();
    const undone = send(drew, { type: 'undo' } as GameAction);
    expect(undone.log).toEqual(started.log);
    expect(undone.table).toEqual(started.table);
    expect(offerNamed(undone, 'Damar')).toBeDefined();
  });
});

describe('Surprise Snag (#2152)', () => {
  // "To play this interrupt, you must discard the top three cards of your deck. When you are about to draw dilemmas,
  // draw one extra dilemma and spend one extra in total cost on dilemmas."
  const snag = () => real('snag', 'Surprise Snag');

  it('is an optional offer from the hand; its use discards it and the top three, and adds one to the draw and the spend', () => {
    const started = start(initialGameState(table(team(), { hand: [snag()] })), 2);
    const offer = offerNamed(started, 'Surprise Snag');
    expect(offer?.event).toMatchObject(at2a);
    expect(offer?.row.may).toBe(true);
    const used = use(started, 'Surprise Snag');
    expect(used.table.attempt).toMatchObject({ draw: 3, spend: 3 });
    expect(used.table.discard.map((c) => c.id).sort()).toEqual(['k1', 'k2', 'k3', 'snag']);
    expect(used.table.drawDeck.map((c) => c.id)).toEqual(['k4']);
    expect(logEntryText(used.log.at(-1)!)).toContain('from the top of the draw deck');
  });

  it('is not offered with fewer than three cards in the deck, nor in a bot game, where it would be the bot’s', () => {
    expect(
      offerNamed(start(initialGameState(table(team(), { hand: [snag()], drawDeck: DECK.slice(0, 2) })), 2), 'Surprise Snag'),
    ).toBeUndefined();
    const bot = initialGameState(table(team(), { hand: [snag()], opponent: 'bot' }));
    expect(botStartSplits(bot, { type: 'startAttempt', missionIndex: 0, personnel: 2, subtract: 0, botDraw: 2, botSpend: 2 })).toBe(false);
  });

  it('quotes its play requirement (#2645): the rule check warns on a play with fewer than three cards in the deck', () => {
    expect(cardDefinitionOf('Surprise Snag')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'trigger']);
    expect(cardDefinitionOf('Surprise Snag')?.abilities[0].clause).toBe(
      'To play this interrupt, you must discard the top three cards of your deck.',
    );
    const warningsWith = (deck: CardInstance[]) => {
      const t = table(team(), { hand: [snag()], drawDeck: deck });
      return ruleWarningsOf(t, t.hand[0], 'core', true).filter((w) => w.rule === 'playRequirement');
    };
    expect(warningsWith(DECK.slice(0, 3))).toEqual([]);
    expect(warningsWith(DECK.slice(0, 2))).toEqual([
      { rule: 'playRequirement', title: 'Surprise Snag', condition: 'your deck must hold three cards to discard' },
    ]);
  });
});

describe("I Don't Like to Lose (#2152)", () => {
  // "When you are about to draw dilemmas, you may discard a card from hand to subtract up to three dilemmas from the
  // number of dilemmas you may draw and add that same number to the total cost you may spend on dilemmas."
  const lose = () => real('lose', "I Don't Like to Lose");

  it('moves up to three from the draw to the spend, capped at the draw', () => {
    const started = start(initialGameState(table(team(), { hand: [filler('h1')], core: [lose()] })), 2);
    expect(offerNamed(started, "I Don't Like to Lose")?.event).toMatchObject(at2a);
    const paid = use(started, "I Don't Like to Lose", { ids: ['h1'] });
    expect(paid.table.attempt).toMatchObject({ draw: 2, spend: 2 });
    const moved = send(paid, { type: 'effectStep', count: 3 } as GameAction);
    expect(moved.table.attempt).toMatchObject({ draw: 0, spend: 4 });
    const one = send(paid, { type: 'effectStep', count: 1 } as GameAction);
    expect(one.table.attempt).toMatchObject({ draw: 1, spend: 3 });
    // The log line of #2152 stays: the draw caps the move at two.
    expect(logEntryText(moved.log.at(-1)!)).toBe("I Don't Like to Lose: discarded Filler h1, then draw −2, spend +2");
  });

  it('is a change of the draw, the pick, and a change of the spend by what the draw lost, no step of its own (#2333)', () => {
    const offer = offerNamed(start(initialGameState(table(team(), { hand: [filler('h1')], core: [lose()] })), 2), "I Don't Like to Lose");
    expect(offer?.row.steps).toEqual([
      { kind: 'changeDraw', n: -3, upTo: true },
      { kind: 'changeSpend', n: 1, perDrawLost: true },
    ]);
  });
});

describe('Temporal Delineation (#2152)', () => {
  // "When you are about to draw dilemmas, shuffle your dilemma pile. If you command a [Fut] or [Pa] personnel, you may
  // also spend one extra in total cost on dilemmas."
  const delineation = () => real('td', 'Temporal Delineation');

  it('is an optional offer from the hand; its use plays it and shuffles the dilemma pile', () => {
    const started = start(initialGameState(table(team(), { hand: [delineation()] })), 2);
    const offer = offerNamed(started, 'Temporal Delineation');
    expect(offer?.event).toMatchObject(at2a);
    expect(offer?.row.may).toBe(true);
    const order = ['d5', 'd4', 'd3', 'd2', 'd1'];
    const used = gameReducer(started, { type: 'useTrigger', target: offer!.target, order });
    expect(used.table.dilemmaPile.map((c) => c.id)).toEqual(order);
    // Played, not discarded as a cost (#2520): it resolves in the resolving zone while its stage stands.
    expect(used.table.resolving.map((c) => c.id)).toEqual(['td']);
    expect(used.table.discard).toEqual([]);
    expect(logEntryText(used.log.at(-1)!)).toContain('shuffled the dilemma pile');
    // The page's action gets an order of the same cards.
    const chosen = withShuffleOrders(started.table, { type: 'useTrigger', target: offer!.target }, started.log);
    expect(chosen.type === 'useTrigger' && [...(chosen.order ?? [])].sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
    // With no [Fut] or [Pa] personnel the extra spend is refused, and Done ends it.
    expect(send(used, { type: 'effectStep' } as GameAction)).toBe(used);
    const done = send(used, { type: 'effectSkip' } as GameAction);
    expect(done.table.attempt?.spend).toBe(2);
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['td']);
  });

  it('with a [Pa] personnel commanded, the player may spend one extra', () => {
    const started = start(initialGameState(table([...team(), person('p', 'Pia', '[Pa]')], { hand: [delineation()] })), 3);
    const used = use(started, 'Temporal Delineation');
    expect(send(used, { type: 'effectStep' } as GameAction).table.attempt).toMatchObject({ draw: 3, spend: 4 });
  });
});

describe('Not Easily Avoided (#2152)', () => {
  // "When you are about to draw dilemmas, you may discard two cards (or an equipment) from hand to search your dilemma
  // pile, choose a dilemma, and place it aside. Then shuffle and replace your dilemma pile and place that dilemma on top
  // of your dilemma pile."
  const avoided = () => real('nea', 'Not Easily Avoided');

  it('discards two cards to put the chosen dilemma on top of the shuffled pile', () => {
    const started = start(initialGameState(table(team(), { hand: [filler('h1'), filler('h2')], core: [avoided()] })), 2);
    expect(offerNamed(started, 'Not Easily Avoided')?.event).toMatchObject(at2a);
    const paid = use(started, 'Not Easily Avoided', { ids: ['h1', 'h2'], option: 0 });
    expect(paid.table.discard.map((c) => c.id)).toEqual(['h1', 'h2']);
    const searched = send(paid, { type: 'effectStep', ids: ['d4'] } as GameAction);
    expect(searched.table.dilemmaPile[0].id).toBe('d4');
    expect(searched.table.dilemmaPile.map((c) => c.id).sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
    expect(logEntryText(searched.log.at(-1)!)).toContain('placed Snare d4 on top');
  });

  it('gives the same pile after undo and redo, and after a reload of the save (#2308)', () => {
    const started = start(initialGameState(table(team(), { hand: [filler('h1'), filler('h2')], core: [avoided()] })), 2);
    const searched = send(use(started, 'Not Easily Avoided', { ids: ['h1', 'h2'], option: 0 }), {
      type: 'effectStep',
      ids: ['d4'],
    } as GameAction);
    const pile = (game: { table: TableState }) => game.table.dilemmaPile.map((c) => c.id);
    const redone = gameReducer(gameReducer(searched, { type: 'undo' }), { type: 'redo' });
    expect(pile(redone)).toEqual(pile(searched));
    const cards = [FAR, avoided(), filler('h1'), filler('h2'), ...team(), ...PILE, ...DECK];
    const deck: DeckList = Object.fromEntries(cards.map((c) => [c.id, { count: 1, row: c.card }]));
    const restored = fromSavedGame(
      JSON.stringify(toSavedGame(searched.table, deck, 'builder', undefined, undefined, searched.log)),
      deck,
      toSavedHistory(searched, deck),
    )!;
    expect(pile(restored)).toEqual(pile(searched));
    expect(logEntryText(restored.log.at(-1)!)).toBe(logEntryText(searched.log.at(-1)!));
    const undone = gameReducer({ table: restored.table, log: restored.log, undo: restored.undo, redo: restored.redo }, { type: 'undo' });
    expect(pile(gameReducer(undone, { type: 'redo' }))).toEqual(pile(searched));
  });

  it('or an equipment; with neither in hand it is not offered', () => {
    const started = start(initialGameState(table(team(), { hand: [gear('g1')], core: [avoided()] })), 2);
    expect(use(started, 'Not Easily Avoided', { ids: ['g1'], option: 1 }).table.discard.map((c) => c.id)).toEqual(['g1']);
    expect(use(started, 'Not Easily Avoided', { ids: ['g1'], option: 0 })).toBe(started);
    expect(
      offerNamed(start(initialGameState(table(team(), { hand: [filler('h1')], core: [avoided()] })), 2), 'Not Easily Avoided'),
    ).toBeUndefined();
  });
});
