// Issue #2973 (batch 10b-3 of #2843, of #2758): new conditions of a personnel's own gain while it faces a dilemma.
//
// Tal Celes Imprecise Analyst (34V034): "While this personnel is facing a dilemma, if your corresponding Commander is
// present and aboard his or her ship, this personnel is attributes +2." A partner of her attempting group aboard the ship
// it is the Commander of ("Commander: <ship>", Glossary › Commander, p. 16): the table marks it (`commandsItsShip`), and
// the lab, which has no ship, takes a "Commander:" keyword for it.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { cardDefinitionOf } from '../../../lib/cards';
import { attemptedMissionOf, personnelGainsOf } from '../../../lib/dilemmaBot/gains';
import { labRowOf } from '../../../lib/dilemmaBot/pile/labAttempt';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { partnerGroupOf } from '../../../lib/dilemmaBot/simulator';
import { tableCountsGain } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TAL = 'Tal Celes Imprecise Analyst';
const JANEWAY = 'Kathryn Janeway Forceful Captain'; // Commander: U.S.S. Voyager.
const PICARD = 'Jean-Luc Picard Vintner'; // no Commander keyword
const VOYAGER = 'U.S.S. Voyager Home Away From Home';
const GALAXY = 'U.S.S. Galaxy'; // no game text, and no personnel of the fixture's crew is its Commander

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};
const clauseOf = (title: string) => cardDefinitionOf(title)!.abilities.find((a) => a.clause.includes('facing a dilemma'))!;
const NONE = [0, 0, 0];

describe('Tal Celes Imprecise Analyst (#2973)', () => {
  it('quotes her clause, a facing gain the table does not show', () => {
    const ability = clauseOf(TAL);
    expect(rowOf(TAL).gametext).toContain(ability.clause.toLowerCase());
    if (ability.model?.concern !== 'modifier') throw new Error('not a modifier');
    expect(tableCountsGain(ability.model.row.changes.selfGain!)).toBe(false);
    expect(personnelGainsOf({ name: TAL })).toEqual([
      expect.objectContaining({ condition: 'facing', partner: { anyOf: [{ commandsItsShip: true }], count: 1 } }),
    ]);
  });

  describe('in the dilemma lab, where a Commander is taken to be aboard his ship', () => {
    const MISSION = attemptedMissionOf({ missiontype: 's', quadrant: 'a', points: 30 });
    const groupOf = (names: string[]) =>
      partnerGroupOf(names.map((n) => pilePersonnelOf(labRowOf({ ...rowOf(n), gains: personnelGainsOf(rowOf(n)) }), MISSION)));
    const talOf = (names: string[]) => {
      const p = groupOf(names).personnel[names.indexOf(TAL)];
      return {
        facing: p.attrs.map((n, a) => n - p.printed.attrs[a]),
        requirement: p.requirementProfile!.attrs.map((n, a) => n - p.printed.attrs[a]),
      };
    };

    it('is attributes +2 against a dilemma with a Commander in the crew, not for the mission requirements', () => {
      expect(talOf([TAL, JANEWAY])).toEqual({ facing: [2, 2, 2], requirement: NONE });
    });

    it('gains nothing with no Commander, or alone', () => {
      expect(talOf([TAL, PICARD]).facing).toEqual(NONE);
      expect(talOf([TAL]).facing).toEqual(NONE);
    });

    it('is settled again before each dilemma, so a stopped Commander takes it away', () => {
      const { personnel, livePartners } = groupOf([TAL, JANEWAY]);
      expect(livePartners).toHaveLength(1);
      expect(livePartners![0].gains[0]).toMatchObject({ attempting: false, partners: [1], count: 1 });
      expect(personnel[0].attrs[0]).toBe(Number(rowOf(TAL).integrity) + 2);
    });
  });

  describe('at the practice table, a crew aboard a ship (?fixture=bot-drills)', () => {
    const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
    const base: TableState = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(TAL, JANEWAY) }).table;
    const slot = base.attempt!.missionIndex;
    const shipId = base.attempt!.shipId!;
    const withShip = (t: TableState, ship: string) => ({
      ...t,
      missions: t.missions.map((m, i) =>
        i !== slot ? m : { ...m, ships: m.ships.map((s) => (s.id === shipId ? { ...s, card: { ...rowOf(ship), name: ship } } : s)) },
      ),
    });
    const crewOf = (t: TableState) => t.missions[slot].ships.find((s) => s.id === shipId)!.crew ?? [];
    const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
    const talOf = (t: TableState, cardText = true) => {
      const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(t, slot, shipId, cardText));
      const p = attempt.personnel[personnelIds.indexOf(find(crewOf(t), TAL).id)];
      return {
        facing: p.attrs.map((n, a) => n - p.printed.attrs[a]),
        requirement: p.requirementProfile!.attrs.map((n, a) => n - p.printed.attrs[a]),
      };
    };

    it('is attributes +2 aboard U.S.S. Voyager with Janeway, its Commander, in the crew', () => {
      expect(crewOf(base).map((c) => c.card?.originalName)).toEqual(expect.arrayContaining([TAL, JANEWAY]));
      expect(talOf(withShip(base, VOYAGER))).toEqual({ facing: [2, 2, 2], requirement: NONE });
      // The bot reads her own gains whether or not card text applies to attributes.
      expect(talOf(withShip(base, VOYAGER), false).facing).toEqual([2, 2, 2]);
    });

    it('gains nothing aboard a ship no personnel of the crew is the Commander of', () => {
      expect(talOf(withShip(base, GALAXY)).facing).toEqual(NONE);
      expect(talOf(withShip(base, GALAXY), false).facing).toEqual(NONE);
    });
  });
});
