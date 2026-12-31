// Issue #3190: Insurrection, "If this mission is worth 30 or more points, add 10 to each printed attribute
// requirement<32 needed to complete this mission", lasts as long as it lies on the mission: the attempted mission's row
// (`missionRowOnTable`) carries the raise, which the bot's stack, its labels and Resolves, and the completion's cover
// read. Every card is invented but Insurrection's own title.
import { coverChoiceOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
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
const mission = (points: number, skills: string) =>
  card('Invented Mission', 'mission', { missiontype: 'p', quadrant: 'a', points: String(points), affiliation: '', skills, keywords: '' });
const insurrection = card('Insurrection', 'dilemma', { name: 'Insurrection', originalName: 'Insurrection' });

function tableWith(points: number, skills: string, placedOn: CardInstance[]): TableState {
  const slot: Partial<MissionSlot> = {
    mission: { ...mission(points, skills), ...(placedOn.length ? { placedOn } : {}) },
    awayTeam: [person('A'), person('B'), person('C')],
  };
  return {
    ...initialTableState,
    segment: 'orders',
    attempt: { missionIndex: 0 } as TableState['attempt'],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: null,
      ships: [],
      awayTeam: [],
      underMission: [],
      ...(i === 0 ? slot : {}),
    })),
  };
}

const attrsOf = (table: TableState) => pileAttemptOf(pileTableInputOf(table, 0)).attempt.requirements.map((b) => b.attrs);

describe('Insurrection on the mission (#3190)', () => {
  it('raises each attribute requirement below 32 by 10 at a mission worth 30 or more', () => {
    expect(attrsOf(tableWith(30, 'Physics and Cunning>20', []))).toEqual([[-1, 20, -1]]);
    expect(attrsOf(tableWith(30, 'Physics and Cunning>20', [insurrection]))).toEqual([[-1, 30, -1]]);
    expect(attrsOf(tableWith(35, 'Physics and Cunning>31 and Strength>32', [insurrection]))).toEqual([[-1, 41, 32]]);
  });

  it('raises a requirement the card data writes as "&gt;", as Angel I Track Survivors does', () => {
    expect(attrsOf(tableWith(35, 'Physics and Integrity&gt;30', [insurrection]))).toEqual([[40, -1, -1]]);
  });

  it('changes nothing at a mission worth less than 30', () => {
    expect(attrsOf(tableWith(25, 'Physics and Cunning>20', [insurrection]))).toEqual([[-1, 20, -1]]);
  });

  it('the completion cover reads the raise, and the printed numbers come back once the card leaves', () => {
    // Three personnel of Cunning 5: 15 meets Cunning>12, and not Cunning>22.
    const lying = coverChoiceOf(tableWith(30, 'Physics and Cunning>12', [insurrection]), 0);
    expect(lying?.branches.map((b) => b.attrs)).toEqual([[-1, 22, -1]]);
    const gone = coverChoiceOf(tableWith(30, 'Physics and Cunning>12', []), 0);
    expect(gone?.branches.map((b) => b.attrs)).toEqual([[-1, 12, -1]]);
  });
});
