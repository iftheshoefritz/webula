// Issue #2457: Annexation Drone's and Pemberton's "When you lose command of this personnel, remove it from the game.", and
// Pemberton's "When you play this personnel, you may lose 5 points to score 5 points.". Rulebook v4, Play and Draw Cards ›
// Important Game Terms, p. 9: "It is possible for an opponent to take command of one of your cards during a game.";
// Glossary › stopped, p. 19: "When your card is stopped, you do not "lose command" of that card."; Glossary › remove
// from the game, p. 19: "do not place it in any discard pile. Instead, separate it from all other cards in the game.";
// Glossary › lose points, p. 17: "If the cost … requires the player to lose points and that player does not have any
// points, that card cannot be played".
import { BOT_REVEAL_FIXTURES, botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { type GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { commanderOf } from '../../../app/decks/practice/playRules';
import { type CardInstance, initialTableState, MISSION_SLOTS, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { playConditionOf, playModelOf } from '../../../lib/playModels';
import { scoreAtLeast } from '../../../lib/tableView';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DRONE = 'Annexation Drone';
const PEMBERTON = 'Pemberton';
const FIXTURE = 'bot-space-seed-drone';

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const run = (s: GameState, ...actions: Parameters<typeof withShuffleOrders>[1][]) =>
  actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const offersOf = (s: GameState, name: string) => pendingTriggersOf(s).filter((o) => o.name === name);

// Space Seed resolved on the fixture's attempt, which takes command of the Drone and Jessel.
const resolved = (): GameState => {
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { hand: [rowNamed(DRONE)] });
  const top = table.dilemmaStack[0];
  const r = botResolveOf(table);
  if (!r.resolvable) throw new Error(r.reason);
  return gameReducer(initialGameState(table), {
    type: 'resolveDilemma',
    dilemmaId: top.id,
    dilemma: 'Space Seed',
    changes: r.changes,
    notes: r.notes,
    move: r.move,
  });
};
const droneOf = (t: TableState): CardInstance | undefined =>
  [...t.missions.flatMap((m) => m.awayTeam), ...(t.botCommanded ?? []), ...t.discard].find((c) => c.card?.originalName === DRONE);

describe('the trigger rows (#2457)', () => {
  it.each([
    [DRONE, 'When you lose command of this personnel, remove it from the game.'],
    [PEMBERTON, 'When you lose command of this personnel, remove him from the game.'],
  ])('%s: a mandatory row of its own commandLost that removes it from the game', (name, text) => {
    expect(triggerRowsOf(name).find((r) => r.text === text)).toMatchObject({
      source: 'self',
      may: false,
      event: { kind: 'commandLost', self: true },
      steps: [{ kind: 'removeFromGame', of: { kind: 'sourceCard' } }],
    });
  });
});

describe('?fixture=bot-space-seed-drone (#2457)', () => {
  it('puts the Drone in the away team of Space Seed at Moab IV, with one other unstopped', () => {
    expect(BOT_REVEAL_FIXTURES[FIXTURE]).toMatchObject({ title: 'Space Seed', awayTeamSlot: 0, joinsAwayTeam: DRONE });
    const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { hand: [rowNamed(DRONE)] });
    const unstopped = table.missions[0].awayTeam.filter((c) => !c.stopped).map((c) => c.card.originalName);
    expect(unstopped.sort()).toEqual([DRONE, 'Jessel Housekeeper'].sort());
  });

  it('Resolve takes command of the Drone and offers its mandatory removal; its use removes it from the game', () => {
    const game = resolved();
    const drone = droneOf(game.table)!;
    expect((game.table.botCommanded ?? []).map((c) => c.id)).toContain(drone.id);
    const offers = offersOf(game, DRONE);
    expect(offers).toHaveLength(1);
    expect(offers[0].row.may).toBe(false);

    const used = run(game, { type: 'useTrigger', target: offers[0].target });
    expect((used.table.botCommanded ?? []).some((c) => c.id === drone.id)).toBe(false);
    expect(used.table.discard.find((c) => c.id === drone.id)?.removedFromGame).toBe(true);
    expect(commanderOf(used.table, drone.id)).toBeNull();
    expect(offersOf(used, DRONE)).toEqual([]);
    const entry = used.log[used.log.length - 1];
    expect(logEntryText(entry)).toMatch(/removed Annexation Drone from the game/);
    expect(gameEventsOf(entry, used.table).filter((e) => e.kind === 'removedFromGame')).toMatchObject([
      { from: 'sourceCard', cards: [{ id: drone.id, name: DRONE }] },
    ]);
  });
});

describe('only a loss of command offers the removal (#2457)', () => {
  const person = (id: string, name: string): CardInstance => ({
    id,
    card: { collectorsinfo: id, imagefile: id, type: 'personnel', name: name.toLowerCase(), originalName: name } as CardInstance['card'],
    face: 'up',
  });
  const missions = Array.from({ length: MISSION_SLOTS }, () => ({ mission: null, ships: [], awayTeam: [], underMission: [] }));
  const at = (card: CardInstance, place: 'botCommanded' | 'discard' | 'botBrig' | 'awayTeam'): TableState =>
    place === 'awayTeam'
      ? { ...initialTableState, missions: missions.map((m, i) => (i === 0 ? { ...m, awayTeam: [{ ...card, stopped: true }] } : m)) }
      : { ...initialTableState, missions, [place]: [card] };
  const entryOf = (op: string, name: string) =>
    ({
      turn: 1,
      kind: 'dilemmaResolved',
      dilemma: 'Invented Dilemma',
      dilemmaId: 'd1',
      ops: [{ op, cards: [name] }],
    }) as unknown as RecordEntry;
  const withEntry = (t: TableState, op: string, name: string): GameState => ({ ...initialGameState(t), log: [entryOf(op, name)] });

  it.each([DRONE, PEMBERTON])('%s: a take of command offers it, and its use removes the card', (name) => {
    const s = withEntry(at(person('p', name), 'botCommanded'), 'takeCommand', name);
    const [offer] = offersOf(s, name);
    expect(offer.row.may).toBe(false);
    const used = run(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.botCommanded ?? []).toEqual([]);
    expect(used.table.discard).toMatchObject([{ id: 'p', removedFromGame: true }]);
    expect(commanderOf(used.table, 'p')).toBeNull();
    expect(logEntryText(used.log[used.log.length - 1])).toMatch(new RegExp(`removed ${name} from the game`));
  });

  it.each([
    [DRONE, 'stop', 'awayTeam'],
    [DRONE, 'kill', 'discard'],
    [DRONE, 'brig', 'botBrig'],
    [PEMBERTON, 'stop', 'awayTeam'],
    [PEMBERTON, 'kill', 'discard'],
    [PEMBERTON, 'brig', 'botBrig'],
  ] as const)('%s: a %s offers nothing', (name, op, place) => {
    const s = withEntry(at(person('p', name), place), op, name);
    expect(offersOf(s, name)).toEqual([]);
    if (op === 'kill') expect(s.table.discard[0].removedFromGame).toBeUndefined();
  });
});

describe("Pemberton's play (#2457)", () => {
  const pemberton: CardInstance = {
    id: 'pem',
    card: {
      collectorsinfo: 'pem',
      imagefile: 'pem',
      type: 'personnel',
      name: 'pemberton',
      originalName: PEMBERTON,
      cost: '3',
      affiliation: 'federation',
    } as CardInstance['card'],
    face: 'up',
  };
  const table = (score: number): TableState => ({
    ...initialTableState,
    score,
    // The second card keeps the hand from being empty: an empty hand ends any pending effect, a "may" or not.
    hand: [pemberton, { ...pemberton, id: 'other' }],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: {
        id: `m${i}`,
        face: 'up',
        card: {
          collectorsinfo: `m${i}`,
          imagefile: `m${i}`,
          type: 'mission',
          name: `mission ${i}`,
          originalName: `Mission ${i}`,
          missiontype: i === 4 ? 'h' : 'p',
          skills: '',
          quadrant: 'a',
        } as CardInstance['card'],
      },
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  });
  const played = (score: number) =>
    run(initialGameState(table(score)), { type: 'move', id: 'pem', to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
  const useAll = (s: GameState): GameState => {
    let game = s;
    for (let i = 0; i < 4 && pendingPlayEffectOf(game); i++) game = run(game, { type: 'effectStep' });
    return game;
  };

  it('is an optional play row of lose 5, score 5, on a score of 1 or more', () => {
    expect(playModelOf(PEMBERTON)).toMatchObject({
      steps: [
        { kind: 'score', points: -5 },
        { kind: 'score', points: 5 },
      ],
    });
    const model = playModelOf(PEMBERTON)!;
    expect(playConditionOf(model, { missions: [], score: 0 })?.status).toBe('notMet');
    expect(playConditionOf(model, { missions: [], score: 1 })?.status).toBe('met');
  });

  it('is not met at 0 points', () => {
    expect(pendingPlayEffectOf(played(0))?.condition?.status).toBe('notMet');
  });

  it.each([
    [3, 5],
    [5, 5],
    [12, 12],
  ])('at %i points, its use leaves %i', (score, after) => {
    const s = played(score);
    expect(pendingPlayEffectOf(s)?.condition?.status).toBe('met');
    expect(useAll(s).table.score).toBe(after);
  });

  it('a skip leaves the score as it was', () => {
    const skipped = run(played(3), { type: 'effectSkip' });
    expect(pendingPlayEffectOf(skipped)).toBeNull();
    expect(skipped.table.score).toBe(3);
  });
});

describe('scoreAtLeast on a source (#2457)', () => {
  const facts = { commanded: [], core: [], hand: [], missions: [] };
  it('holds on a cost-facts source that knows the score, and never on one that does not', () => {
    expect(scoreAtLeast(1).holds(costFactsSource({ ...facts, score: 1 }))).toBe(true);
    expect(scoreAtLeast(1).holds(costFactsSource({ ...facts, score: 0 }))).toBe(false);
    expect(scoreAtLeast(0).holds(costFactsSource(facts))).toBe(false);
  });
});
