import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { timingOf } from '../../../app/decks/practice/timing';
import type { GameEventOf } from '../../../lib/triggers';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2176 (part A of #2089): step 2.e of an attempt, "chosen dilemmas". "d. Opponent selects any number (0 or more)
// of dilemmas from those drawn, uses them to form the dilemma stack, and places the rest face up on the bottom of the
// dilemma pile. e. "When . . . (choose/chosen) dilemmas" triggers process." (Rulebook v4, Glossary › attempting
// missions, p. 16). The cards are invented.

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
const dilemma = (id: string) => card(id, 'dilemma', { dilemmatype: 'p' });

function table(): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    dilemmaPile: [dilemma('pit'), dilemma('wall'), dilemma('gap'), dilemma('deep')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('rock', 'mission', { missiontype: 'p', quadrant: 'a' }) : null,
      ships: [],
      awayTeam: i === 0 ? [{ ...person('ann'), face: 'up' }] : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, actions: GameAction[]) => actions.reduce(gameReducer, state);
const last = (state: GameState): RecordEntry => state.log[state.log.length - 1];
const chosenOf = (state: GameState, t: TableState = state.table) =>
  gameEventsOf(last(state), t, state.log[state.log.length - 2]).filter(
    (e): e is GameEventOf<'dilemmasChosen'> & { step?: string } => e.kind === 'dilemmasChosen',
  );

// A solo attempt with three dilemmas drawn and `pit` in the stack.
function chosenSolo(): GameState {
  return run(initialGameState(table()), [
    { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
    { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
    { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
    { type: 'drawCard', from: 'dilemmaPile', to: 'dilemmaHand' },
    { type: 'move', id: 'pit', to: 'dilemmaStack' },
  ]);
}

describe('the chosen-dilemmas step 2.e (#2176)', () => {
  it('follows a solo move to facing, once the unchosen dilemmas are face up on the bottom of the pile', () => {
    const faced = gameReducer(chosenSolo(), { type: 'setAttemptPhase', phase: 'face' });
    const entry = last(faced);
    expect(entry).toMatchObject({ kind: 'attemptPhase', phase: 'face', returned: ['wall', 'gap'], unchosen: ['wall', 'gap'] });
    // 2.d is done when the event is read: the rest are on the bottom of the pile, face up.
    expect(faced.table.dilemmaPile.slice(-2).map((c) => [c.id, c.face])).toEqual([
      ['wall', 'up'],
      ['gap', 'up'],
    ]);
    expect(chosenOf(faced)).toEqual([
      {
        kind: 'dilemmasChosen',
        missionIndex: 0,
        chosen: [{ id: 'pit', name: 'pit' }],
        unchosen: [
          { id: 'wall', name: 'wall' },
          { id: 'gap', name: 'gap' },
        ],
        step: 'attempt.chosenDilemmas',
      },
    ]);
    expect(timingOf(faced.log, faced.table).step).toBe('attempt.chosenDilemmas');
    // The log text is as before.
    expect(logEntryText(entry)).toBe(
      logEntryText({ kind: 'attemptPhase', mission: 'rock', phase: 'face', returned: ['wall', 'gap'], turn: 1, segment: 'orders' }),
    );
  });

  it('gives none at a move back to the choice, and a new one at a second move to facing', () => {
    const faced = gameReducer(chosenSolo(), { type: 'setAttemptPhase', phase: 'face' });
    const back = gameReducer(faced, { type: 'setAttemptPhase', phase: 'choose' });
    expect(last(back)).toMatchObject({ kind: 'attemptPhase', phase: 'choose' });
    expect(gameEventsOf(last(back), back.table, back.log[back.log.length - 2])).toEqual([]);
    const again = gameReducer(back, { type: 'setAttemptPhase', phase: 'face' });
    expect(chosenOf(again)).toEqual([
      { kind: 'dilemmasChosen', missionIndex: 0, chosen: [{ id: 'pit', name: 'pit' }], unchosen: [], step: 'attempt.chosenDilemmas' },
    ]);
  });

  it('keeps the unchosen dilemmas by id after one of them is moved', () => {
    const faced = gameReducer(chosenSolo(), { type: 'setAttemptPhase', phase: 'face' });
    // A response that takes one from the bottom of the pile: the pile's bottom no longer matches, the ids do.
    const moved = tableReducer(faced.table, { type: 'move', id: 'wall', to: 'core' });
    expect(moved.core.map((c) => c.id)).toEqual(['wall']);
    expect(chosenOf(faced, moved)[0].unchosen).toEqual([
      { id: 'wall', name: 'wall' },
      { id: 'gap', name: 'gap' },
    ]);
  });

  it('gives no unchosen dilemmas for an entry saved before the field', () => {
    const faced = gameReducer(chosenSolo(), { type: 'setAttemptPhase', phase: 'face' });
    const old: RecordEntry = {
      kind: 'attemptPhase',
      mission: 'rock',
      phase: 'face',
      returned: ['wall', 'gap'],
      turn: 1,
      segment: 'orders',
    };
    const events = gameEventsOf(old, faced.table, last(chosenSolo()));
    expect(events).toEqual([
      { kind: 'dilemmasChosen', missionIndex: 0, chosen: [{ id: 'pit', name: 'pit' }], unchosen: [], step: 'attempt.chosenDilemmas' },
    ]);
  });

  it("follows the bot's draw at Start, and the entry names none of the unchosen dilemmas", () => {
    const start = initialGameState(table());
    const bot = gameReducer(start, {
      type: 'botAttempt',
      missionIndex: 0,
      personnel: 1,
      subtract: 0,
      botDraw: 3,
      botSpend: 3,
      pile: [start.table.dilemmaPile[3]],
      drawn: ['pit', 'wall', 'gap'],
      stack: ['pit'],
      random: false,
    });
    const entry = last(bot);
    expect(entry).toMatchObject({ kind: 'botAttempt', returned: 2, unchosen: ['wall', 'gap'] });
    expect(bot.table.dilemmaPile.map((c) => [c.id, c.face])).toEqual([
      ['deep', 'down'],
      ['wall', 'up'],
      ['gap', 'up'],
    ]);
    // The steps of the attempt, after the change of segment the Start in play and draw gives.
    const events = gameEventsOf(entry, bot.table, bot.log[bot.log.length - 2]).filter((e) => e.step?.startsWith('attempt.'));
    expect(events.map((e) => e.step)).toEqual(['attempt.begins', 'attempt.drawnDilemmas', 'attempt.chosenDilemmas']);
    expect(events[2]).toMatchObject({ kind: 'dilemmasChosen', missionIndex: 0, bot: true, unchosen: [{ id: 'wall' }, { id: 'gap' }] });
    const text = logEntryText(entry);
    expect(text).toContain('moved 2 dilemmas to the bottom of the dilemma pile');
    expect(text).not.toMatch(/wall|gap/);
  });

  it('gives no event for a move to facing in a bot attempt', () => {
    const entry: RecordEntry = { kind: 'attemptPhase', mission: 'rock', phase: 'face', turn: 1, segment: 'orders' };
    const botTable: TableState = {
      ...table(),
      attempt: { missionIndex: 0, personnel: 1, subtract: 0, phase: 'face', drawn: 3, draw: 3, spend: 3, botSpend: 3 },
    };
    expect(gameEventsOf(entry, botTable, entry)).toEqual([]);
  });
});
