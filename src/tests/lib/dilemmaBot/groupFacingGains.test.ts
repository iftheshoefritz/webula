// Issue #2971 (batch 10b-1 of #2843, of #2758): a personnel that changes others present while it faces a dilemma.
//
// Kang Vigilant Commander (12R089): "While facing a dilemma, each of your Klingons present is Integrity +2."
// Koloth Ingratiating Captain (12R091): "While facing a dilemma, each of your Klingons present is Cunning +2."
// Kor Courageous Governor (12R092): "While facing a dilemma, each of your Klingons present is Strength +1."
// Chakotay Freedom Fighter (2R120): "While this personnel is facing a dilemma, each of your other [Maq] personnel present
// is attributes +1."
//
// The gain is a `SelfGain` with `to` (#2966) for the span `facingDilemma`: it counts against a dilemma and not for the
// mission's requirements, and a dilemma that stops the source takes it away. The personnel present are the attempting
// group ("Other Important Rules" › Present, p. 13).
import { ATTRIBUTE_REGISTRY } from '../../../app/decks/practice/attributeModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { attemptedMissionOf, personnelGainsOf } from '../../../lib/dilemmaBot/gains';
import { LAB_TABLE } from '../../../lib/dilemmaBot/pile/labAttempt';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { playPileStack } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { partnerGroupOf, seededRandom } from '../../../lib/dilemmaBot/simulator';
import { tableCountsGain } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

const KANG = 'Kang Vigilant Commander';
const KOLOTH = 'Koloth Ingratiating Captain';
const KOR = 'Kor Courageous Governor';
const CHAKOTAY = 'Chakotay Freedom Fighter';
const WORF = 'Worf First Officer'; // a Federation Klingon
const DRONE = 'Annexation Drone';
const MAQUIS = 'Santos Squad Leader'; // [Maq]
const HUMAN = 'Jean-Luc Picard Vintner'; // a Federation Human with no [Maq]

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};
const MISSION = attemptedMissionOf({ missiontype: 'p', quadrant: 'a', points: 30 });
const groupOf = (names: string[]) => partnerGroupOf(names.map((n) => pilePersonnelOf(rowOf(n), MISSION)));
// The change of each member's Integrity, Cunning and Strength from its printed values, against a dilemma.
const changes = (...names: string[]) =>
  Object.fromEntries(groupOf(names).personnel.map((p, i) => [names[i], p.attrs.map((n, a) => n - p.printed.attrs[a])]));
const requirementChanges = (...names: string[]) =>
  groupOf(names).personnel.map((p) => (p.requirementProfile ?? p).attrs.map((n, a) => n - p.printed.attrs[a]));
const NONE = [0, 0, 0];
const facingClauseOf = (title: string) => cardDefinitionOf(title)!.abilities.find((a) => a.clause.includes('facing a dilemma'))!;

describe('a facing gain to the others present (#2971)', () => {
  it.each([KANG, KOLOTH, KOR, CHAKOTAY])('%s quotes its clause, a grant the table does not show', (title) => {
    const ability = facingClauseOf(title);
    expect(rowOf(title).gametext).toContain(ability.clause.toLowerCase());
    expect(ability).toMatchObject({ is: 'continuous', opens: { while: 'selfAttempting', during: 'facingDilemma' } });
    expect(personnelGainsOf({ name: title })).toEqual([expect.objectContaining({ condition: 'facing', grant: expect.anything() })]);
    if (ability.model?.concern !== 'modifier') throw new Error('not a modifier');
    expect(tableCountsGain(ability.model.row.changes.selfGain!)).toBe(false);
    expect(ATTRIBUTE_REGISTRY.has(title.toLowerCase())).toBe(false);
  });

  it.each([
    [KANG, [2, 0, 0]],
    [KOLOTH, [0, 2, 0]],
    [KOR, [0, 0, 1]],
  ])('%s changes each Klingon present, he too, of any affiliation, and nobody else', (title, change) => {
    expect(changes(title, WORF, HUMAN)).toEqual({ [title]: change, [WORF]: change, [HUMAN]: NONE });
    expect(changes(WORF, HUMAN)).toEqual({ [WORF]: NONE, [HUMAN]: NONE });
  });

  it('adds the three Klingons up', () => {
    expect(changes(KANG, KOLOTH, KOR, WORF)[WORF]).toEqual([2, 2, 1]);
  });

  it("changes each other [Maq] personnel for Chakotay, never himself but for another copy's gain", () => {
    expect(changes(CHAKOTAY, MAQUIS, HUMAN)).toEqual({ [CHAKOTAY]: NONE, [MAQUIS]: [1, 1, 1], [HUMAN]: NONE });
    const { personnel } = groupOf([CHAKOTAY, CHAKOTAY, MAQUIS]);
    expect(personnel.map((p) => p.attrs[0] - p.printed.attrs[0])).toEqual([1, 1, 2]);
  });

  it("does not count for the mission's requirements", () => {
    expect(requirementChanges(KANG, WORF)).toEqual([NONE, NONE]);
    expect(requirementChanges(CHAKOTAY, MAQUIS)).toEqual([NONE, NONE]);
  });

  it('ends when its source is stopped: his Klingons are settled again without him', () => {
    const { livePartners } = groupOf([WORF, KANG]);
    expect(livePartners).toContainEqual(
      expect.objectContaining({
        personnel: 0,
        gains: [expect.objectContaining({ attrs: [2, 0, 0], attempting: false, partners: [1], count: 1 })],
      }),
    );
  });

  // Conflict of Interests: "Unless you have 3 Archaeology or Integrity>36, all your personnel are stopped."
  it('meets a dilemma that the group fails without him', () => {
    const stopsAll = (names: string[]) => {
      const { personnel, livePartners } = groupOf(names);
      const attempt = {
        personnel,
        livePartners,
        requirements: [],
        mission: { kind: 'planet' as const, points: 30, span: 2, nebula: false },
        table: LAB_TABLE,
        choice: 'best' as const,
      };
      return playPileStack(attempt, [REGISTRY.get('Conflict of Interests')!], seededRandom(1)).stopped === names.length;
    };
    const integrityOf = (names: string[]) => names.reduce((sum, n) => sum + Number(rowOf(n).integrity), 0);
    // Klingons to a printed Integrity of 33 to 36 with Kang, which his +2 to each of them takes past 36.
    const group = [KANG, WORF, WORF, WORF, WORF];
    const printed = integrityOf(group);
    expect(printed).toBeLessThanOrEqual(36);
    expect(printed + 2 * group.length).toBeGreaterThan(36);
    expect(stopsAll(group)).toBe(false);
    expect(stopsAll([KOR, ...group.slice(1)])).toBe(true);
  });
});
