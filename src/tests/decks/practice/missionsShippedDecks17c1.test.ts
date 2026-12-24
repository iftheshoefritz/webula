import { CardInstance, initialTableState, MISSION_SLOTS, TableState, type Attempt } from '../../../app/decks/practice/tableReducer';
import { missionPointsOnTableOf, tableViewOf } from '../../../app/decks/practice/tableView';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { attributeOf, groupOf } from '../../../lib/modifiers';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2926, part 1 of #2804: three missions of the shipped decks that change a mission's points. The missions and
// U.S.S. Enterprise-J are real rows of the card data; every other card is invented.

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
const mission = (id: string, row: Record<string, unknown>) =>
  invented(id, { type: 'mission', missiontype: 'p', quadrant: 'a', span: '2', points: '35', skills: 'Engineer', ...row });
const hq = (id: string, span = '2') => invented(id, { type: 'mission', missiontype: 'h', quadrant: 'a', span, points: '' });
const person = (id: string) => invented(id, { type: 'personnel', affiliation: 'federation', integrity: '5', cunning: '5', strength: '5' });
const ship = (id: string, attrs: Record<string, string>, crew: CardInstance[] = []) =>
  invented(id, { type: 'ship', affiliation: 'federation', range: '8', weapons: '8', shields: '8', ...attrs }, { crew });

const BILANA = 'Bilana System Evaluate Soliton Wave';
const BRINGLOID = 'Bringloid V Aid Lost Colony';
const REGULA = 'Regula Exact Vengeance';

function table(slots: Partial<TableState['missions'][number]>[], over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...over,
  };
}
const attempt = (missionIndex: number, shipId?: string): Attempt => ({
  missionIndex,
  ...(shipId ? { shipId } : {}),
  personnel: 1,
  subtract: 0,
  phase: 'choose',
  drawn: 0,
  draw: 0,
  spend: 0,
});
const points = (t: TableState) => tableViewOf(t).missions.map((m) => m.points);

it('each card quotes its whole clause from the card data', () => {
  for (const [title, clause] of [
    [
      BILANA,
      'While your personnel are attempting this mission aboard a ship with a printed attribute>8, this mission is worth 10 more points.',
    ],
    [
      BRINGLOID,
      'This mission is worth 10 fewer points for each other mission you command that does not require Biology, Diplomacy, or Leadership.',
    ],
    [REGULA, 'While this mission is complete, each of your missions with span 4 or more is worth 5 more points.'],
  ]) {
    expect(String(published('x', title).card.gametext).toLowerCase()).toContain(clause.toLowerCase());
    expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause)).toContain(clause);
  }
});

describe(BILANA, () => {
  // Printed 30 points.
  const slots = (s: CardInstance, enterpriseJ = false) => [
    { mission: hq('hq') },
    { mission: published('bilana', BILANA, enterpriseJ ? { placedOn: [published('ej', 'U.S.S. Enterprise-J')] } : {}), ships: [s] },
  ];

  it('is worth 10 more while the attempt here is aboard a ship with a printed attribute over 8', () => {
    for (const attrs of [{ range: '9' }, { weapons: '9' }, { shields: '10' }] as Record<string, string>[]) {
      const t = table(slots(ship('s', attrs, [person('p')])), { attempt: attempt(1, 's') });
      expect(points(t)[1]).toBe(40);
      expect(missionPointsOnTableOf(t)).toEqual({ 1: 40 });
    }
  });

  it('is worth its printed 30 aboard a ship of 8, with no attempt, and after the attempt', () => {
    expect(points(table(slots(ship('s', {})), { attempt: attempt(1, 's') }))[1]).toBe(30);
    const big = ship('s', { range: '9' });
    expect(points(table(slots(big)))[1]).toBe(30);
    expect(missionPointsOnTableOf(table(slots(big)))).toEqual({});
    // An attempt at another mission is not an attempt here.
    expect(points(table(slots(big), { attempt: attempt(0, 's') }))[1]).toBe(30);
  });

  it('feeds "worth 40 or more" readers: U.S.S. Enterprise-J on the mission', () => {
    const crew = person('p');
    const during = tableViewOf(table(slots(ship('s', { range: '9' }, [crew]), true), { attempt: attempt(1, 's') }));
    const before = tableViewOf(table(slots(ship('s', { range: '9' }, [crew]), true)));
    expect(attributeOf(during, groupOf(during, 'p')!.card, 'integrity')).toBe(6);
    expect(attributeOf(before, groupOf(before, 'p')!.card, 'integrity')).toBe(5);
  });

  it('feeds the bot: the points a dilemma\'s cost reads, and "attempting a mission worth 40 or more points"', () => {
    // Beverly Crusher Captain Picard: "attributes +1 and gains Medical" at a mission worth 40 or more.
    const played = (range: string) => {
      const crew = [published('bev', 'Beverly Crusher Captain Picard')];
      const t = table(slots(ship('s', { range }, crew)), { attempt: attempt(1, 's') });
      return pileAttemptOf(pileTableInputOf(t, 1, 's')).attempt;
    };
    const [over, not] = [played('9'), played('8')];
    expect([over.mission.points, not.mission.points]).toEqual([40, 30]);
    // The bot builds its stack before the attempt is on the table.
    const start = table(slots(ship('s', { range: '9' }, [person('p')])));
    expect(pileAttemptOf(pileTableInputOf(start, 1, 's')).attempt.mission.points).toBe(40);
    const integrity = Number(published('x', 'Beverly Crusher Captain Picard').card.integrity);
    expect([over.personnel[0].attrs[0], not.personnel[0].attrs[0]]).toEqual([integrity + 1, integrity]);
  });
});

describe(BRINGLOID, () => {
  // Printed 50 points.
  it('is worth 10 fewer for each other mission that requires none of Biology, Diplomacy and Leadership', () => {
    const t = table([
      { mission: hq('hq') },
      { mission: published('bringloid', BRINGLOID) },
      { mission: mission('bio', { skills: 'Biology and Cunning>30' }) },
      { mission: mission('eng', { skills: 'Engineer and Strength>30' }) },
      { mission: mission('lead', { skills: '2 Leadership or Diplomacy' }) },
    ]);
    // The headquarters mission and the Engineer mission count.
    expect(points(t)).toEqual([0, 30, 35, 35, 35]);
  });

  it('is worth its printed 50 when every other mission requires one of them', () => {
    const t = table([{ mission: published('bringloid', BRINGLOID) }, { mission: mission('dip', { skills: 'Diplomacy' }) }]);
    expect(points(t)[0]).toBe(50);
  });
});

describe(REGULA, () => {
  const slots = (completed: boolean) => [
    { mission: hq('hq', '4') },
    { mission: published('regula', REGULA), completed },
    { mission: mission('far', { span: '4' }) },
    { mission: mission('farther', { span: '5', points: '40' }) },
    { mission: mission('near', { span: '3' }) },
  ];

  it('makes each mission with span 4 or more worth 5 more while it is complete', () => {
    // Regula is span 2; a headquarters mission is worth no points.
    expect(points(table(slots(true)))).toEqual([0, 30, 40, 45, 35]);
    expect(missionPointsOnTableOf(table(slots(true)))).toEqual({ 2: 40, 3: 45 });
  });

  it('changes nothing while it is not complete', () => {
    expect(points(table(slots(false)))).toEqual([0, 30, 35, 40, 35]);
  });
});
