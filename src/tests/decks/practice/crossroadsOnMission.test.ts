// Issue #3267: Crossroads, "Place this dilemma on this mission. For each affiliation icon on this mission that may be used
// to attempt it (except those in game text), add 2 to each of this mission's attribute requirements. When you complete
// this mission, this dilemma is overcome." The raise lasts as long as it lies on the mission: the attempted mission's row
// (`missionRowOnTable`) carries it, which the bot's stack and the completion's cover read. On completion it goes beneath
// the mission (its card definition). Every card is invented but the titles of Crossroads and Insurrection.
import { coverChoiceOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { checkCover, coverCompletionAction } from '../../../app/decks/practice/completionCover';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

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
  face: 'up',
});
const person = (id: string): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics', affiliation: 'Federation', species: 'Human' });
const mission = (id: string, points: number, skills: string, affiliation: string, placedOn: CardInstance[] = []): CardInstance => ({
  ...card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: String(points), affiliation, skills, keywords: '' }),
  ...(placedOn.length ? { placedOn } : {}),
});
const crossroads = (id = 'Crossroads') => card(id, 'dilemma', { name: 'Crossroads', originalName: 'Crossroads' });
const insurrection = card('Insurrection', 'dilemma', { name: 'Insurrection', originalName: 'Insurrection' });

function tableOf(slots: Partial<MissionSlot>[]): TableState {
  return {
    ...initialTableState,
    opponent: 'bot',
    segment: 'orders',
    attempt: { missionIndex: 0 } as TableState['attempt'],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  };
}
const tableWith = (affiliation: string, placedOn: CardInstance[], points = 30, skills = 'Physics and Cunning>12') =>
  tableOf([
    { mission: mission('Invented Mission', points, skills, affiliation, placedOn), awayTeam: [person('A'), person('B'), person('C')] },
  ]);

const attrsOf = (table: TableState) => pileAttemptOf(pileTableInputOf(table, 0)).attempt.requirements.map((b) => b.attrs);
const coverAttrsOf = (table: TableState) => coverChoiceOf(table, 0)?.branches.map((b) => b.attrs);

describe('Crossroads on the mission (#3267)', () => {
  it('adds 2 to each attribute requirement for each affiliation icon, for a later attempt and the completion cover', () => {
    expect(attrsOf(tableWith('[baj][fed]', []))).toEqual([[-1, 12, -1]]);
    expect(coverAttrsOf(tableWith('[baj][fed]', []))).toEqual([[-1, 12, -1]]);
    expect(attrsOf(tableWith('[baj][fed]', [crossroads()]))).toEqual([[-1, 16, -1]]);
    expect(coverAttrsOf(tableWith('[baj][fed]', [crossroads()]))).toEqual([[-1, 16, -1]]);
    expect(attrsOf(tableWith('[baj][car][fed]', [crossroads()]))).toEqual([[-1, 18, -1]]);
  });

  it('changes nothing at a mission any affiliation may attempt', () => {
    expect(attrsOf(tableWith('Any affiliation may attempt this mission.', [crossroads()]))).toEqual([[-1, 12, -1]]);
    // The [Bor] of "Any affiliation (except [Bor])" (Bilana System) is an icon that may not attempt it.
    expect(attrsOf(tableWith('Any affiliation (except [Bor]) may attempt this mission.', [crossroads()]))).toEqual([[-1, 12, -1]]);
    expect(attrsOf(tableWith('Any affiliation (except [Bor] or [Dom]) may attempt this mission.', [crossroads()]))).toEqual([[-1, 12, -1]]);
  });

  it('adds up with Insurrection', () => {
    expect(attrsOf(tableWith('[baj][fed]', [crossroads(), insurrection]))).toEqual([[-1, 26, -1]]);
    expect(attrsOf(tableWith('[baj][fed]', [insurrection]))).toEqual([[-1, 22, -1]]);
  });
});

describe('Crossroads on completion (#3267)', () => {
  const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
  // Three personnel of Cunning 5 meet Cunning>12 and its raise by 2, at a mission with one icon.
  const completed = () => {
    const other = crossroads('other');
    const started = dispatch(
      initialGameState(
        tableOf([
          {
            mission: mission('rock', 30, 'Physics and Cunning>12', '[fed]', [crossroads()]),
            awayTeam: [person('A'), person('B'), person('C')],
          },
          { mission: mission('moon', 30, 'Honor', '[fed]', [other]) },
        ]),
      ),
      { type: 'startAttempt', missionIndex: 0, personnel: 3, subtract: 0 },
    );
    const choice = coverChoiceOf(started.table, 0)!;
    expect(choice.branches.map((b) => b.attrs)).toEqual([[-1, 14, -1]]);
    return dispatch(started, coverCompletionAction(choice, checkCover(choice, ['A', 'B', 'C']), 0));
  };

  it('goes beneath the completed mission, mandatory, and the other mission keeps its copy', () => {
    const done = completed();
    const offer = pendingTriggersOf(done).find((o) => o.name === 'Crossroads')!;
    expect(offer.row.may).toBe(false);
    expect(pendingTriggersOf(done).filter((o) => o.name === 'Crossroads')).toHaveLength(1);
    const used = dispatch(done, { type: 'useTrigger', target: offer.target });
    const [rock, moon] = used.table.missions;
    expect(rock.mission?.placedOn ?? []).toEqual([]);
    expect(rock.underMission.map((c) => c.id)).toContain('Crossroads');
    expect(moon.mission?.placedOn?.map((c) => c.id)).toEqual(['other']);
    expect(logEntryText(used.log[used.log.length - 1] as RecordEntry)).toBe('Crossroads: placed Crossroads beneath rock');
  });
});
