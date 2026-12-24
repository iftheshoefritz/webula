import {
  CardInstance,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  TableState,
  type Attempt,
} from '../../../app/decks/practice/tableReducer';
import { coverChoiceOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

// Issue #2928, part 3 of #2804: two missions of the shipped decks that reduce their attribute requirements until the end
// of the attempt. The missions are real rows of the card data; every other card is invented.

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
const planet = (id: string) =>
  invented(id, { type: 'mission', missiontype: 'p', quadrant: 'a', span: '2', points: '30', skills: 'Honor and Integrity>20' });
const person = (id: string) =>
  invented(id, { type: 'personnel', affiliation: 'federation', skills: 'Geology', integrity: '5', cunning: '5', strength: '5' });
const dilemma = (id: string, type: 'p' | 's' | 'd') => invented(id, { type: 'dilemma', dilemmatype: type });

const NORCADIA = 'Norcadia Prime Shore Leave';
const TERRA_NOVA = 'Terra Nova Reestablish Communications';

function table(slots: Partial<TableState['missions'][number]>[], over: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...over,
  };
}
const attempt = (missionIndex: number, beganBeneath?: number): Attempt => ({
  missionIndex,
  personnel: 1,
  subtract: 0,
  phase: 'face',
  drawn: 0,
  draw: 0,
  spend: 0,
  ...(beganBeneath === undefined ? {} : { beganBeneath }),
});
const crew = (n: number) => Array.from({ length: n }, (_, i) => person(`p${i}`));
const requirements = (t: TableState, missionIndex: number) => String(pileTableInputOf(t, missionIndex).mission?.skills).toLowerCase();
const cunning = (t: TableState, missionIndex: number) => pileAttemptOf(pileTableInputOf(t, missionIndex)).attempt.requirements[0].attrs[1];

it('each card quotes its whole clause from the card data', () => {
  for (const [title, clause] of [
    [
      NORCADIA,
      "When you check if this mission's requirements can be met, reduce its attribute requirements by 2 (limit 10) for each dual dilemma beneath this mission until the end of that mission attempt.",
    ],
    [
      TERRA_NOVA,
      'When you begin a mission attempt here, reduce the attribute requirements of this mission by 1 (limit 10) for each dilemma beneath your missions until the end of the mission attempt.',
    ],
  ]) {
    expect(String(published('x', title).card.gametext).toLowerCase()).toContain(clause.toLowerCase());
    expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause)).toContain(clause);
  }
});

describe(NORCADIA, () => {
  // Printed "Archaeology, Engineer, Geology, Science, and Cunning>34", a planet mission.
  const slots = (under: CardInstance[]) => [
    { mission: hq('hq') },
    { mission: published('nor', NORCADIA), awayTeam: crew(2), underMission: under },
  ];

  it('reduces Cunning by 2 for each dual dilemma beneath it during an attempt here', () => {
    const t = table(slots([dilemma('d1', 'd'), dilemma('d2', 'd'), dilemma('p1', 'p'), dilemma('s1', 's')]), { attempt: attempt(1) });
    expect(requirements(t, 1)).toBe('archaeology, engineer, geology, science, and cunning>30');
    expect(cunning(t, 1)).toBe(30);
    // The cover step reads the same branches.
    expect(coverChoiceOf(t, 1)?.branches[0].attrs[1]).toBe(30);
  });

  it('reduces by no more than 10', () => {
    const under = Array.from({ length: 7 }, (_, i) => dilemma(`d${i}`, 'd'));
    expect(cunning(table(slots(under), { attempt: attempt(1) }), 1)).toBe(24);
  });

  it('reduces nothing with no dual dilemma beneath it, or at an attempt elsewhere', () => {
    expect(cunning(table(slots([dilemma('p1', 'p')]), { attempt: attempt(1) }), 1)).toBe(34);
    const elsewhere = table([{ mission: planet('m0'), awayTeam: crew(1) }, ...slots([dilemma('d1', 'd')]).slice(1)], {
      attempt: attempt(0),
    });
    expect(cunning(elsewhere, 1)).toBe(34);
  });
});

describe(TERRA_NOVA, () => {
  // Printed "Astrometrics, Diplomacy, Engineer, Leadership, and Cunning>38", a planet mission.
  const slots = (under: CardInstance[], elsewhere: CardInstance[] = []) => [
    { mission: planet('m0'), underMission: elsewhere },
    { mission: published('tn', TERRA_NOVA), awayTeam: crew(2), underMission: under },
  ];

  it('reduces Cunning by 1 for each dilemma beneath the missions as the attempt began, until its end', () => {
    expect(cunning(table(slots([]), { attempt: attempt(1, 3) }), 1)).toBe(35);
    expect(requirements(table(slots([]), { attempt: attempt(1, 12) }), 1)).toBe(
      'astrometrics, diplomacy, engineer, leadership, and cunning>28',
    );
    // A dilemma placed beneath later does not count.
    expect(cunning(table(slots([dilemma('d1', 'p')]), { attempt: attempt(1, 0) }), 1)).toBe(38);
  });

  it('counts the dilemmas beneath every mission as the start records them, and before the attempt is on the table', () => {
    const t = table(slots([dilemma('a', 'p'), invented('e', { type: 'event' })], [dilemma('b', 's'), dilemma('c', 'd')]));
    expect(cunning(t, 1)).toBe(35);
    const started = tableReducer(t, { type: 'startAttempt', missionIndex: 1, personnel: 2, subtract: 1 });
    expect(started.attempt?.beganBeneath).toBe(3);
    expect(coverChoiceOf(started, 1)?.branches[0].attrs[1]).toBe(35);
  });
});
