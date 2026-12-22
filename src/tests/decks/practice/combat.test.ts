import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { spansOf } from '../../../app/decks/practice/timing';
import { stagesOf } from '../../../lib/effectSteps';
import { orderModelOf } from '../../../lib/orderModels';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #2649: combat by hand. "Order - Destroy this event to begin combat involving your Bajoran Resistance personnel.
// If you win, score 15 points." (Just Like Old Times). The player picks a group at a non-headquarters mission, enters
// the opponent's total, and the involved personnel are stopped at the end (Rulebook › Other Important Rules › Combat,
// pp. 13–14). The other cards are invented.

const TEXT = 'Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.';

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, name: string, strength: number, keywords = '', stopped = false): CardInstance => ({
  ...card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'bajoran',
    keywords,
    integrity: '5',
    cunning: '5',
    strength: String(strength),
  }),
  ...(stopped ? { stopped: true } : {}),
});
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a' });

const JLOT = card('jlot', {
  type: 'event',
  name: 'just like old times',
  originalName: 'Just Like Old Times',
  keywords: 'Assault.',
  gametext: `Plays in your core. Order - ${TEXT}`,
});

// Mission 0 a planet with an away team of a Bajoran Resistance personnel and another; mission 1 a headquarters.
function table(awayTeam: CardInstance[], hqTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core: [JLOT],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Moab IV', 'p') : i === 1 ? mission('hq', 'Bajor', 'h') : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : i === 1 ? hqTeam : [],
      underMission: [],
    })),
  };
}

const LUPAZA = person('lu', 'Invented Fighter', 6, 'Bajoran Resistance.');
const OTHER = person('ot', 'Invented Other', 4);

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use: GameAction = { type: 'useOrder', id: 'jlot', order: 0 };
const begin: GameAction = { type: 'effectStep', missionIndex: 0 };
const result = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const end: GameAction = { type: 'effectStep' };

