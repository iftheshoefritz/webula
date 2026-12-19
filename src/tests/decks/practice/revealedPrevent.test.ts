// Issue #2140: the prevent of a whole revealed dilemma is a trigger row that names no card (`preventRevealed`). An
// invented mission with its own row, made by the same helper as Sigma Iotia II's, prevents and overcomes a dilemma
// revealed at it, and only there. The mission, its personnel and the dilemmas are invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { MISSION_SLOTS, initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { dilemmaPreventionOf, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { preventRevealed } from '../../../lib/triggers/titles/aboutTo';
import type { GameEvent, GameEventOf, RowResponse, TriggerContext, TriggerRow } from '../../../lib/triggers';

const HAVEN = 'Invented Haven';
const ability = preventRevealed(
  'Each dilemma your personnel face here is prevented and overcome.',
  'mission',
  (event: GameEventOf<'dilemmaRevealed'>, context: TriggerContext) =>
    event.missionIndex !== undefined && context.sourceSlot?.index === event.missionIndex,
);
const HAVEN_ROW = { title: HAVEN, ...(ability.model as { row: Omit<TriggerRow, 'title'> }).row } as TriggerRow;

jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return {
    ...actual,
    triggerRowsAt: (event: GameEvent) =>
      event.kind === 'dilemmaRevealed' ? [...actual.triggerRowsAt(event), HAVEN_ROW] : actual.triggerRowsAt(event),
    triggerRowsOf: (name: string) => (name.startsWith(HAVEN) ? [HAVEN_ROW] : actual.triggerRowsOf(name)),
    responseOfRow: (row: TriggerRow): RowResponse => (row === HAVEN_ROW ? { kind: 'prevent', mandatory: true } : actual.responseOfRow(row)),
  };
});
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    skills: 'Physics',
    integrity: 5,
    cunning: 5,
    strength: 5,
    cost: '2',
  });
const mission = (title: string) =>
  card('m0', { type: 'mission', name: title.toLowerCase(), originalName: title, missiontype: 'p', skills: 'Physics', points: 35, span: 3 });
// Racial Tension: a dilemma of the bot's registry, cost 2, a check of species.
const dilemma = (id: string) =>
  card(id, { type: 'dilemma', name: 'racial tension', originalName: 'Racial Tension', cost: '2', gametext: '' }, { face: 'down' });

function attemptTable(missionTitle: string): TableState {
  const crew = [person('p1', 'Alpha'), person('p2', 'Beta'), person('p3', 'Gamma')];
  const stack = [dilemma('d1'), dilemma('d2')];
  return {
    ...initialTableState,
    opponent: 'bot',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission(missionTitle) : null,
      ships: [],
      awayTeam: i === 0 ? crew : [],
      underMission: [],
    })),
    dilemmaStack: stack,
    attempt: {
      missionIndex: 0,
      personnel: 3,
      subtract: 0,
      draw: 9,
      spend: 9,
      phase: 'face',
      drawn: 0,
      botDraw: 9,
      botSpend: 9,
      botStack: stack.map((c) => c.id),
      botRevealed: [],
    },
  };
}

const revealed = (table: TableState): GameState => {
  const game = initialGameState(table);
  return gameReducer(game, withShuffleOrders(table, { type: 'flip', id: table.dilemmaStack[0].id }));
};

describe('a whole-dilemma prevent row of an invented mission (#2140)', () => {
  it('prevents and overcomes a dilemma revealed at its mission', () => {
    const game = revealed(attemptTable(HAVEN));
    expect(pendingTriggersOf(game).map((o) => o.row)).toContain(HAVEN_ROW);
    expect(dilemmaPreventionOf(game)).toBe(HAVEN);
    expect(botResolveStepOf(game)?.preview).toBe(`Prevented and overcome (${HAVEN})`);
    const resolved = gameReducer(game, botResolveStepOf(game)!.press);
    expect(resolved.table.missions[0].underMission.map((c) => c.id)).toEqual(['d1']);
    expect(logEntryText(resolved.log[resolved.log.length - 1])).toBe(
      `Resolved Racial Tension: prevented and overcome (${HAVEN}); it goes under ${HAVEN}`,
    );
  });

  it('does nothing at another mission', () => {
    const game = revealed(attemptTable('Moab IV'));
    expect(dilemmaPreventionOf(game)).toBeNull();
    expect(botResolveStepOf(game)?.preview).not.toBe(`Prevented and overcome (${HAVEN})`);
  });
});
