// Issue #3020: a personnel that lets the group meet the requirements on one attribute with another, for the whole attempt:
// the dilemmas it faces and the mission. "You meet an attribute requirement by totaling all your personnel remaining in
// the attempt" (Rulebook v4, Execute Orders › Checking Mission Requirements, p. 12). "You may": the higher total counts.
import { cardDefinitionOf } from '../../../lib/cards';
import { attemptedMissionOf, personnelGainsOf } from '../../../lib/dilemmaBot/gains';
import { attributeMeeting, groupAttributeMeetsOf } from '../../../lib/dilemmaBot/attributeMeets';
import type { PileAttempt, PilePersonnel, PlayContext } from '../../../lib/dilemmaBot/pile/model';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { PlayState, playPileStack, type Attr } from '../../../lib/dilemmaBot/pile/play';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import { parseRequirementBranches } from '../../../lib/dilemmaBot/requirements';
import { partnerGroupOf, seededRandom } from '../../../lib/dilemmaBot/simulator';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MARTOK = 'Martok Founder False Flag Officer';
const SMILLIE = 'William Smillie Commander in Chief';
const INTEGRITY = 0;
const CUNNING = 1;
const STRENGTH = 2;
const KLINGON_MISSION = attemptedMissionOf({ missiontype: 'p', quadrant: 'a', points: 35, affiliation: '[Fed][Kli]' });
const OTHER_MISSION = attemptedMissionOf({ missiontype: 'p', quadrant: 'a', points: 35, affiliation: '[Fed][Rom]' });

const rowOf = (name: string) => cardData.find((r) => r.originalName === name)!;
const card = (name: string, mission = KLINGON_MISSION) => pilePersonnelOf(rowOf(name), mission);
// An invented personnel with no skill and no text.
const plain = (name: string, [integrity, cunning, strength]: number[], icons = ''): PilePersonnel =>
  pilePersonnelOf({ name, originalName: name, type: 'personnel', cost: 2, integrity, cunning, strength, skills: '', icons } as never);
