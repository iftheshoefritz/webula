// Issue #2966 (9c-1 of #2798): a personnel in the attempt changes the others present. "While this personnel is
// attempting a mission" is the span `attemptingMission` (Rulebook v4, Glossary › attempting missions, p. 16), and the
// personnel present with an attempting personnel are its attempting group ("Other Important Rules" › Present, p. 13).
// The gain is a `SelfGain` with `to`, which the bot's group step `partnerGroupOf` gives each member that passes `to`,
// with the source as its one partner, so a dilemma that stops the source takes the gain away.
import { cardDefinitionOf } from '../../../lib/cards';
import {
  attemptedMissionOf,
  passesPartnerTest,
  personnelGainsOf,
  type AttemptedMission,
  type BotTableFacts,
} from '../../../lib/dilemmaBot/gains';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { partnerGroupOf, partnerTraitsOf } from '../../../lib/dilemmaBot/simulator';
import { tableCountsGain } from '../../../lib/modifiers';
import { ATTRIBUTE_REGISTRY } from '../../../app/decks/practice/attributeModels';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { BOT_GROUP_GAINS_CREW } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MCCOY = 'Leonard H. McCoy Remarkable Man';
const THREE = 'Three of Twelve Specialty Drone';
const SHRAN = 'Shran Exchange Officer';
const KOHLAR = 'Kohlar Pilgrim Commander';
// A unique Starfleet Human, a non-unique Borg, a unique Klingon, a Federation Klingon and a unique Federation Human.
const HOSHI = 'Hoshi Sato Uneasy Educator';
const DRONE = 'Annexation Drone';
const KORATH = 'Korath Duplicitous Tinkerer';
const WORF = 'Worf First Officer';
const PICARD = 'Jean-Luc Picard Vintner';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};
const PLANET_DQ: AttemptedMission = attemptedMissionOf({ missiontype: 'p', quadrant: 'd', points: 30 });
const PLANET_AQ: AttemptedMission = attemptedMissionOf({ missiontype: 'p', quadrant: 'a', points: 30 });
const factsWith = (completedMissions: string[]): BotTableFacts => ({
  completedMissions,
  discardPile: [],
  coreEvents: 0,
  events: [],
  commanded: [],
  hand: 0,
  captives: 0,
});

// The attempting group of `names` as the bot settles it as the attempt starts, and the change of each member's
// Integrity, Cunning and Strength from its printed values.
const groupOf = (names: string[], mission: AttemptedMission = PLANET_AQ, facts?: BotTableFacts) =>
  partnerGroupOf(names.map((n) => pilePersonnelOf(rowOf(n), mission, facts)));
const changes = (names: string[], mission?: AttemptedMission, facts?: BotTableFacts) =>
  Object.fromEntries(groupOf(names, mission, facts).personnel.map((p, i) => [names[i], p.attrs.map((n, a) => n - p.printed.attrs[a])]));
const requirementChanges = (names: string[], mission?: AttemptedMission, facts?: BotTableFacts) =>
  groupOf(names, mission, facts).personnel.map((p) => p.requirementProfile!.attrs.map((n, a) => n - p.printed.attrs[a]));

const gametextOf = (title: string) => rowOf(title).gametext;
const clauseOf = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

describe('a gain to the others present (#2966)', () => {
  it.each([MCCOY, THREE, SHRAN, KOHLAR])('%s quotes its clause, a grant the table does not show', (title) => {
    expect(gametextOf(title)).toContain(clauseOf(title).toLowerCase());
    const [gain] = personnelGainsOf({ name: title });
    expect(gain.grant).toBeDefined();
    expect(tableCountsGain(gainOf(title))).toBe(false);
    expect(ATTRIBUTE_REGISTRY.has(title.toLowerCase())).toBe(false);
  });

  it('counts in the mission-requirements profile too, for the whole attempt', () => {
    expect(requirementChanges([MCCOY, PICARD], PLANET_AQ, factsWith([]))).toEqual([
      [2, 2, 2],
      [2, 2, 2],
    ]);
  });

  it('is held by the source only: a stopped source gives no more', () => {
    const { livePartners } = groupOf([PICARD, MCCOY], PLANET_AQ, factsWith([]));
    // Picard's gain has McCoy (index 1) as its one partner, so `playPileStack` settles it away once McCoy is stopped.
    expect(livePartners).toContainEqual(
      expect.objectContaining({ personnel: 0, gains: [expect.objectContaining({ attrs: [2, 2, 2], partners: [1], count: 1 })] }),
    );
  });
});

