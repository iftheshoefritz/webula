import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { abilityUsesThisGame } from '../../../app/decks/practice/game/record/facts';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import {
  drawFromDilemmaPile,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableAction,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { timingOf } from '../../../app/decks/practice/timing';
import {
  aboutToDrawTriggersOf,
  botDrawWaiting,
  botStartSplits,
  pendingTriggersOf,
  triggerWindowOf,
} from '../../../app/decks/practice/triggers';
import type { DeckList } from '../../../types';

// Issue #2151 (part A of #2086): step 2.a of a mission attempt, "about to draw dilemmas", and the bot's Start split.
// "2. Draw Dilemmas a. "When . . . about to draw dilemmas" triggers process. b. Opponent draws dilemmas from his or
// her dilemma pile equal to the number announced (plus or minus any modifiers, minimum 0)." (Rulebook v4, Glossary ›
// attempting missions, p. 16). The cards are invented: a 2.a row whose effect is `changeDraw(-1)`, and a 1.b row,
// "1. … b. "When . . . begins a mission attempt" triggers process", which comes first.

const ADJUTANT = 'Invented Adjutant';
const MEDIATOR = 'Invented Mediator';
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  const { triggerRow } = jest.requireActual('../../../lib/triggers/model');
  const steps = jest.requireActual('../../../lib/effectSteps');
  const adjutant = {
    ...triggerRow(
      'When an opponent is about to draw dilemmas, if this personnel is attempting a mission, you may subtract one from the number he or she can draw.',
      'table',
      { kind: 'aboutToDrawDilemmas', self: true },
      [steps.changeDraw(-1)],
      { may: true },
    ),
    title: 'Invented Adjutant',
  };
  const mediator = {
    ...triggerRow(
      'When your personnel begin a mission attempt, you may add one to the total cost.',
      'table',
      { kind: 'attemptStarted' },
      [steps.changeSpend(1)],
      {
        may: true,
      },
    ),
    title: 'Invented Mediator',
  };
  const of = (name: string) =>
    name.toLowerCase().startsWith('invented adjutant')
      ? [adjutant]
      : name.toLowerCase().startsWith('invented mediator')
        ? [mediator]
        : actual.triggerRowsOf(name);
  const extra = (kind: string) => (kind === 'aboutToDrawDilemmas' ? [adjutant] : kind === 'attemptStarted' ? [mediator] : []);
  return {
    ...actual,
    triggerRowsOf: of,
    triggerRowsAt: (event: { kind: string }) => [...actual.triggerRowsAt(event), ...extra(event.kind)],
    triggerRowsAtStep: (step: string, kind: string) => [...actual.triggerRowsAtStep(step, kind), ...extra(kind)],
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, name: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'federation', cost: '2', skills: 'Diplomacy' });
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

