import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf, pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { chooseOnePayable } from '../../../app/decks/practice/orders';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import { stagesOf, type ChooseOneInstruction } from '../../../lib/effectSteps';
import { orderModelOf } from '../../../lib/orderModels';
import { playModelOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';

// Issue #2652: two Klingon combat events on the verb begin combat (#2649) and the engagement (#2650). Rulebook › Other
// Important Rules › Combat, pp. 13–14, and › Engagements, p. 14. "If the cost to play a card or perform an action
// requires the player to lose points and that player does not have any points, that card cannot be played" (Glossary ›
// lose points, p. 17). The events are the real cards; the personnel, ships and missions are invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BFC =
  "Destroy this event to begin combat involving your [Kli] Officer personnel. If you win, score 10 points and randomly kill an opponent's personnel involved.";
const AOW =
  "Destroy this event to begin combat or an engagement involving your [Kli] personnel. If you win, randomly kill three opponent's personnel involved.";
const KILL_ONE = "randomly kill an opponent's personnel involved";
const KILL_THREE = "randomly kill three opponent's personnel involved";

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string, opts: { affiliation?: string; skills?: string; stopped?: boolean } = {}): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation: opts.affiliation ?? 'klingon',
      icons,
      skills: opts.skills ?? 'Security',
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    opts.stopped ? { stopped: true } : {},
  );
const ship = (id: string, crew: CardInstance[]): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: 'klingon',
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew },
  );
const mission = (id: string, missiontype: string) =>
  card(id, { type: 'mission', name: `invented mission ${id}`, originalName: `Invented Mission ${id}`, missiontype, quadrant: 'a' });
const event = (id: string, title: string, text: string, keywords: string) =>
  card(id, { type: 'event', name: title.toLowerCase(), originalName: title, keywords, gametext: text });

const BFC_CARD = event('bfc', 'Born for Conquest', `Plays in your core. Order - ${BFC}`, 'Assault.');
const AOW_CARD = event('aow', 'All-Out War', `Lose 5 points to play in your core. Order - ${AOW}`, 'Assault. Maneuver.');

// Mission 0 a space mission with `awayTeam` and `ships`; mission 1 a headquarters with `hqTeam`.
function table(
  awayTeam: CardInstance[],
  ships: CardInstance[] = [],
  hqTeam: CardInstance[] = [],
  over: Partial<TableState> = {},
): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core: [BFC_CARD, AOW_CARD],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 's') : i === 1 ? mission('hq', 'h') : null,
      ships: i === 0 ? ships : [],
      awayTeam: i === 0 ? awayTeam : i === 1 ? hqTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
// A play from the hand, charged as the page charges it.
const play = (state: GameState, action: GameAction) => gameReducer(state, withShuffleOrders(state.table, action, state.log));
const use = (id: string): GameAction => ({ type: 'useOrder', id, order: 0 });
const begin: GameAction = { type: 'effectStep', missionIndex: 0 };
const result = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const next: GameAction = { type: 'effectStep' };
const offered = (t: TableState, id: string) => availableOrdersOf(initialGameState(t)).some((o) => o.instance.id === id);

const OFFICER = () => person('of', '[Cmd]', { skills: 'Officer' });
const STAFF = () => person('st', '[Stf]');
const ROMULAN = () => person('ro', '[Cmd]', { affiliation: 'romulan', skills: 'Officer' });

