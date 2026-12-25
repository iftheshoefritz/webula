// Issue #3020: the completion of a mission reads the attribute a personnel lets the group meet a requirement with, so the
// default cover takes the branch the group meets. Martok Founder False Flag Officer: "While this personnel is attempting a
// mission, you may meet Integrity requirements with Strength instead."
import { coverChoiceOf } from '../../../app/decks/practice/attempt';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, extra: Record<string, unknown>): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string) =>
  card(id, { type: 'personnel', integrity: '4', cunning: '4', strength: '9', skills: 'Honor', affiliation: 'Klingon', species: 'Klingon' });
const martok: CardInstance = {
  id: 'martok',
  card: { ...cardData.find((r) => r.originalName === 'Martok Founder False Flag Officer')!, count: 1 } as CardInstance['card'],
  face: 'up',
};
// Requirements with two branches: 2 Diplomacy and Cunning>50, which nobody meets, or Honor and Integrity>20.
const attemptBy = (awayTeam: CardInstance[]): TableState =>
  tableReducer(
    {
      ...initialTableState,
      segment: 'orders',
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission: i
          ? null
          : card('mission', {
              type: 'mission',
              missiontype: 'p',
              quadrant: 'a',
              points: '30',
              affiliation: '[Kli]',
              skills: 'Honor and Cunning>50 or Honor and Integrity>20',
              keywords: '',
            }),
        ships: [],
        awayTeam: i ? [] : awayTeam,
        underMission: [],
      })),
    },
    { type: 'startAttempt', missionIndex: 0, personnel: awayTeam.length, subtract: 0 },
  );

it('the default cover takes the branch his Strength total meets', () => {
  // Integrity 10 and Strength 26 with Martok; Integrity 12 and Strength 27 with no text to use.
  expect(coverChoiceOf(attemptBy([martok, person('a'), person('b')]), 0)!.cover.branch).toBe(1);
  expect(coverChoiceOf(attemptBy([person('a'), person('b'), person('c')]), 0)!.cover.branch).toBe(0);
});