function table(awayTeam: CardInstance[], bot = false): TableState {
  return {
    ...initialTableState,
    ...(bot ? { opponent: 'bot' as const } : {}),
    dilemmaPile: PILE.map((c) => ({ ...c, face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? FAR : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]) => actions.reduce(send, game);
const start = (game: GameState, personnel: number, subtract = 0) =>
  send(game, { type: 'startAttempt', missionIndex: 0, personnel, subtract });
const offerNamed = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name === name);
const drawDilemma: GameAction = { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand', counted: true };

describe('step 2.a, "about to draw dilemmas", in a solo game (#2151)', () => {
  const team = () => [person('adj', ADJUTANT), person('b', 'Bea'), person('c', 'Cal')];

  it('offers a 2.a row after the start and before the first draw; its changeDraw(-1) lowers the draw, and the draw ends the window', () => {
    const started = start(initialGameState(table(team())), 3);
    const offer = offerNamed(started, ADJUTANT);
    expect(offer?.event).toMatchObject({
      kind: 'aboutToDrawDilemmas',
      missionIndex: 0,
      draw: 3,
      spend: 3,
      step: 'attempt.aboutToDrawDilemmas',
    });
    expect(offer?.event.kind === 'aboutToDrawDilemmas' && offer.event.personnel.map((c) => c.id)).toEqual(['adj', 'b', 'c']);
    expect(timingOf(started.log, started.table).step).toBe('attempt.aboutToDrawDilemmas');
    const used = send(started, { type: 'useTrigger', target: offer!.target });
    expect(used.table.attempt).toMatchObject({ draw: 2, spend: 3 });
    expect(offerNamed(used, ADJUTANT)).toBeUndefined();
    const drawn = send(started, drawDilemma);
    expect(drawn.table.attempt?.drawn).toBe(1);
    expect(aboutToDrawTriggersOf(drawn)).toEqual([]);
    expect(offerNamed(drawn, ADJUTANT)).toBeUndefined();
  });

  it('never takes the draw below 0 (2.b, "minimum 0")', () => {
    const started = start(initialGameState(table([person('adj', ADJUTANT)])), 1, 1);
    expect(started.table.attempt?.draw).toBe(0);
    const used = send(started, { type: 'useTrigger', target: offerNamed(started, ADJUTANT)!.target });
    expect(used.table.attempt?.draw).toBe(0);
  });

  it('waits for the 1.b offers of the same start', () => {
    const started = start(initialGameState(table([...team(), person('med', MEDIATOR)])), 4);
    expect(pendingTriggersOf(started).map((o) => o.name)).toContain(MEDIATOR);
    expect(offerNamed(started, ADJUTANT)).toBeUndefined();
    const skipped = send(started, { type: 'skipTrigger', target: offerNamed(started, MEDIATOR)!.target } as GameAction);
    expect(offerNamed(skipped, ADJUTANT)).toBeDefined();
  });

  it('is only the row of a personnel in the attempt', () => {
    expect(aboutToDrawTriggersOf(start(initialGameState(table([person('b', 'Bea')])), 1))).toEqual([]);
  });

  it('one undo takes back the response and its change; a reload restores the attempt waiting in the window', () => {
    const started = start(initialGameState(table(team())), 3);
    const used = send(started, { type: 'useTrigger', target: offerNamed(started, ADJUTANT)!.target });
    const undone = send(used, { type: 'undo' } as GameAction);
    expect(undone.table.attempt?.draw).toBe(3);
    expect(offerNamed(undone, ADJUTANT)).toBeDefined();
    const cards = [FAR, ...team(), ...PILE];
    const deck: DeckList = Object.fromEntries(cards.map((c) => [c.id, { count: 1, row: c.card }]));
    const restored = fromSavedGame(JSON.stringify(toSavedGame(started.table, deck, 'builder', undefined, undefined, started.log)), deck)!;
    expect(restored.table.attempt).toMatchObject({ phase: 'choose', drawn: 0, draw: 3 });
    expect(offerNamed({ table: restored.table, log: restored.log, undo: [], redo: [] }, ADJUTANT)).toBeDefined();
  });
});

describe("the bot's Start split (#2151)", () => {
  const begin = (ids: CardInstance[]): Extract<TableAction, { type: 'startAttempt' }> => ({
    type: 'startAttempt',
    missionIndex: 0,
    personnel: ids.length,
    subtract: 0,
    botDraw: 3,
    botSpend: 4,
  });
  // The page's bot draw from the attempt in progress, with every drawn dilemma in the stack.
  const botDraw = (game: GameState): GameAction => {
    const { drawn, pile } = drawFromDilemmaPile(game.table.dilemmaPile, game.table.attempt!.draw);
    return { type: 'botDrawDilemmas', pile, drawn: drawn.map((c) => c.id), stack: drawn.map((c) => c.id), random: false };
  };

  it('with no 2.a offer, the Start does not split', () => {
    const team = [person('b', 'Bea'), person('c', 'Cal')];
    expect(botStartSplits(initialGameState(table(team, true)), begin(team))).toBe(false);
  });

  it('with a 2.a offer, the start alone waits; the response lowers the draw the bot then makes', () => {
    const team = [person('adj', ADJUTANT), person('b', 'Bea'), person('c', 'Cal')];
    const game = initialGameState(table(team, true));
    expect(botStartSplits(game, begin(team))).toBe(true);
    const started = send(game, { ...begin(team), botSplit: true });
    expect(started.table.attempt).toMatchObject({ phase: 'choose', drawn: 0, draw: 3, spend: 4, botDraw: 3, botSpend: 4 });
    expect(started.log.at(-1)).toMatchObject({ kind: 'attemptStarted', bot: true });
    expect(botDrawWaiting(started)).toBe(false);
    const offer = triggerWindowOf(started)!.offers.find((o) => o.name === ADJUTANT)!;
    expect(offer.event).toMatchObject({ kind: 'aboutToDrawDilemmas', bot: true });
    const used = send(started, { type: 'useTrigger', target: offer.target });
    expect(used.table.attempt).toMatchObject({ draw: 2, spend: 4 });
    expect(botDrawWaiting(used)).toBe(true);
    const drew = send(used, botDraw(used));
    expect(drew.table.attempt).toMatchObject({ phase: 'face', drawn: 2, botStack: ['d1', 'd2'] });
    expect(drew.table.dilemmaPile.map((c) => c.id)).toEqual(['d3', 'd4', 'd5']);
    expect(drew.log.at(-1)).toMatchObject({ kind: 'botDrew', draw: 2, spend: 4, drew: 2, stacked: 2 });
    expect(logEntryText(drew.log.at(-1)!)).toBe('The bot drew 2 dilemmas at Far Rock (draw 2, spend 4) and put 2 in the stack');
    expect(botDrawWaiting(drew)).toBe(false);
    expect(offerNamed(drew, ADJUTANT)).toBeUndefined();
    // One undo takes the draw back, the next the response.
    expect(send(drew, { type: 'undo' } as GameAction).table.attempt).toMatchObject({ phase: 'choose', drawn: 0, draw: 2 });
    expect(run(drew, { type: 'undo' } as GameAction, { type: 'undo' } as GameAction).table.attempt?.draw).toBe(3);
  });

  it('refuses a bot draw outside a waiting bot attempt', () => {
    const team = [person('adj', ADJUTANT)];
    const solo = start(initialGameState(table(team)), 1);
    expect(send(solo, botDraw(solo))).toBe(solo);
  });

  it("counts a redraw of the split draw as a use of the bot's row, once a game (#2113)", () => {
    const entry = {
      kind: 'botDrew',
      mission: 'Far Rock',
      draw: 3,
      spend: 3,
      drew: 3,
      stacked: 2,
      redrew: 3,
      trigger: { title: 'Unexpected Difficulties', row: 0 },
      turn: 1,
      segment: 'orders',
    };
    expect(abilityUsesThisGame([entry as RecordEntry], { kind: 'botDeck', title: 'Unexpected Difficulties', index: 0 })).toBe(1);
  });
});