describe('combat by hand (#2649)', () => {
  it('models Just Like Old Times with its card text', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === 'Just Like Old Times');
    expect(definition?.abilities.map((a) => a.clause)).toEqual([`Order - ${TEXT}`]);
    const row = orderModelOf('Just Like Old Times', 0);
    expect(row?.text).toBe(TEXT);
    expect(row?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    expect(row?.steps).toEqual([
      {
        kind: 'combat',
        involving: {
          testText: 'Bajoran Resistance personnel',
          test: [{ types: ['personnel'], keywords: ['bajoran resistance'] }],
          count: 1,
        },
        ifWin: [{ kind: 'score', points: 15 }],
      },
    ]);
  });

  it('gives the begin, the result, the win steps on a win only, and the end as stages', () => {
    const steps = orderModelOf('Just Like Old Times', 0)!.steps;
    const kinds = (choices: number[]) =>
      stagesOf(steps, choices).map((s) => (s.lead.kind === 'combat' ? (s.lead.stage ?? 'begin') : s.lead.kind));
    expect(kinds([])).toEqual(['begin', 'result']);
    expect(kinds([1])).toEqual(['begin', 'result', 'score', 'end']);
    expect(kinds([0])).toEqual(['begin', 'result', 'end']);
  });

  it('is offered only with an unstopped personnel that meets the text at a mission that is no headquarters', () => {
    const offered = (t: TableState) => availableOrdersOf(initialGameState(t)).some((o) => o.instance.id === 'jlot');
    expect(offered(table([LUPAZA, OTHER]))).toBe(true);
    // "You cannot begin combat at a headquarters mission." (Combat, p. 14)
    expect(offered(table([OTHER], [LUPAZA]))).toBe(false);
    // The only one that meets the text is stopped, so it is not involved.
    expect(offered(table([person('lu', 'Invented Fighter', 6, 'Bajoran Resistance.', true), OTHER]))).toBe(false);
    expect(offered(table([OTHER]))).toBe(false);
  });

  it('involves the whole unstopped group, totals its Strength, scores 15 on a win and stops everyone involved', () => {
    const stopped = person('st', 'Invented Resting', 9, '', true);
    const start = initialGameState(table([LUPAZA, OTHER, stopped]));
    const used = run(start, use);
    expect(used.table.core).toEqual([]);
    expect(used.table.discard.map((c) => c.id)).toEqual(['jlot']);
    // A headquarters mission is refused.
    expect(run(used, { type: 'effectStep', missionIndex: 1 })).toBe(used);
    const begun = run(used, begin);
    expect(begun.table.effect?.order?.steps).toEqual([
      { step: 'combat', missionIndex: 0, mission: 'Moab IV', involved: ['lu', 'ot'], cards: ['Invented Fighter', 'Invented Other'] },
    ]);
    expect(spansOf(begun.table)).toEqual([{ span: 'inCombat', missionIndex: 0, personnel: ['lu', 'ot'] }]);
    // The turn waits for the combat.
    expect(run(begun, { type: 'advanceSegment' })).toBe(begun);
    // The opponent's total is refused when it is no number.
    expect(run(begun, end)).toBe(begun);
    expect(run(begun, result(-1))).toBe(begun);
    const won = run(begun, result(9));
    expect(won.table.effect?.order?.steps.at(-1)).toEqual({ step: 'combatResult', missionIndex: 0, total: 10, opponent: 9, result: 'won' });
    expect(pendingOrderOf(won)?.stage.lead.kind).toBe('score');
    const scored = run(won, { type: 'effectStep' });
    expect(scored.table.score).toBe(15);
    expect(pendingOrderOf(scored)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'end' });
    const done = run(scored, end);
    expect(pendingOrderOf(done)).toBeNull();
    expect(spansOf(done.table)).toEqual([]);
    const team = done.table.missions[0].awayTeam;
    expect(team.map((c) => [c.id, !!c.stopped])).toEqual([
      ['lu', true],
      ['ot', true],
      ['st', true],
    ]);
    expect(done.log.map(logEntryText)).toEqual([
      "Used Just Like Old Times's order: destroyed Just Like Old Times",
      expect.stringContaining('began combat at Moab IV, involving Invented Fighter and Invented Other'),
      expect.stringContaining('won the combat, 10 to 9'),
      expect.stringContaining('scored 15 points'),
      expect.stringContaining('combat ended: stopped Invented Fighter and Invented Other'),
    ]);
    // Each stage has its undo.
    expect(run(done, { type: 'undo' }).table).toEqual(scored.table);
    expect(run(scored, { type: 'undo' }).table).toEqual(won.table);
    expect(run(won, { type: 'undo' }).table).toEqual(begun.table);
    expect(run(begun, { type: 'undo' }).table).toEqual(used.table);
  });

  it('counts every change of Strength in effect', () => {
    // Shakaar Edon's "Each of your other [Baj] personnel present is Strength +1": Lupaza and Other read +1 each.
    const shakaar = card('sh', {
      type: 'personnel',
      name: 'shakaar edon',
      originalName: 'Shakaar Edon Resistance Leader',
      title: 'Shakaar Edon',
      affiliation: 'bajoran',
      strength: '5',
      integrity: '5',
      cunning: '5',
    });
    const begun = run(initialGameState(table([LUPAZA, OTHER, shakaar])), use, begin);
    const won = run(begun, result(16));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({ total: 17, result: 'won' });
  });

  it('runs no win step on a loss or a tie, and still stops everyone involved', () => {
    for (const [opponent, outcome] of [
      [11, 'lost'],
      [10, 'tied'],
    ] as const) {
      const begun = run(initialGameState(table([LUPAZA, OTHER])), use, begin);
      const after = run(begun, result(opponent));
      expect(after.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combatResult', result: outcome });
      expect(pendingOrderOf(after)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'end' });
      const done = run(after, end);
      expect(done.table.score).toBe(0);
      expect(done.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
      expect(logEntryText(done.log[2])).toContain(
        outcome === 'tied' ? 'tied the combat, 10 to 10: no winner' : 'lost the combat, 10 to 11',
      );
    }
  });

  it('names a skipped stage in words', () => {
    const begun = run(initialGameState(table([LUPAZA, OTHER])), use, begin);
    const skipped = run(begun, { type: 'effectSkip' });
    expect(logEntryText(skipped.log.at(-1)!)).toContain('skipped the result of the combat');
  });

  it('gives the begin, the result and the end as game events, then the stop', () => {
    const begun = run(initialGameState(table([LUPAZA, OTHER])), use, begin);
    const won = run(begun, result(3));
    const done = run(won, { type: 'effectStep' }, end);
    const events = (state: GameState, i: number) => gameEventsOf(state.log[i], state.table, state.log[i - 1]).map((e) => e.kind);
    expect(events(begun, 1)).toEqual(['combatBegan']);
    expect(gameEventsOf(won.log[2], won.table, won.log[1])).toEqual([
      { kind: 'combatResult', missionIndex: 0, result: 'won', total: 10, opponent: 3, step: 'combat.result' },
    ]);
    expect(events(done, 4)).toEqual(['combatEnded', 'stopped']);
  });

  it('loads a save made mid-combat and carries on', () => {
    const begun = run(initialGameState(table([LUPAZA, OTHER])), use, begin);
    const saved = JSON.parse(JSON.stringify(begun));
    expect(saved.log.every(isRecordEntry)).toBe(true);
    const restored = run(initialGameState(initialTableState), { type: 'restore', state: saved.table, log: saved.log });
    expect(pendingOrderOf(restored)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'result' });
    const won = run(restored, result(1));
    expect(pendingOrderOf(won)?.stage.lead.kind).toBe('score');
  });
});
