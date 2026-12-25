// Issue #2826 (batch 14b of #2773, of #2758): skills and attributes changed while attempting or facing a dilemma.
import { cardDefinitionOf } from '../../../lib/cards';
import { attemptedMissionOf, type AttemptedMission } from '../../../lib/dilemmaBot/gains';
import type { DilemmaModel, PileAttempt, PilePersonnel, PlayContext } from '../../../lib/dilemmaBot/pile/model';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { PlayState, playPileStack } from '../../../lib/dilemmaBot/pile/play';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import { parseRequirementBranches, SKILL_INDEX } from '../../../lib/dilemmaBot/requirements';
import { partnerGroupOf, seededRandom } from '../../../lib/dilemmaBot/simulator';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const [INTEGRITY, CUNNING, STRENGTH] = [0, 1, 2] as const;
const HOSHI = 'Hoshi Sato Uneasy Educator';
const MARQUAY = 'Marquay';
const OBRIEN = "Miles O'Brien Conn Officer";
const KORINAS = 'Korinas Observer from the Obsidian Order';
const OPAKA = 'Opaka Healer';
const SIRNA = 'Sirna Kolrami Famed Strategist';

const rowOf = (name: string) => cardData.find((r) => r.originalName === name)!;
const at = (fields: Partial<AttemptedMission>): AttemptedMission => ({
  ...attemptedMissionOf({ missiontype: 'p', quadrant: 'a', points: 35, span: 2, affiliation: '[Fed]' }),
  beneath: 0,
  ...fields,
});
const card = (name: string, fields: Partial<AttemptedMission> = {}) => pilePersonnelOf(rowOf(name), at(fields));
// An invented personnel with the attributes, the skills and the keywords given, and no text.
const plain = (name: string, [integrity, cunning, strength]: number[], more: Record<string, string> = {}): PilePersonnel =>
  pilePersonnelOf({
    name,
    originalName: name,
    type: 'personnel',
    cost: 2,
    integrity,
    cunning,
    strength,
    skills: '',
    icons: '',
    keywords: '',
    ...more,
  } as never);
const attemptOf = (group: PilePersonnel[], requirements = 'Cunning>0'): PileAttempt => ({
  ...partnerGroupOf(group),
  requirements: parseRequirementBranches(requirements)!,
  mission: { kind: 'planet', points: 35, span: 2, nebula: false },
  table: {
    headquarters: 1,
    completedMissions: 0,
    completedSpaceMission: false,
    handSize: 7,
    handHasCunning7Or11: false,
    discardCopiesMax: 0,
    missionSkills: [],
    underMission: [],
    turn: 1,
  },
});
const stateOf = (attempt: PileAttempt) => new PlayState({ attempt, rand: seededRandom(1) } as PlayContext);
const fails = (group: PilePersonnel[], requirements: string, stack: DilemmaModel[] = []) =>
  playPileStack(attemptOf(group, requirements), stack, seededRandom(1)).fail;

it.each([HOSHI, MARQUAY, OBRIEN, KORINAS, OPAKA, SIRNA])('%s quotes its clause', (title) => {
  const [{ clause }] = cardDefinitionOf(title)!.abilities;
  expect(rowOf(title).gametext).toContain(clause.toLowerCase());
});

describe(HOSHI, () => {
  it('has no Anthropology and no Science against a dilemma, and both for the mission', () => {
    const s = stateOf(attemptOf([card(HOSHI)]));
    expect(['anthropology', 'science', 'biology'].map((skill) => s.skill(0, SKILL_INDEX[skill]))).toEqual([0, 0, 1]);
    expect(fails([card(HOSHI)], 'Anthropology, Science, and Cunning>5')).toBe(false);
  });
});

describe(MARQUAY, () => {
  // "3 Archaeology or Integrity>36, or all are stopped": the five of Integrity 40 pass it, and it goes beneath the mission.
  const passed = modelOf('Conflict of Interests')!;
  const honest = Array.from({ length: 4 }, (_, i) => plain(`Honest ${i}`, [9, 5, 5]));
  const needs = '2 Security, 2 Treachery, and Cunning>5';

  it('gains Security and Treachery at a mission with three dilemmas beneath it, and not with two', () => {
    expect(fails([card(MARQUAY, { beneath: 3 })], '2 Security, 2 Treachery, and Cunning>4')).toBe(false);
    expect(fails([card(MARQUAY, { beneath: 2 })], '2 Security, 2 Treachery, and Cunning>4')).toBe(true);
  });

  it('gains them once the third is overcome in the attempt', () => {
    const group = [card(MARQUAY, { beneath: 1 }), ...honest];
    expect(fails(group, needs, [passed])).toBe(true);
    expect(fails(group, needs, [passed, passed])).toBe(false);
    // Facing the next dilemma he has them too.
    const s = stateOf(attemptOf([card(MARQUAY, { beneath: 2 }), ...honest]));
    expect(s.skill(0, SKILL_INDEX.treachery)).toBe(1);
    (s as unknown as { queue: DilemmaModel[] }).queue = [passed];
    s.faceRest();
    s.settleBeforeDilemma();
    expect(s.skill(0, SKILL_INDEX.treachery)).toBe(2);
    expect(s.fork().skill(0, SKILL_INDEX.treachery)).toBe(2);
  });
});

