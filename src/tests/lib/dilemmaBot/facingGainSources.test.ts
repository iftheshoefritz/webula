// Issue #2972 (batch 10b-2 of #2843, of #2758): a facing gain whose source is a card in play.
//
// Harry Kim Eager to Please (10R066): "While this personnel is facing a dilemma at a [DQ] mission, each of your
// Programming personnel present is attributes +1."
//
// The gain counts against a dilemma and not for the mission's requirements ("While facing a dilemma"), and the personnel
// present are the attempting group ("Other Important Rules" › Present, p. 13).
import { ATTRIBUTE_REGISTRY } from '../../../app/decks/practice/attributeModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { attemptedMissionOf, personnelGainsOf } from '../../../lib/dilemmaBot/gains';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { partnerGroupOf } from '../../../lib/dilemmaBot/simulator';
import { tableCountsGain } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

const HARRY = 'Harry Kim Eager to Please'; // Programming
const NARIK = 'Narik'; // Programming
const PICARD = 'Jean-Luc Picard Vintner'; // no Programming

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};
const DQ = attemptedMissionOf({ missiontype: 'p', quadrant: 'd', points: 30 });
const AQ = attemptedMissionOf({ missiontype: 'p', quadrant: 'a', points: 30 });
type Mission = typeof DQ;
const groupOf = (names: string[], mission: Mission) => partnerGroupOf(names.map((n) => pilePersonnelOf(rowOf(n), mission)));
// The change of each member's Integrity, Cunning and Strength from its printed values, against a dilemma.
const changes = (mission: Mission, ...names: string[]) =>
  Object.fromEntries(groupOf(names, mission).personnel.map((p, i) => [names[i], p.attrs.map((n, a) => n - p.printed.attrs[a])]));
const NONE = [0, 0, 0];
const facingClauseOf = (title: string) => cardDefinitionOf(title)!.abilities.find((a) => a.clause.includes('facing a dilemma'))!;

describe('Harry Kim Eager to Please (#2972)', () => {
  it('quotes its clause, a grant the table does not show', () => {
    const ability = facingClauseOf(HARRY);
    expect(rowOf(HARRY).gametext).toContain(ability.clause.toLowerCase());
    expect(ability).toMatchObject({ is: 'continuous', opens: { while: 'selfAttempting', during: 'facingDilemma' } });
    expect(personnelGainsOf({ name: HARRY })).toEqual([
      expect.objectContaining({ condition: 'facing', mission: { quadrant: 'd' }, grant: expect.anything() }),
    ]);
    if (ability.model?.concern !== 'modifier') throw new Error('not a modifier');
    expect(tableCountsGain(ability.model.row.changes.selfGain!)).toBe(false);
    expect(ATTRIBUTE_REGISTRY.has(HARRY.toLowerCase())).toBe(false);
  });

  it('changes each Programming personnel present, he too, at a [DQ] mission', () => {
    expect(changes(DQ, HARRY, NARIK, PICARD)).toEqual({ [HARRY]: [1, 1, 1], [NARIK]: [1, 1, 1], [PICARD]: NONE });
  });

  it('changes nobody at a mission of another quadrant', () => {
    expect(changes(AQ, HARRY, NARIK, PICARD)).toEqual({ [HARRY]: NONE, [NARIK]: NONE, [PICARD]: NONE });
  });

  it("does not count for the mission's requirements", () => {
    expect(
      groupOf([HARRY, NARIK], DQ).personnel.map((p) => (p.requirementProfile ?? p).attrs.map((n, a) => n - p.printed.attrs[a])),
    ).toEqual([NONE, NONE]);
  });
});