const attemptOf = (personnel: PilePersonnel[], requirements = 'Cunning>0'): PileAttempt => ({
  personnel,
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
const fails = (personnel: PilePersonnel[], requirements: string) =>
  playPileStack(attemptOf(personnel, requirements), [], seededRandom(1)).fail;

describe('the definitions (#3020)', () => {
  it.each([MARTOK, SMILLIE])('%s quotes its clause', (title) => {
    const [{ clause }] = cardDefinitionOf(title)!.abilities;
    expect(rowOf(title).gametext).toContain(clause.toLowerCase());
  });

  it('name the attributes, and change none', () => {
    expect(personnelGainsOf({ name: MARTOK })).toMatchObject([
      { condition: 'attempting', attrs: [0, 0, 0], meets: { required: [INTEGRITY], by: STRENGTH } },
    ]);
    expect(personnelGainsOf({ name: SMILLIE })).toMatchObject([
      { mission: { missionIcons: ['[kli]'] }, meets: { required: [STRENGTH], by: INTEGRITY, who: { icons: ['[tos]'] } } },
    ]);
    expect(card(MARTOK).attrs).toEqual([2, 6, 8]);
  });
});

describe('Martok Founder False Flag Officer (#3020)', () => {
  // Martok's Integrity is 2 and his Strength 8. With four of Integrity 4 and Strength 8: Integrity 18, Strength 40.
  const warriors = Array.from({ length: 4 }, (_, i) => plain(`Warrior ${i}`, [4, 4, 8]));

  it("meets the mission's Integrity requirement with the Strength total", () => {
    expect(fails([card(MARTOK), ...warriors], 'Integrity>39')).toBe(false);
    expect(fails([card(MARTOK), ...warriors], 'Integrity>40')).toBe(true);
    expect(fails([plain('No text', [2, 6, 8]), ...warriors], 'Integrity>18')).toBe(true);
  });

  it('keeps the Integrity total when it is higher, and the other attributes', () => {
    const honest = Array.from({ length: 4 }, (_, i) => plain(`Honest ${i}`, [8, 4, 1]));
    expect(fails([card(MARTOK), ...honest], 'Integrity>33')).toBe(false);
    expect(fails([card(MARTOK), ...warriors], 'Cunning>22')).toBe(true);
    expect(fails([card(MARTOK), ...warriors], 'Strength>40')).toBe(true);
  });

  it("meets a dilemma's Integrity requirement, each one of the attempt", () => {
    // Conflict of Interests: "3 Archaeology or Integrity>36", or all are stopped.
    const conflict = modelOf('Conflict of Interests')!;
    expect(playPileStack(attemptOf([card(MARTOK), ...warriors]), [conflict, conflict], seededRandom(1)).stopped).toBe(0);
    expect(playPileStack(attemptOf([plain('No text', [2, 6, 8]), ...warriors]), [conflict], seededRandom(1)).stopped).toBe(5);
  });

  it('reaches each kind of requirement check: a total, a group picked at random, and one personnel', () => {
    const s = stateOf(attemptOf([card(MARTOK), ...warriors]));
    const branches = parseRequirementBranches('Integrity>7')!;
    expect(s.requirementTotal(INTEGRITY)).toBe(40);
    expect(s.hasAmong(parseRequirementBranches('Integrity>15')!, [1, 2])).toBe(true);
    expect(s.hasAmong(parseRequirementBranches('Integrity>16')!, [1, 2])).toBe(false);
    expect(s.meetsAlone(branches, 1)).toBe(true);
    expect(s.attrAsRequired(1, INTEGRITY)).toBe(8);
    // The attribute itself is as it was: a check that is no requirement, such as "total Integrity is odd".
    expect(s.attr(1, INTEGRITY)).toBe(4);
    expect(s.totalAttr(INTEGRITY)).toBe(18);
  });

  it('ends when he is stopped, and with the abilities of the personnel', () => {
    const attempt = attemptOf([card(MARTOK), ...warriors], 'Integrity>16');
    const s = stateOf(attempt);
    expect(s.meetsWithout()).toBe(true);
    expect(s.meetsWithout([0])).toBe(false);
    expect(s.meetsWithout([1])).toBe(true);
    s.stop([0]);
    expect(s.requirementTotal(INTEGRITY)).toBe(16);
    expect(s.meetsWithout()).toBe(false);
    const off = stateOf({ ...attempt, modifiers: { abilitiesOff: true } });
    expect(off.requirementTotal(INTEGRITY)).toBe(18);
  });

  it('counts what the attempt changed in the attribute it uses', () => {
    const s = stateOf({ ...attemptOf([card(MARTOK), ...warriors], 'Integrity>44'), modifiers: { attrBonus: 1 } });
    expect(s.requirementTotal(INTEGRITY)).toBe(45);
    expect(s.meetsWithout()).toBe(true);
  });
});

describe('William Smillie Commander in Chief (#3020)', () => {
  // His Integrity is 7 and his Strength 6. The [TOS] personnel have Integrity 8 each, the other one 9.
  const officer = plain('Officer', [8, 5, 3], '[TOS]');
  const other = plain('Other', [9, 5, 3]);

  it('meets a Strength requirement with the Integrity of the [TOS] personnel alone', () => {
    // 7 + 8 + 8 = 23 of Integrity; the Strength of all four is 15, and the Integrity of all four 32.
    const group = [card(SMILLIE), officer, officer, other];
    expect(fails(group, 'Strength>22')).toBe(false);
    expect(fails(group, 'Strength>23')).toBe(true);
  });

  it('only at a [Kli] mission', () => {
    expect(fails([card(SMILLIE, OTHER_MISSION), officer, officer, other], 'Strength>15')).toBe(true);
  });

  it('stays with the group once the partner gains are settled', () => {
    const { personnel } = partnerGroupOf([card(SMILLIE), officer]);
    const meets = groupAttributeMeetsOf(personnel)!;
    expect(meets).toEqual([{ source: 0, required: [STRENGTH], by: INTEGRITY, counts: [true, true] }]);
    expect(attributeMeeting(STRENGTH, 9, meets, [0, 1], (k, a) => personnel[k].attrs[a as Attr])).toBe(15);
    expect(attributeMeeting(CUNNING, 9, meets, [0, 1], (k, a) => personnel[k].attrs[a as Attr])).toBe(9);
  });
});
