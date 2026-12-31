import { readFileSync, readdirSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { changeDraw, changeSpend, isAutomaticInstruction, stagesOf } from '../../../lib/effectSteps';

// Issue #2099: the change of an attempt's draw and spend as effect steps, `changeDraw` and `changeSpend`, which any
// card's row can use. The personnel here is invented: a trigger row on `attempt.begins` whose steps are
// `[changeDraw(-1)]`, as #2086's personnel will be. "Opponent draws dilemmas from his or her dilemma pile equal to
// the number announced (plus or minus any modifiers, minimum 0)." (Glossary › attempting missions, 2.b, p. 16)

const MEDIATOR = 'Invented Mediator';
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  const { triggerRow } = jest.requireActual('../../../lib/triggers/model');
  const steps = jest.requireActual('../../../lib/effectSteps');
  const row = {
    ...triggerRow(
      'When your personnel begin a mission attempt, your opponent draws one fewer dilemma.',
      'table',
      { kind: 'attemptStarted' },
      [steps.changeDraw(-1)],
    ),
    title: 'Invented Mediator',
  };
  return {
    ...actual,
    triggerRowsOf: (name: string) => (name.toLowerCase().startsWith('invented mediator') ? [row] : actual.triggerRowsOf(name)),
    triggerRowsAt: (event: { kind: string }) =>
      event.kind === 'attemptStarted' ? [...actual.triggerRowsAt(event), row] : actual.triggerRowsAt(event),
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

function table(awayTeam: CardInstance[]): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? FAR : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const start = (game: GameState, personnel: number, subtract = 0) =>
  send(game, { type: 'startAttempt', missionIndex: 0, personnel, subtract });

describe('changeDraw and changeSpend (#2099)', () => {
  it('are automatic steps, so they run with the stage before them', () => {
    expect(changeDraw(-1)).toEqual({ kind: 'changeDraw', n: -1 });
    expect(changeSpend(1)).toEqual({ kind: 'changeSpend', n: 1 });
    expect(isAutomaticInstruction(changeDraw(1))).toBe(true);
    expect(isAutomaticInstruction(changeSpend(-1))).toBe(true);
    expect(stagesOf([changeDraw(1), changeSpend(1)])).toHaveLength(1);
  });

  it("an invented personnel's changeDraw(-1) row lowers the draw of the attempt and leaves the spend, in one entry and one undo", () => {
    const team = [person('med', MEDIATOR), person('b', 'Bea'), person('c', 'Cal')];
    const started = start(initialGameState(table(team)), 3);
    expect(started.table.attempt).toMatchObject({ draw: 3, spend: 3 });
    const offer = pendingTriggersOf(started).find((o) => o.name === MEDIATOR);
    expect(offer).toBeDefined();
    const used = send(started, { type: 'useTrigger', target: offer!.target });
    expect(used.table.attempt).toMatchObject({ draw: 2, spend: 3 });
    expect(used.log).toHaveLength(started.log.length + 1);
    expect(logEntryText(used.log[used.log.length - 1])).toContain('draw −1');
    const undone = send(used, { type: 'undo' });
    expect(undone.table.attempt).toMatchObject({ draw: 3, spend: 3 });
  });

  it('never takes the draw below 0', () => {
    const team = [person('med', MEDIATOR)];
    const started = start(initialGameState(table(team)), 1, 1);
    expect(started.table.attempt?.draw).toBe(0);
    const offer = pendingTriggersOf(started).find((o) => o.name === MEDIATOR)!;
    const used = send(started, { type: 'useTrigger', target: offer.target });
    expect(used.table.attempt).toMatchObject({ draw: 0, spend: 0 });
  });
});

describe('the attempt missions are only their definitions (#2099)', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const path = join(dir, f);
      return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(f) ? [path] : [];
    });
  const src = resolve(__dirname, '../../..');

  it('names no download title of a mission outside the card definitions', () => {
    const outside = files(src).filter((f) => !f.startsWith(join(src, 'lib', 'cards')) && !f.startsWith(join(src, 'tests')));
    const naming = outside.filter((f) => /Howard Heirloom Candle|HOWARD_HEIRLOOM_CANDLE|CALDOS_IV_DOWNLOAD/.test(readFileSync(f, 'utf8')));
    expect(naming).toEqual([]);
  });
});
