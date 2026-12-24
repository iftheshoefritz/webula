// Issue #2967 (9c-2 of #2798): a ship's gain to the personnel of its crew in an attempt, read on the bot's
// `PilePersonnel` that the practice attempt builds. "A space mission is attempted by all of your unstopped personnel
// aboard your choice of your unstopped ships at that mission" (Rulebook v4, Order – Attempt a Mission, p. 11). The
// cards are read from the card data, on `?fixture=bot-drills` (an attempt at Bilana System, a space mission, aboard a
// crewed ship), with the attempting ship's card replaced by the ship of the test. Each gain is read as the difference
// from the same attempt aboard the fixture's own ship, so the crew's own gains do not matter.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { BOT_GAINS_SHIP } from '../../../lib/practiceDeck';
import { BOT_REVEAL_FIXTURES, pileTableInputOf } from '../../../app/decks/practice/attempt';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { cardDefinitionOf } from '../../../lib/cards';
import { gainHoldsAt, shipCrewGainsOf } from '../../../lib/dilemmaBot/gains';
import { partnerTraitsOf } from '../../../lib/dilemmaBot/simulator';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { attributeOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CENTAUR = 'U.S.S. Centaur Patrolling Ship';
const KURDON = 'Kurdon';
// A [DS9] Federation personnel, a Federation personnel with no [DS9], and a Ferengi with no [DS9].
const KIRA = 'Kira Nerys Starfleet Emissary';
const PICARD = 'Jean-Luc Picard Vintner';
const LETEK = 'Letek';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const base: TableState = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(KIRA, PICARD, LETEK) }).table;
const slot = base.attempt!.missionIndex;
const shipId = base.attempt!.shipId!;
const rowOf = (title: string) => cardData.find((r) => r.originalName === title)!;
const gametextOf = (title: string) => rowOf(title).gametext;
const clauseOf = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

// `t` with the attempting ship's card `ship`, perhaps stopped, and the attempted mission's requirements `requirements`.
const withShip = (
  t: TableState,
  ship: string | null,
  { stopped = false, requirements }: { stopped?: boolean; requirements?: string } = {},
) => ({
  ...t,
  missions: t.missions.map((m, i) =>
    i !== slot
      ? m
      : {
          ...m,
          ...(requirements ? { mission: { ...m.mission!, card: { ...m.mission!.card!, skills: requirements } } } : {}),
          ships: m.ships.map((s) =>
            s.id === shipId
              ? { ...s, ...(ship ? { card: { ...rowOf(ship), name: ship } } : {}), ...(stopped ? { stopped: true } : {}) }
              : s,
          ),
        },
  ),
});
const crewOf = (t: TableState) => t.missions[slot].ships.find((s) => s.id === shipId)!.crew ?? [];
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;

// The bot's attempting personnel `name` on `t`: its facing and its requirement attributes.
const botOf = (t: TableState, name: string) => {
  const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(t, slot, shipId, true));
  const p = attempt.personnel[personnelIds.indexOf(find(crewOf(t), name).id)];
  return { facing: p.attrs, requirement: p.requirementProfile!.attrs };
};
// The change the ship of `t` makes to `name`, against the fixture's own ship with the same mission.
const gainOf = (t: TableState, name: string, unchanged: TableState) => {
  const [a, b] = [botOf(t, name), botOf(unchanged, name)];
  return { facing: a.facing.map((n, k) => n - b.facing[k]), requirement: a.requirement.map((n, k) => n - b.requirement[k]) };
};
const ZERO = { facing: [0, 0, 0], requirement: [0, 0, 0] };

describe('U.S.S. Centaur Patrolling Ship (#2967)', () => {
  // The attempted mission with `n` of the bot's dilemmas beneath it.
  const beneath = (t: TableState, n: number): TableState => {
    const dilemmas = base.dilemmaPile.filter((c) => c.card?.type === 'dilemma').slice(0, n);
    expect(dilemmas).toHaveLength(n);
    return { ...t, missions: t.missions.map((m, i) => (i === slot ? { ...m, underMission: dilemmas } : m)) };
  };
  const ONE = { facing: [1, 1, 1], requirement: [1, 1, 1] };

  it('quotes its clause, a gain to its [DS9] crew at a mission with fewer than four dilemmas beneath', () => {
    expect(gametextOf(CENTAUR)).toContain(clauseOf(CENTAUR).toLowerCase());
    expect(shipCrewGainsOf({ name: CENTAUR }, partnerTraitsOf(rowOf(KIRA)))).toEqual([
      expect.objectContaining({ condition: 'attempting', mission: { maxBeneath: 3 }, attrs: [1, 1, 1] }),
    ]);
    expect(shipCrewGainsOf({ name: CENTAUR }, partnerTraitsOf(rowOf(PICARD)))).toEqual([]);
  });

  it('makes its [DS9] personnel attributes +1 for the attempt with three or fewer dilemmas beneath, and no other', () => {
    for (const n of [0, 3]) {
      const t = beneath(base, n);
      expect(gainOf(withShip(t, CENTAUR), KIRA, t)).toEqual(ONE);
      expect(gainOf(withShip(t, CENTAUR), PICARD, t)).toEqual(ZERO);
      expect(gainOf(withShip(t, CENTAUR), LETEK, t)).toEqual(ZERO);
    }
  });

  it('gives nothing with four dilemmas beneath the mission', () => {
    const t = beneath(base, 4);
    expect(gainOf(withShip(t, CENTAUR), KIRA, t)).toEqual(ZERO);
  });

  it('gives nothing while the ship is stopped', () => {
    expect(gainOf(withShip(base, CENTAUR, { stopped: true }), KIRA, withShip(base, null, { stopped: true }))).toEqual(ZERO);
  });

  it("is the bot's only: the table shows no gain, before or after the attempt", () => {
    const t = { ...withShip(base, CENTAUR), attempt: undefined };
    const kira = find(crewOf(t), KIRA);
    expect(attributeOf(tableReadOf(t).view, modifierCardOf(kira), 'integrity')).toBe(Number(kira.card!.integrity));
  });
});