function gainOf(title: string) {
  const model = cardDefinitionOf(title)!.abilities[0].model!;
  if (model.concern !== 'modifier') throw new Error('not a modifier');
  return model.row.changes.selfGain!;
}

describe('Leonard H. McCoy Remarkable Man (#2966)', () => {
  it('makes each personnel present attributes +2, he too, while the player has completed no missions', () => {
    expect(changes([MCCOY, PICARD, DRONE], PLANET_AQ, factsWith([]))).toEqual({
      [MCCOY]: [2, 2, 2],
      [PICARD]: [2, 2, 2],
      [DRONE]: [2, 2, 2],
    });
  });

  it('gives nothing once the player has completed a mission', () => {
    expect(changes([MCCOY, PICARD], PLANET_AQ, factsWith(['s']))).toEqual({ [MCCOY]: [0, 0, 0], [PICARD]: [0, 0, 0] });
  });

  it('gives nothing to a group he is not in', () => {
    expect(changes([PICARD, DRONE], PLANET_AQ, factsWith([]))).toEqual({ [PICARD]: [0, 0, 0], [DRONE]: [0, 0, 0] });
  });
});

describe('Three of Twelve Specialty Drone (#2966)', () => {
  it('reads the uniqueness of the card data', () => {
    expect(passesPartnerTest({ unique: true }, partnerTraitsOf(rowOf(PICARD)))).toBe(true);
    expect(passesPartnerTest({ unique: true }, partnerTraitsOf(rowOf(DRONE)))).toBe(false);
  });

  it('makes each unique personnel present attributes +1, she too, and no non-unique one', () => {
    expect(changes([THREE, PICARD, DRONE])).toEqual({ [THREE]: [1, 1, 1], [PICARD]: [1, 1, 1], [DRONE]: [0, 0, 0] });
  });

  it('adds up with a second copy of the gain', () => {
    expect(changes([THREE, MCCOY, PICARD], PLANET_AQ, factsWith([]))[PICARD]).toEqual([3, 3, 3]);
  });
});

describe('Shran Exchange Officer (#2966)', () => {
  it('makes each [SF] Human present Integrity +1, and neither himself, an Andorian, nor a Federation Human', () => {
    expect(changes([SHRAN, HOSHI, PICARD])).toEqual({ [SHRAN]: [0, 0, 0], [HOSHI]: [1, 0, 0], [PICARD]: [0, 0, 0] });
  });
});

describe('Kohlar Pilgrim Commander (#2966)', () => {
  it('makes each Klingon present attributes +1 at a [DQ] mission, he too, of any affiliation', () => {
    expect(changes([KOHLAR, KORATH, WORF, PICARD], PLANET_DQ)).toEqual({
      [KOHLAR]: [1, 1, 1],
      [KORATH]: [1, 1, 1],
      [WORF]: [1, 1, 1],
      [PICARD]: [0, 0, 0],
    });
  });

  it('gives nothing at a mission of another quadrant', () => {
    expect(changes([KOHLAR, KORATH], PLANET_AQ)).toEqual({ [KOHLAR]: [0, 0, 0], [KORATH]: [0, 0, 0] });
  });
});

describe('`?fixture=bot-group-gains` (#2966)', () => {
  it("counts McCoy's +2 to each of the crew and Three of Twelve's +1 to each unique one in the attempt", () => {
    const crew = extractDrawDeck(deckFromTsv(BOT_GROUP_GAINS_CREW.map((n) => `1\t${n}`).join('\n'), cardData));
    const { table } = dealRevealFixtureWithDeck('bot-group-gains', false, { crew });
    const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(table, table.attempt!.missionIndex, table.attempt!.shipId));
    const ship = table.missions[table.attempt!.missionIndex].ships.find((s) => s.id === table.attempt!.shipId)!;
    const names = BOT_GROUP_GAINS_CREW.filter((n) => ship.crew!.some((c) => c.card?.originalName === n));
    expect(names).toEqual(BOT_GROUP_GAINS_CREW);
    for (const c of ship.crew!.filter((c) => c.card?.type === 'personnel' && !c.stopped)) {
      // The change from its profile before the group step, its own gains in (William T. Riker Wistful Admiral's).
      const k = personnelIds.indexOf(c.id);
      const live = attempt.livePartners!.find((l) => l.personnel === k)!;
      const plus = 2 + (String(c.card!.unique).toLowerCase() === 'y' ? 1 : 0);
      const name = c.card!.originalName;
      expect([name, attempt.personnel[k].requirementProfile!.attrs]).toEqual([name, live.baseRequirement.attrs.map((n) => n + plus)]);
    }
  });
});
