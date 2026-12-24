import { CardInstance, initialTableState, MISSION_SLOTS, TableState, type Attempt } from '../../../app/decks/practice/tableReducer';
import { missionPointsOnTableOf, tableViewOf } from '../../../app/decks/practice/tableView';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2927, part 2 of #2804: two missions of the shipped decks that change a mission's points until the end of the
// attempt. The missions are real rows of the card data; every other card is invented.

const published = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((c) => c.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return { id, card: row, face: 'up', ...extra };
};
const invented = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    name: id,
    originalName: id,
    collectorsinfo: id,
    imagefile: id,
    cost: '1',
    gametext: '',
    keywords: '',
    icons: '',
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const hq = (id: string) => invented(id, { type: 'mission', missiontype: 'h', quadrant: 'a', span: '2', points: '' });
const person = (id: string, affiliation = 'federation', extra: Partial<CardInstance> = {}) =>
  invented(id, { type: 'personnel', affiliation, integrity: '5', cunning: '5', strength: '5' }, extra);
const ship = (id: string, crew: CardInstance[] = []) =>
  invented(id, { type: 'ship', affiliation: 'borg', range: '8', weapons: '8', shields: '8' }, { crew });

const GRID = 'Grid 986 Destroy Transwarp Hub';
const J25 = 'System J-25 Premature Encounter';

function table(slots: Partial<TableState['missions'][number]>[], over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...over,
  };
}
const attempt = (missionIndex: number, shipId?: string, began?: number): Attempt => ({
  missionIndex,
  ...(shipId ? { shipId } : {}),
  personnel: 1,
  subtract: 0,
  phase: 'choose',
  drawn: 0,
  draw: 0,
  spend: 0,
  ...(began === undefined ? {} : { began }),
});
const points = (t: TableState) => tableViewOf(t).missions.map((m) => m.points);
const crewOf = (n: number, affiliation = 'federation') => Array.from({ length: n }, (_, i) => person(`p${i}`, affiliation));

it('each card quotes its whole clause from the card data', () => {
  for (const [title, clause] of [
    [
      GRID,
      'Your [Bor] personnel may attempt this mission, making it worth 35 points and replacing its requirements during that attempt with Engineer, Programming, 2 Security, and Cunning>34.',
    ],
    [
      J25,
      'When you begin a mission attempt here involving ten or more personnel, this mission is worth 5 more points (or worth 10 more points if you have twelve or more personnel involved) until the end of that mission attempt.',
    ],
  ]) {
    expect(String(published('x', title).card.gametext).toLowerCase()).toContain(clause.toLowerCase());
    expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause)).toContain(clause);
  }
});

describe(GRID, () => {
  // Printed 50 points, a space mission.
  const slots = (crew: CardInstance[]) => [{ mission: hq('hq') }, { mission: published('grid', GRID), ships: [ship('s', crew)] }];

  it('is worth 35 during an attempt by Borg personnel, with the replaced requirements', () => {
    const t = table(slots(crewOf(3, 'borg')), { attempt: attempt(1, 's') });
    expect(points(t)[1]).toBe(35);
    expect(missionPointsOnTableOf(t)).toEqual({ 1: 35 });
    const bot = pileAttemptOf(pileTableInputOf(t, 1, 's')).attempt;
    expect(bot.mission.points).toBe(35);
    expect(String(pileTableInputOf(t, 1, 's').mission?.skills)).toBe('Engineer, Programming, 2 Security, and Cunning>34');
    // The bot builds its stack before the attempt is on the table.
    expect(pileTableInputOf(table(slots(crewOf(3, 'borg'))), 1, 's').mission?.points).toBe('35');
  });

  it('is worth its printed 50 with no attempt, and in an attempt that is not all Borg', () => {
    expect(points(table(slots(crewOf(3, 'borg'))))[1]).toBe(50);
    const mixed = [...crewOf(2, 'borg'), person('fed')];
    expect(points(table(slots(mixed), { attempt: attempt(1, 's') }))[1]).toBe(50);
    // A stopped personnel does not attempt.
    const stopped = [...crewOf(2, 'borg'), person('fed', 'federation', { stopped: true })];
    expect(points(table(slots(stopped), { attempt: attempt(1, 's') }))[1]).toBe(35);
  });
});

describe(J25, () => {
  // Printed 30 points, a space mission.
  const slots = (n: number) => [{ mission: hq('hq') }, { mission: published('j25', J25), ships: [ship('s', crewOf(n))] }];

  it('is worth 5 more after an attempt began here with ten or eleven personnel, 10 more with twelve or more', () => {
    expect([9, 10, 11, 12, 14].map((n) => points(table(slots(n), { attempt: attempt(1, 's', n) }))[1])).toEqual([30, 35, 35, 40, 40]);
    expect(missionPointsOnTableOf(table(slots(12), { attempt: attempt(1, 's', 12) }))).toEqual({ 1: 40 });
  });

  it('reads the count as the attempt began, until its end', () => {
    // Personnel stopped since the start do not change it.
    expect(points(table(slots(4), { attempt: attempt(1, 's', 12) }))[1]).toBe(40);
    // No attempt, or one at another mission.
    expect(points(table(slots(12)))[1]).toBe(30);
    expect(points(table(slots(12), { attempt: attempt(0, undefined, 12) }))[1]).toBe(30);
  });

  it('feeds the bot, before the attempt is on the table too', () => {
    const t = table(slots(10), { attempt: attempt(1, 's', 10) });
    expect(pileAttemptOf(pileTableInputOf(t, 1, 's')).attempt.mission.points).toBe(35);
    expect(pileAttemptOf(pileTableInputOf(table(slots(12)), 1, 's')).attempt.mission.points).toBe(40);
  });
});
