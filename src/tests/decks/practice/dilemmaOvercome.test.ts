import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { timingOf } from '../../../app/decks/practice/timing';
import { cardDisplayName } from '../../../lib/cardCount';
import { eventMissionIndex, eventSubjects, STEP_OF_EVENT, type GameEvent, type GameEventOf } from '../../../lib/triggers';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2168 (part A of #2087): the overcoming of a dilemma is a step of the timing sequences, `dilemma.overcome`, with
// its event, `dilemmaOvercome`. "4. Overcoming Dilemmas a. After all dilemma actions are processed, if the Active Player
// has not been instructed to place it somewhere, it is overcome." (Rulebook v4, Glossary › attempting missions, p. 16).
// The solo tables use invented cards; the bot tables are the fixtures of the page.

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: type === 'mission' ? 'up' : 'down',
});
const person = (id: string) => ({
  ...card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy' }),
  face: 'up' as const,
});

function soloTable(): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    dilemmaPile: ['pit', 'wall', 'maze'].map((id) => card(id, 'dilemma', { dilemmatype: 'p' })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('rock', 'mission', { missiontype: 'p', quadrant: 'a' }) : null,
      ships: [],
      awayTeam: i === 0 ? [person('ann')] : [],
      underMission: [],
    })),
  };
}

const under0 = { zone: 'missionPile' as const, missionIndex: 0, pile: 'underMission' as const };

function run(state: GameState, actions: GameAction[]): GameState {
  return actions.reduce((s, a) => gameReducer(s, a), state);
}

