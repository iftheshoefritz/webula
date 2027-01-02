import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { checkingRequirementsEventOf } from '../../../app/decks/practice/game/events/attemptEnd';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { spansOf, timingOf } from '../../../app/decks/practice/timing';
import { STEP_OF_EVENT, type GameEventKind } from '../../../lib/triggers';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2005: where the game is in the rulebook's timing sequences, derived from the log and the table. A game is
// driven through each step of the turn and of an attempt, and the step and the spans read after each action. The
// cards are invented.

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
const person = (id: string) => card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy' });
const planet = card('rock', 'mission', { missiontype: 'p', quadrant: 'a' });

function table(): TableState {
  return {
    ...initialTableState,
    segment: 'playAndDraw',
    drawDeck: Array.from({ length: 12 }, (_, i) => person(`deck-${i}`)),
    dilemmaPile: [card('pit', 'dilemma', { dilemmatype: 'p' }), card('wall', 'dilemma', { dilemmatype: 'p' })],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet : null,
      ships: [],
      awayTeam: i === 0 ? [{ ...person('ann'), face: 'up' }] : [],
      underMission: [],
    })),
  };
}

const steps: [string, GameAction][] = [
  ['Draw 7', { type: 'drawOpeningHand' }],
  ['a play', { type: 'move', id: 'deck-0', to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' }, cost: 1 }],
  ['a stop by hand', { type: 'setStopped', ids: ['deck-0'], stopped: true }],
  ['orders', { type: 'advanceSegment' }],
  ['the attempt', { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 }],
  // The whole draw of the choice, so the attempt is in step 2.c (#2657).
  ['a dilemma drawn', { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand', counted: true }],
  ['into the stack', { type: 'move', id: 'pit', to: 'dilemmaStack' }],
  ['facing dilemmas', { type: 'setAttemptPhase', phase: 'face' }],
  ['the reveal', { type: 'flip', id: 'pit' }],
  ['overcome by hand', { type: 'move', id: 'pit', to: { zone: 'missionPile', missionIndex: 0, pile: 'underMission' } }],
  ['the completion', { type: 'setMissionCompleted', missionIndex: 0, completed: true }],
  ['the end of the attempt', { type: 'endAttempt' }],
  ['the discard segment', { type: 'advanceSegment', endOfTurn: true }],
  ['the next turn', { type: 'nextTurn' }],
];

function play(): Record<string, GameState> {
  let state = initialGameState(table());
  const after: Record<string, GameState> = { start: state };
  for (const [name, action] of steps) {
    state = gameReducer(state, action);
    after[name] = state;
  }
  return after;
}

describe('timingOf (#2005)', () => {
  const after = play();
  const at = (name: string) => timingOf(after[name].log, after[name].table);

  it('reads the step of each action of a turn and an attempt', () => {
    const read = Object.keys(after).map((name) => [name, at(name).step, at(name).segment, at(name).turn]);
    expect(read).toEqual([
      ['start', null, 'playAndDraw', 1],
      ['Draw 7', 'cards.drawn', 'playAndDraw', 1],
      ['a play', 'play.played', 'playAndDraw', 1],
      ['a stop by hand', 'stopped', 'playAndDraw', 1],
      ['orders', 'segment.started', 'orders', 1],
      // Begun, with no dilemma drawn yet: step 2.a, "about to draw dilemmas" (#2151).
      ['the attempt', 'attempt.aboutToDrawDilemmas', 'orders', 1],
      ['a dilemma drawn', 'attempt.drawnDilemmas', 'orders', 1],
      // A move by hand and the end of the attempt are no step: the spans say where the attempt is.
      ['into the stack', null, 'orders', 1],
      // The move to facing is 2.d, so 2.e follows it (#2176).
      ['facing dilemmas', 'attempt.chosenDilemmas', 'orders', 1],
      ['the reveal', 'dilemma.revealed', 'orders', 1],
      // But the faced dilemma moved from the stack beneath the mission is overcome, 4.a (#2168).
      ['overcome by hand', 'dilemma.overcome', 'orders', 1],
      ['the completion', 'mission.completed', 'orders', 1],
      ['the end of the attempt', null, 'orders', 1],
      ['the discard segment', 'turn.end', 'discard', 1],
      ['the next turn', 'turn.start', 'playAndDraw', 2],
    ]);
  });

  it('reads the spans of the attempt, with their subjects', () => {
    const spans = (name: string) => at(name).spans;
    expect(spans('orders')).toEqual([]);
    expect(spans('the attempt')).toEqual([{ span: 'attemptingMission', missionIndex: 0, personnel: ['ann'] }]);
    expect(spans('facing dilemmas')).toEqual([{ span: 'attemptingMission', missionIndex: 0, personnel: ['ann'] }]);
    // 3.h: from the reveal "until the end of step 4.a".
    expect(spans('the reveal')).toEqual([
      { span: 'attemptingMission', missionIndex: 0, personnel: ['ann'] },
      { span: 'facingDilemma', missionIndex: 0, dilemmaId: 'pit' },
    ]);
    // 5: the stack is empty, "it is time to complete the mission".
    expect(spans('overcome by hand')).toEqual([
      { span: 'attemptingMission', missionIndex: 0, personnel: ['ann'] },
      { span: 'checkingRequirements', missionIndex: 0 },
    ]);
    expect(spans('the end of the attempt')).toEqual([]);
  });

  it('derives step 5.b while the checkingRequirements span holds and the mission is not completed (#2672)', () => {
    const checking = Object.keys(after).filter((name) => checkingRequirementsEventOf(after[name].table));
    const spanning = Object.keys(after).filter((name) => spansOf(after[name].table).some((s) => s.span === 'checkingRequirements'));
    expect(checking).toEqual(['overcome by hand']);
    // The span lasts to the end of the attempt; the completion ends the window of its responses.
    expect(spanning).toEqual(['overcome by hand', 'the completion']);
    expect(checkingRequirementsEventOf(after['overcome by hand'].table)).toMatchObject({
      kind: 'checkingRequirements',
      missionIndex: 0,
      personnel: [{ id: 'ann' }],
      step: 'attempt.checkingRequirements',
    });
  });

  it('counts only the unstopped personnel as attempting', () => {
    const t = after['the attempt'].table;
    const stopped = {
      ...t,
      missions: t.missions.map((s, i) => (i === 0 ? { ...s, awayTeam: s.awayTeam.map((c) => ({ ...c, stopped: true })) } : s)),
    };
    expect(spansOf(stopped)).toEqual([{ span: 'attemptingMission', missionIndex: 0, personnel: [] }]);
  });

  it("reads the bot's Resolve on ?fixture=bot-resolve-noeffect, facing its revealed dilemma first", () => {
    const { table: dealt } = dealRevealFixtureWithDeck('bot-resolve-noeffect');
    const top = dealt.dilemmaStack[0];
    expect(spansOf(dealt).map((s) => s.span)).toEqual(['attemptingMission', 'facingDilemma']);
    const r = botResolveOf(dealt);
    if (!r.resolvable) throw new Error('not resolvable');
    const game = gameReducer(initialGameState(dealt), {
      type: 'resolveDilemma',
      dilemmaId: top.id,
      dilemma: 'Conflict of Interests',
      changes: r.changes,
      notes: r.notes,
      move: r.move,
    });
    // 3.i done, then 4.a: the Resolve puts the dilemma beneath the mission, so it is overcome last (#2168).
    expect(game.log[game.log.length - 1].kind).toBe('dilemmaResolved');
    expect(timingOf(game.log, game.table).step).toBe('dilemma.overcome');
    expect(timingOf(game.log, game.table).spans.map((s) => s.span)).not.toContain('facingDilemma');
  });
});

describe('the step of each game event (#2005)', () => {
  it('tags every event of an entry with its step', () => {
    const after = play();
    const kinds = new Set<GameEventKind>();
    // Each entry with the table its action left.
    Object.values(after).forEach(({ log, table: t }) => {
      const i = log.length - 1;
      if (i < 0) return;
      const e: RecordEntry = log[i];
      gameEventsOf(e, t, log[i - 1]).forEach((event) => {
        expect([event.kind, event.step]).toEqual([event.kind, STEP_OF_EVENT[event.kind]]);
        kinds.add(event.kind);
      });
    });
    expect([...kinds].sort()).toEqual(
      [
        'attemptStarted',
        'dilemmaOvercome',
        'dilemmaRevealed',
        'dilemmasChosen',
        // A solo draw gives no `dilemmasDrawn` of its own: 2.c is derived from the table (#2657).
        'drew',
        'missionCompleted',
        'played',
        'segmentEnded',
        'segmentStarted',
        'stopped',
        'turnEnding',
        'turnStarted',
      ].sort(),
    );
  });
});
