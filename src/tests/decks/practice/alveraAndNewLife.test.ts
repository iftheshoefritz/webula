// Issue #2560 (part 1 of #2475): two events of the core at step 1.b of the attempt, "When . . . begins a mission
// attempt" (Rulebook v4, Glossary › attempting missions, p. 16).
// - Alvera Tree Ritual: "When a personnel begins a mission attempt, you may have each player shuffle his or her
//   dilemma pile." The table's one dilemma pile is shuffled; in a bot game the bot's Start splits, so the shuffle comes
//   before the bot draws.
// - New Life: "When a player attempts a mission with six or more personnel, he or she draws a card. Then, you draw a
//   card." The player draws both.
// The two events are the published cards; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import {
  drawFromDilemmaPile,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableAction,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { botDrawWaiting, botStartSplits, pendingTriggersOf } from '../../../app/decks/practice/triggers';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const ALVERA = card('alv', {
  type: 'event',
  name: 'alvera tree ritual',
  originalName: 'Alvera Tree Ritual',
  gametext: 'Plays in your core. When a personnel begins a mission attempt, you may have each player shuffle his or her dilemma pile.',
});
const NEW_LIFE = card('nl', {
  type: 'event',
  name: 'new life',
  originalName: 'New Life',
  gametext:
    'To play this event, you must command three [TNG] personnel. Plays in your core. When a player attempts a mission with six or more personnel, he or she draws a card. Then, you draw a card.',
});
const person = (id: string) =>
  card(id, { type: 'personnel', name: `invented ${id}`, originalName: `Invented ${id}`, affiliation: 'federation', skills: 'Diplomacy' });
const team = (n: number) => Array.from({ length: n }, (_, i) => person(`p${i}`));
const MISSION = card('far', {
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
    gametext: 'Randomly select a personnel to be stopped.',
  });

function table(core: CardInstance[], awayTeam: CardInstance[], bot = false): TableState {
  return {
    ...initialTableState,
    ...(bot ? { opponent: 'bot' as const } : {}),
    core,
    drawDeck: ['c1', 'c2', 'c3'].map((id) => ({ ...card(id, { type: 'event', name: id, originalName: id }), face: 'down' as const })),
    dilemmaPile: ['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => ({ ...dilemma(id), face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? MISSION : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const start = (game: GameState, personnel: number) => send(game, { type: 'startAttempt', missionIndex: 0, personnel, subtract: 0 });
const offerNamed = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name === name);

describe('Alvera Tree Ritual (#2560)', () => {
  it('offers the shuffle of the dilemma pile at the start of an attempt; skipping it leaves the pile', () => {
    const started = start(initialGameState(table([ALVERA], team(2))), 2);
    const offer = offerNamed(started, 'Alvera Tree Ritual');
    expect(offer?.event.kind).toBe('attemptStarted');
    const used = send(started, { type: 'useTrigger', target: offer!.target });
    expect(offerNamed(used, 'Alvera Tree Ritual')).toBeUndefined();
    expect(used.table.dilemmaPile.map((c) => c.id).sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
    const events = gameEventsOf(used.log.at(-1)!, used.table, used.log.at(-2));
    expect(events.some((e) => e.kind === 'shuffled' && e.pile === 'dilemmaPile')).toBe(true);
    const skipped = send(started, { type: 'skipTrigger', target: offer!.target } as GameAction);
    expect(offerNamed(skipped, 'Alvera Tree Ritual')).toBeUndefined();
    expect(skipped.table.dilemmaPile.map((c) => c.id)).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
  });

  it("splits the bot's Start, and the bot draws only after the offer is used or skipped", () => {
    const begin: Extract<TableAction, { type: 'startAttempt' }> = {
      type: 'startAttempt',
      missionIndex: 0,
      personnel: 2,
      subtract: 0,
      botDraw: 3,
      botSpend: 4,
    };
    const game = initialGameState(table([ALVERA], team(2), true));
    expect(botStartSplits(game, begin)).toBe(true);
    // With the event out of the core, nothing splits it.
    expect(botStartSplits(initialGameState(table([], team(2), true)), begin)).toBe(false);
    const started = send(game, { ...begin, botSplit: true });
    expect(botDrawWaiting(started)).toBe(false);
    const skipped = send(started, { type: 'skipTrigger', target: offerNamed(started, 'Alvera Tree Ritual')!.target } as GameAction);
    expect(botDrawWaiting(skipped)).toBe(true);
    const { drawn, pile } = drawFromDilemmaPile(skipped.table.dilemmaPile, skipped.table.attempt!.draw);
    const drew = send(skipped, {
      type: 'botDrawDilemmas',
      pile,
      drawn: drawn.map((c) => c.id),
      stack: drawn.map((c) => c.id),
      random: false,
    });
    expect(drew.table.attempt).toMatchObject({ phase: 'face', drawn: 3 });
  });
});

describe('New Life (#2560)', () => {
  it('draws two cards when six personnel attempt, and is not offered with five', () => {
    expect(offerNamed(start(initialGameState(table([NEW_LIFE], team(5))), 5), 'New Life')).toBeUndefined();
    const started = start(initialGameState(table([NEW_LIFE], team(6))), 6);
    const offer = offerNamed(started, 'New Life');
    expect(offer?.event.kind).toBe('attemptStarted');
    const used = send(started, { type: 'useTrigger', target: offer!.target });
    expect(used.table.hand.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(used.table.drawDeck.map((c) => c.id)).toEqual(['c3']);
  });
});