// A solo attempt at the rock with the three dilemmas in the stack, in the facing.
function soloFacing(): GameState {
  return run(initialGameState(soloTable()), [
    { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
    ...['pit', 'wall', 'maze'].flatMap((id): GameAction[] => [
      { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
      { type: 'move', id, to: 'dilemmaStack' },
    ]),
    { type: 'setAttemptPhase', phase: 'face' },
  ]);
}

const lastEvents = (game: GameState): GameEvent[] => gameEventsOf(game.log[game.log.length - 1], game.table, game.log[game.log.length - 2]);
const overcomes = (game: GameState) => lastEvents(game).filter((e): e is GameEventOf<'dilemmaOvercome'> => e.kind === 'dilemmaOvercome');

describe('the dilemmaOvercome event (#2168)', () => {
  it('is at step dilemma.overcome, about the dilemma at its mission', () => {
    const event: GameEvent = { kind: 'dilemmaOvercome', dilemma: { id: 'pit', name: 'pit' }, missionIndex: 2, how: 'faced' };
    expect(STEP_OF_EVENT.dilemmaOvercome).toBe('dilemma.overcome');
    expect(eventSubjects(event)).toEqual([{ id: 'pit', name: 'pit' }]);
    expect(eventMissionIndex(event)).toBe(2);
  });
});

describe("a solo game's overcome by hand (#2168)", () => {
  it('gives one dilemmaOvercome when the faced dilemma moves from the stack beneath the attempted mission (4.a)', () => {
    const facing = run(soloFacing(), [{ type: 'flip', id: 'pit' }]);
    const game = gameReducer(facing, { type: 'move', id: 'pit', to: under0 });
    expect(overcomes(game)).toEqual([
      { kind: 'dilemmaOvercome', dilemma: { id: 'pit', name: 'pit' }, missionIndex: 0, how: 'faced', step: 'dilemma.overcome' },
    ]);
    expect(timingOf(game.log, game.table).step).toBe('dilemma.overcome');
  });

  it('gives none for a dilemma placed somewhere else, or for the same move outside the facing', () => {
    const facing = run(soloFacing(), [{ type: 'flip', id: 'pit' }]);
    expect(overcomes(gameReducer(facing, { type: 'move', id: 'pit', to: 'core' }))).toEqual([]);
    expect(overcomes(gameReducer(facing, { type: 'move', id: 'pit', to: 'dilemmaPile', position: 'bottom' }))).toEqual([]);

    // No attempt: a dilemma moved by hand from the pile beneath the mission is a fix of the table.
    const table = soloTable();
    const fix = gameReducer(initialGameState(table), { type: 'move', id: 'pit', to: under0 });
    expect(overcomes(fix)).toEqual([]);
  });

  it('gives one event per dilemma when Attempt done moves the rest of the stack beneath the mission (p. 12)', () => {
    // "If all the personnel you have attempting a mission are killed, stopped, or otherwise removed … the remaining
    // dilemmas in your opponent's dilemma stack are overcome" (2. Execute Orders › Facing Dilemmas, p. 12).
    const facing = run(soloFacing(), [
      { type: 'flip', id: 'pit' },
      { type: 'move', id: 'pit', to: under0 },
    ]);
    const game = gameReducer(facing, { type: 'endAttempt' });
    expect(overcomes(game).map((e) => [e.dilemma.id, e.missionIndex, e.how])).toEqual([
      ['wall', 0, 'noOneLeft'],
      ['maze', 0, 'noOneLeft'],
    ]);
    // An Attempt done with an empty stack overcomes nothing.
    const empty = run(facing, [
      { type: 'flip', id: 'wall' },
      { type: 'move', id: 'wall', to: under0 },
      { type: 'flip', id: 'maze' },
      { type: 'move', id: 'maze', to: under0 },
      { type: 'endAttempt' },
    ]);
    expect(overcomes(empty)).toEqual([]);
  });
});

describe("the bot's Resolve (#2168)", () => {
  it('gives one dilemmaOvercome after the Resolve once the dilemma is beneath the mission (4.a)', () => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-noeffect');
    const top = table.dilemmaStack[0];
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    const game = gameReducer(initialGameState(table), {
      type: 'resolveDilemma',
      dilemmaId: top.id,
      dilemma: 'Conflict of Interests',
      changes: r.changes,
      notes: r.notes,
      move: r.move,
    });
    const missionIndex = table.attempt!.missionIndex;
    expect(
      lastEvents(game)
        .filter((e) => !e.kind.startsWith('segment'))
        .map((e) => e.kind),
    ).toEqual(['dilemmaResolved', 'dilemmaOvercome']);
    expect(overcomes(game)).toEqual([
      {
        kind: 'dilemmaOvercome',
        dilemma: { id: top.id, name: 'Conflict of Interests' },
        missionIndex,
        how: 'faced',
        step: 'dilemma.overcome',
      },
    ]);
  });

  it('carries the personnel its ops killed and stopped', () => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-noeffect');
    const top = table.dilemmaStack[0];
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    const crew = table.missions[table.attempt!.missionIndex].ships
      .find((s) => s.id === table.attempt!.shipId)!
      .crew!.filter((c) => c.card.type === 'personnel');
    const game = gameReducer(initialGameState(table), {
      type: 'resolveDilemma',
      dilemmaId: top.id,
      dilemma: 'Conflict of Interests',
      changes: [
        { op: 'kill', ids: [crew[0].id] },
        { op: 'stop', ids: [crew[1].id] },
      ],
      move: r.move,
    });
    expect(overcomes(game)).toMatchObject([
      { how: 'faced', killed: [cardDisplayName(crew[0].card)], stopped: [cardDisplayName(crew[1].card)] },
    ]);
  });

  it('gives none for a dilemma the Resolve places in the core or returns to the pile', () => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-noeffect');
    const top = table.dilemmaStack[0];
    for (const move of [{ to: 'core' as const }, { to: 'dilemmaPile' as const, position: 'bottom' as const }]) {
      const game = gameReducer(initialGameState(table), {
        type: 'resolveDilemma',
        dilemmaId: top.id,
        dilemma: 'Conflict of Interests',
        changes: [],
        move,
      });
      expect(overcomes(game)).toEqual([]);
      expect(
        lastEvents(game)
          .filter((e) => !e.kind.startsWith('segment'))
          .map((e) => e.kind),
      ).toEqual(['dilemmaResolved']);
    }
  });

  it('gives one event per dilemma overcome over the spend, the first and each after it (p. 12)', () => {
    // "… that dilemma is overcome, along with any remaining dilemmas" (2. Execute Orders › Facing Dilemmas, p. 12).
    const { table } = dealRevealFixtureWithDeck('bot-resolve-overcome');
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    const stack = table.dilemmaStack;
    const game = gameReducer(initialGameState(table), {
      type: 'resolveDilemma',
      dilemmaId: stack[0].id,
      dilemma: cardDisplayName(stack[0].card),
      changes: r.changes,
      move: r.move,
      overcome: r.overcome,
      restUnder: r.restUnder,
    });
    expect(overcomes(game).map((e) => [e.dilemma.id, e.missionIndex, e.how])).toEqual(stack.map((c) => [c.id, 2, 'overCost']));
  });

  it('gives none while the Resolve is in progress', () => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-noeffect');
    const top = table.dilemmaStack[0];
    const game = gameReducer(initialGameState(table), {
      type: 'resolveDilemma',
      dilemmaId: top.id,
      dilemma: 'Conflict of Interests',
      changes: [],
      actions: [],
      total: 1,
    });
    expect(overcomes(game)).toEqual([]);
  });
});