describe('Kurdon (#2967)', () => {
  const ACQUISITION = 'Acquisition, Navigation, and Cunning>30';
  const TREACHERY = '2 Treachery and Strength>30';
  const CUNNING = { facing: [0, 1, 0], requirement: [0, 1, 0] };

  it('quotes its clause, a gain to its [Fer] crew at a space mission that requires Acquisition or Treachery', () => {
    expect(gametextOf(KURDON)).toContain(clauseOf(KURDON).toLowerCase());
    expect(base.missions[slot].mission?.card?.missiontype).toBe('s');
    expect(shipCrewGainsOf({ name: 'Kurdon *A', originalName: 'Kurdon' }, partnerTraitsOf(rowOf(LETEK)))).toHaveLength(1);
    expect(shipCrewGainsOf({ name: KURDON }, partnerTraitsOf(rowOf(KIRA)))).toEqual([]);
  });

  it('makes its Ferengi Cunning +1 for the attempt at a mission that requires Acquisition or Treachery', () => {
    for (const requirements of [ACQUISITION, TREACHERY]) {
      const t = withShip(base, null, { requirements });
      expect(gainOf(withShip(t, KURDON), LETEK, t)).toEqual(CUNNING);
      expect(gainOf(withShip(t, KURDON), KIRA, t)).toEqual(ZERO);
    }
  });

  it('gives nothing at a mission that requires neither, Bilana System', () => {
    expect(String(base.missions[slot].mission?.card?.skills)).not.toMatch(/acquisition|treachery/i);
    expect(gainOf(withShip(base, KURDON), LETEK, base)).toEqual(ZERO);
  });

  it('holds at a space mission only, the crew of a ship at a planet mission attempting nothing there', () => {
    const [gain] = shipCrewGainsOf({ name: KURDON }, partnerTraitsOf(rowOf(LETEK)));
    expect(gainHoldsAt(gain, { missiontype: 's', requirements: TREACHERY })).toBe(true);
    expect(gainHoldsAt(gain, { missiontype: 'p', requirements: TREACHERY })).toBe(false);
    expect(gainHoldsAt(gain, { missiontype: 's', requirements: 'Treacherous Cunning>30' })).toBe(false);
  });

  it('gives nothing while the ship is stopped', () => {
    const t = withShip(base, null, { requirements: ACQUISITION, stopped: true });
    expect(gainOf(withShip(t, KURDON, { stopped: true }), LETEK, t)).toEqual(ZERO);
  });
});

describe('`?fixture=bot-gains` (#2967)', () => {
  it('deals U.S.S. Centaur as the crewed ship at Bilana System, the first ship of the page deck', () => {
    const deck = practiceFixtureOf('bot-gains')!.deck(cardData);
    expect(BOT_GAINS_SHIP).toBe(CENTAUR);
    expect(extractDrawDeck(deck).find((r) => r.type === 'ship')?.originalName).toBe(CENTAUR);
    expect(practiceFixtureOf('bot-gains')!.extras(cardData)!.lateHand).toEqual([]);
    const plain = practiceFixtureOf('bot-counted')!.deck(cardData);
    expect(extractDrawDeck(plain).find((r) => r.type === 'ship')?.originalName).not.toBe(CENTAUR);
  });

  // The bot counts a ship's gain to its crew only with card text applied (`personnelRowOnTable`), and the setting is off by
  // default: the fixture's attempt applies it, so the page's totals count Kasidy's +1 from the ship.
  it('starts an attempt that applies card text', () => {
    expect(BOT_REVEAL_FIXTURES['bot-gains'].cardText).toBe(true);
  });
});
