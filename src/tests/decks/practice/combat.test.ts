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
    expect(won.table.effect?.order?.steps.at(-1)).toEqual({
      step: 'combatResult',
      missionIndex: 0,
      total: 10,
      opponent: 9,
      result: 'won',
      involved: ['lu', 'ot'],
      cards: ['Invented Fighter', 'Invented Other'],
    });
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
      {
        kind: 'combatResult',
        missionIndex: 0,
        result: 'won',
        total: 10,
        opponent: 3,
        personnel: [
          { id: 'lu', name: 'Invented Fighter' },
          { id: 'ot', name: 'Invented Other' },
        ],
        step: 'combat.result',
      },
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

// Issue #2676: "Order - Destroy this event to begin combat involving your Leadership personnel. If you win, randomly
// kill an opponent's personnel involved." (Brutal Struggle) and "… involving your [Kli] Honor personnel. …" (Let Honor
// Guide You). The opponent's personnel are not on the table (#2242), so a win tells the player to kill one by hand.
describe('Brutal Struggle and Let Honor Guide You (#2676)', () => {
  const KILL = "randomly kill an opponent's personnel involved";
  const BS_TEXT = `Destroy this event to begin combat involving your Leadership personnel. If you win, ${KILL}.`;
  const LHGY_TEXT = `Destroy this event to begin combat involving your [Kli] Honor personnel. If you win, ${KILL}.`;
  const event = (id: string, title: string, text: string) =>
    card(id, {
      type: 'event',
      name: title.toLowerCase(),
      originalName: title,
      keywords: 'Assault.',
      gametext: `Plays in your core. Order - ${text}`,
    });
  const BS = event('bs', 'Brutal Struggle', BS_TEXT);
  const LHGY = event('lh', 'Let Honor Guide You', LHGY_TEXT);
  const leader = person('le', 'Invented Leader', 7);
  leader.card = { ...leader.card!, skills: 'Leadership' } as CardInstance['card'];
  const honor = person('ho', 'Invented Warrior', 8, 'Honor.');
  honor.card = { ...honor.card!, affiliation: 'klingon' } as CardInstance['card'];
  const withEvent = (t: TableState, e: CardInstance): TableState => ({ ...t, core: [e] });

  it.each([
    ['Brutal Struggle', BS_TEXT, 'Leadership personnel', [{ types: ['personnel'], skills: ['leadership'] }]],
    ['Let Honor Guide You', LHGY_TEXT, '[Kli] Honor personnel', [{ types: ['personnel'], affiliations: ['klingon'], keywords: ['honor'] }]],
  ])('models %s with its card text', (title, text, testText, test) => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === title);
    expect(definition?.abilities.map((a) => a.clause)).toEqual([`Order - ${text}`]);
    const row = orderModelOf(title, 0);
    expect(row?.text).toBe(text);
    expect(row?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    expect(row?.steps).toEqual([{ kind: 'combat', involving: { testText, test, count: 1 }, ifWin: [], ifWinByHand: KILL }]);
  });

  it.each([
    ['Brutal Struggle', BS, leader],
    ['Let Honor Guide You', LHGY, honor],
  ])('offers %s only with a qualifying unstopped personnel at a mission that is no headquarters', (_, e, who) => {
    const offered = (t: TableState) => availableOrdersOf(initialGameState(withEvent(t, e))).some((o) => o.instance.id === e.id);
    expect(offered(table([who, OTHER]))).toBe(true);
    expect(offered(table([OTHER], [who]))).toBe(false);
    expect(offered(table([{ ...who, stopped: true }, OTHER]))).toBe(false);
    // Each needs its own: a Leadership personnel does not begin Let Honor Guide You's combat, nor an Honor one Brutal Struggle's.
    expect(offered(table([who === leader ? honor : leader, OTHER]))).toBe(false);
  });

  it('tells the player to kill by hand on a win, and not on a loss or a tie; stops everyone involved in all three', () => {
    for (const [e, who] of [
      [BS, leader],
      [LHGY, honor],
    ] as const) {
      const begun = run(initialGameState(withEvent(table([who, OTHER]), e)), { type: 'useOrder', id: e.id, order: 0 }, begin);
      const total = Number(who.card!.strength) + 4;
      for (const [opponent, outcome] of [
        [total - 1, 'won'],
        [total + 1, 'lost'],
        [total, 'tied'],
      ] as const) {
        const after = run(begun, result(opponent));
        const record = after.table.effect?.order?.steps.at(-1);
        expect(record).toMatchObject({ step: 'combatResult', result: outcome });
        expect(record && 'byHand' in record ? record.byHand : undefined).toBe(outcome === 'won' ? KILL : undefined);
        const text = logEntryText(after.log.at(-1)!);
        if (outcome === 'won') expect(text).toContain(`won the combat, ${total} to ${opponent}: by hand, ${KILL}`);
        else expect(text).not.toContain('by hand');
        // No win step: the end follows the result.
        expect(pendingOrderOf(after)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'end' });
        const done = run(after, end);
        expect(pendingOrderOf(done)).toBeNull();
        expect(done.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
      }
    }
  });

  it('loads a save that holds the by-hand note', () => {
    const begun = run(initialGameState(withEvent(table([leader, OTHER]), BS)), { type: 'useOrder', id: 'bs', order: 0 }, begin);
    const won = run(begun, result(1));
    const saved = JSON.parse(JSON.stringify(won));
    expect(saved.log.every(isRecordEntry)).toBe(true);
  });
});