describe('Born for Conquest (#2652): "Plays in your core. Order - ' + BFC + '"', () => {
  it('models the order with its card text', () => {
    expect(cardDefinitionOf('Born for Conquest')?.abilities.map((a) => a.clause)).toEqual([`Order - ${BFC}`]);
    const row = orderModelOf('Born for Conquest', 0);
    expect(row?.text).toBe(BFC);
    expect(row?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    expect(row?.steps).toEqual([
      {
        kind: 'combat',
        involving: {
          testText: '[Kli] Officer personnel',
          test: [{ types: ['personnel'], affiliations: ['klingon'], skills: ['officer'] }],
          count: 1,
        },
        ifWin: [{ kind: 'score', points: 10 }],
        ifWinByHand: KILL_ONE,
      },
    ]);
  });

  it('is offered only with an unstopped [Kli] Officer personnel at a mission that is no headquarters', () => {
    expect(offered(table([OFFICER(), STAFF()]), 'bfc')).toBe(true);
    // "You cannot begin combat at a headquarters mission." (Combat, p. 14)
    expect(offered(table([STAFF()], [], [OFFICER()]), 'bfc')).toBe(false);
    expect(offered(table([person('of', '[Cmd]', { skills: 'Officer', stopped: true }), STAFF()]), 'bfc')).toBe(false);
    // An Officer of another affiliation, and a [Kli] personnel with no Officer, do not begin it.
    expect(offered(table([ROMULAN(), STAFF()]), 'bfc')).toBe(false);
  });

  it('scores 10 on a win only, keeps the by-hand kill on a win, and stops everyone involved', () => {
    const begun = run(initialGameState(table([OFFICER(), STAFF()])), use('bfc'), begin);
    expect(begun.table.discard.map((c) => c.id)).toEqual(['bfc']);
    for (const [opponent, outcome, score] of [
      [9, 'won', 10],
      [11, 'lost', 0],
      [10, 'tied', 0],
    ] as const) {
      const after = run(begun, result(opponent));
      const record = after.table.effect?.order?.steps.at(-1);
      expect(record).toMatchObject({ step: 'combatResult', total: 10, result: outcome });
      expect(record && 'byHand' in record ? record.byHand : undefined).toBe(outcome === 'won' ? KILL_ONE : undefined);
      let done = after;
      for (let i = 0; i < 3 && pendingOrderOf(done); i++) done = run(done, next);
      expect(pendingOrderOf(done)).toBeNull();
      expect(done.table.score).toBe(score);
      expect(done.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
    }
    const won = run(begun, result(9));
    expect(logEntryText(won.log.at(-1)!)).toContain(`won the combat, 10 to 9: by hand, ${KILL_ONE}`);
    expect(JSON.parse(JSON.stringify(won)).log.every(isRecordEntry)).toBe(true);
  });
});

describe('All-Out War (#2652): "Lose 5 points to play in your core. Order - ' + AOW + '"', () => {
  const choice = () => orderModelOf('All-Out War', 0)!.steps[0] as ChooseOneInstruction;

  it('models the play requirement, the points lost on its play, and the choice of combat or an engagement', () => {
    expect(cardDefinitionOf('All-Out War')?.abilities.map((a) => [a.clause, a.model?.concern ?? null])).toEqual([
      ['Lose 5 points to play in your core.', 'modifier'],
      ['Lose 5 points to play in your core.', 'play'],
      [`Order - ${AOW}`, 'order'],
    ]);
    expect(MODIFIER_ROWS.filter((r) => r.title === 'All-Out War').map((r) => r.changes.play)).toEqual(['forbid']);
    expect(playModelOf('All-Out War')?.steps).toEqual([{ kind: 'score', points: -5 }]);
    const row = orderModelOf('All-Out War', 0);
    expect(row?.text).toBe(AOW);
    expect(row?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    const involving = { testText: '[Kli] personnel', test: [{ types: ['personnel'], affiliations: ['klingon'] }], count: 1 };
    expect(choice().options).toEqual([
      { text: 'begin combat', steps: [{ kind: 'combat', involving, ifWin: [], ifWinByHand: KILL_THREE }] },
      { text: 'begin an engagement', steps: [{ kind: 'combat', involving, ifWin: [], ifWinByHand: KILL_THREE, engagement: {} }] },
    ]);
    // The choice, then the option's begin, result and end.
    const kinds = (choices: number[]) =>
      stagesOf(row!.steps, choices).map((s) => (s.lead.kind === 'combat' ? (s.lead.stage ?? 'begin') : s.lead.kind));
    expect(kinds([])).toEqual(['chooseOne']);
    expect(kinds([0, 1])).toEqual(['chooseOne', 'begin', 'result', 'end']);
    expect(kinds([1, 0])).toEqual(['chooseOne', 'begin', 'result', 'end']);
  });

  it('cannot be played with no points, and loses 5 on its play, down to 0', () => {
    const hand = (score: number) => table([], [], [], { segment: 'playAndDraw', core: [], hand: [AOW_CARD, BFC_CARD], score });
    expect(ruleWarningsOf(hand(0), AOW_CARD, 'core', true)).toEqual([
      { rule: 'playRequirement', title: 'All-Out War', condition: 'you must have points to lose' },
    ]);
    expect(ruleWarningsOf(hand(1), AOW_CARD, 'core', true)).toEqual([]);
    for (const [score, after] of [
      [8, 3],
      [3, 0],
    ] as const) {
      const played = play(initialGameState(hand(score)), { type: 'move', id: 'aow', to: 'core' });
      expect(played.table.core.map((c) => c.id)).toEqual(['aow']);
      expect(pendingPlayEffectOf(played)?.stage.lead).toEqual({ kind: 'score', points: -5 });
      const done = run(played, next);
      expect(pendingPlayEffectOf(done)).toBeNull();
      expect(done.table.score).toBe(after);
    }
  });

  it('offers only combat with a [Kli] away team, and the order not at all with no [Kli] personnel', () => {
    const t = table([OFFICER(), person('x', '[Stf]', { affiliation: 'romulan' })]);
    expect(offered(t, 'aow')).toBe(true);
    expect(choice().options.map((o) => chooseOnePayable(t, o, 'aow'))).toEqual([true, false]);
    expect(offered(table([ROMULAN()]), 'aow')).toBe(false);
    expect(offered(table([], [], [OFFICER()]), 'aow')).toBe(false);
    // The engagement, with no staffed ship to begin it, is refused.
    const used = run(initialGameState(t), use('aow'));
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('chooseOne');
    expect(run(used, { type: 'effectStep', option: 1 })).toBe(used);
  });

  it('offers both with a staffed [Kli] ship, and an engagement won stops the ship and its crew', () => {
    const t = table([], [ship('k1', [OFFICER(), STAFF()])]);
    expect(choice().options.map((o) => chooseOnePayable(t, o, 'aow'))).toEqual([true, true]);
    const begun = run(
      initialGameState(t),
      use('aow'),
      { type: 'effectStep', option: 1 },
      { type: 'effectStep', missionIndex: 0, shipId: 'k1' },
    );
    expect(begun.table.discard.map((c) => c.id)).toEqual(['aow']);
    const won = run(begun, result(7));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({
      step: 'combatResult',
      engagement: true,
      total: 8,
      result: 'won',
      byHand: KILL_THREE,
    });
    const done = run(won, next);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.score).toBe(0);
    const k1 = done.table.missions[0].ships[0];
    expect([k1.stopped, ...(k1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true]);
    expect(run(done, { type: 'undo' }).table).toEqual(won.table);
  });

  it('a combat won with the crew stops the crew, not the ship', () => {
    const t = table([], [ship('k1', [OFFICER(), STAFF()])]);
    const begun = run(
      initialGameState(t),
      use('aow'),
      { type: 'effectStep', option: 0 },
      { type: 'effectStep', missionIndex: 0, shipId: 'k1' },
    );
    const won = run(begun, result(9));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combatResult', total: 10, result: 'won', byHand: KILL_THREE });
    const done = run(won, next);
    expect(pendingOrderOf(done)).toBeNull();
    const k1 = done.table.missions[0].ships[0];
    expect([k1.stopped ?? false, ...(k1.crew ?? []).map((c) => c.stopped)]).toEqual([false, true, true]);
  });
});