describe(OBRIEN, () => {
  it.each([1, 4])('adds the span %i to each attribute, for a dilemma and for the mission', (span) => {
    const s = stateOf(attemptOf([card(OBRIEN, { span })]));
    expect([INTEGRITY, CUNNING, STRENGTH].map((a) => s.attr(0, a))).toEqual([5 + span, 3 + span, 3 + span]);
    expect(fails([card(OBRIEN, { span })], `Cunning>${2 + span}`)).toBe(false);
    expect(fails([card(OBRIEN, { span })], `Cunning>${3 + span}`)).toBe(true);
  });
});

describe(KORINAS, () => {
  const spy = plain('Spy', [2, 7, 4], { affiliation: 'cardassian', skills: 'Intelligence' });
  const guard = plain('Guard', [2, 7, 4], { affiliation: 'cardassian', skills: 'Security' });
  const stranger = plain('Stranger', [2, 7, 4], { affiliation: 'romulan', skills: 'Intelligence' });
  const group = () => [card(KORINAS), spy, guard, stranger];

  it('adds the own Cunning to the Integrity of herself and of each [Car] Intelligence personnel present', () => {
    const s = stateOf(attemptOf(group()));
    expect([0, 1, 2, 3].map((k) => s.attr(k, INTEGRITY))).toEqual([9, 9, 2, 2]);
    expect([0, 1].map((k) => s.attr(k, CUNNING))).toEqual([6, 7]);
  });

  it('not for the mission, and not once she is stopped', () => {
    expect(fails(group(), 'Integrity>9')).toBe(true);
    const s = stateOf(attemptOf(group()));
    s.stop([0]);
    s.settleBeforeDilemma();
    expect(s.attr(1, INTEGRITY)).toBe(2);
  });

  it('adds the Cunning as the other gains leave it', () => {
    // An invented grant of Cunning +2, listed after hers.
    const helper = {
      ...plain('Helper', [2, 2, 2]),
      grants: [
        { condition: 'facing' as const, skills: [], attrs: [0, 2, 0] as [number, number, number], grant: { affiliation: 'cardassian' } },
      ],
    };
    const s = stateOf(attemptOf([card(KORINAS), spy, helper]));
    expect([s.attr(0, INTEGRITY), s.attr(1, INTEGRITY)]).toEqual([11, 11]);
  });
});

describe(OPAKA, () => {
  // Opaka is 10/7/2, the Vedek 8/3/1 and the soldier 9/4/6.
  const vedek = plain('Vedek', [8, 3, 1], { keywords: 'Vedek.' });
  const soldier = plain('Soldier', [9, 4, 6]);
  const group = (quadrant: string) => [card(OPAKA, { quadrant }), vedek, soldier];

  it('lets each Kai, Prylar and Vedek count Integrity for Cunning and Strength at a [GQ] mission', () => {
    expect(fails(group('g'), 'Cunning>21')).toBe(false); // 10 + 8 + 4
    expect(fails(group('g'), 'Cunning>22')).toBe(true);
    expect(fails(group('g'), 'Strength>23')).toBe(false); // 10 + 8 + 6
    expect(fails(group('g'), 'Strength>24')).toBe(true);
  });

  it('not at another mission', () => {
    expect(fails(group('a'), 'Cunning>14')).toBe(true);
    expect(fails(group('a'), 'Cunning>13')).toBe(false);
  });

  it('counts the higher attribute of each: "may"', () => {
    const clever = plain('Clever', [2, 9, 9], { keywords: 'Prylar.' });
    expect(fails([card(OPAKA, { quadrant: 'g' }), clever], 'Cunning>18')).toBe(false); // 10 + 9
  });

  it("not for a dilemma's requirement, and not once she is stopped", () => {
    const s = stateOf(attemptOf(group('g'), 'Cunning>13'));
    expect(s.requirementTotal(CUNNING)).toBe(14);
    expect(s.meetsWithout([2])).toBe(true);
    expect(s.meetsWithout([0])).toBe(false);
  });
});
