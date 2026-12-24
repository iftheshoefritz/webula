// Issue #2972 (10b-2 of #2843, of #2758): a facing gain whose source is not the attempting personnel, read on the bot's
// `PilePersonnel` that the practice attempt builds, on `?fixture=bot-drills` (an attempt at Bilana System, a space
// mission, aboard a crewed ship).
//
// Data's Emotion Chip (8R021): "While facing a dilemma, each Android present is Integrity +2 and Cunning -1." An
// equipment aboard the attempting ship ("Other Important Rules" › Present, p. 13).
// Boothby Groundskeeper (8C072): "Each of your Cadets is attributes +1 while he or she is facing a dilemma." Boothby need
// not attempt, but must be unstopped: "You cannot use the game text … of any of your personnel … that are stopped"
// (Glossary › stopped, p. 20).
//
// Each gain counts against a dilemma, not for the mission's requirements. It is read as the difference from the same
// attempt with the source left out, so the crew's own gains do not matter.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { cardDefinitionOf } from '../../../lib/cards';
import { commandedGainsOf, personnelGainsOf, presentEquipmentGainsOf } from '../../../lib/dilemmaBot/gains';
import { partnerTraitsOf } from '../../../lib/dilemmaBot/simulator';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { attributeOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CHIP = "Data's Emotion Chip";
const BOOTHBY = 'Boothby Groundskeeper';
const LAL = 'Lal Beloved'; // an Android
const NOG = 'Nog Eager Cadet'; // a Cadet
const PICARD = 'Jean-Luc Picard Vintner'; // a Human, no Cadet

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const rowOf = (title: string) => cardData.find((r) => r.originalName === title)!;
const base: TableState = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(LAL, NOG, PICARD, CHIP, BOOTHBY) }).table;
const slot = base.attempt!.missionIndex;
const shipId = base.attempt!.shipId!;
const crewOf = (t: TableState) => t.missions[slot].ships.find((s) => s.id === shipId)!.crew ?? [];
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name);
const other = slot === 0 ? 1 : 0;

// `t` with the card `name` out of the crew: gone, or, with `to`, in the away team of another mission, perhaps stopped.
const moved = (t: TableState, name: string, to?: { stopped?: boolean }): TableState => {
  const card = find(crewOf(t), name)!;
  return {
    ...t,
    missions: t.missions.map((m, i) =>
      i === slot
        ? { ...m, ships: m.ships.map((s) => (s.id === shipId ? { ...s, crew: (s.crew ?? []).filter((c) => c.id !== card.id) } : s)) }
        : i === other && to
          ? { ...m, awayTeam: [...m.awayTeam, { ...card, ...(to.stopped ? { stopped: true } : {}) }] }
          : m,
    ),
  };
};
const stopped = (t: TableState, name: string): TableState => {
  const id = find(crewOf(t), name)!.id;
  return {
    ...t,
    missions: t.missions.map((m, i) =>
      i !== slot
        ? m
        : {
            ...m,
            ships: m.ships.map((s) =>
              s.id === shipId ? { ...s, crew: s.crew!.map((c) => (c.id === id ? { ...c, stopped: true } : c)) } : s,
            ),
          },
    ),
  };
};

// The bot's attempting personnel `name` on `t`: its facing and its requirement attributes.
const botOf = (t: TableState, name: string) => {
  const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(t, slot, shipId, true));
  const k = personnelIds.indexOf(find(crewOf(t), name)!.id);
  expect(k).toBeGreaterThanOrEqual(0);
  const p = attempt.personnel[k];
  return { facing: p.attrs, requirement: p.requirementProfile!.attrs };
};
const gainOf = (t: TableState, name: string, without: TableState) => {
  const [a, b] = [botOf(t, name), botOf(without, name)];
  return { facing: a.facing.map((n, k) => n - b.facing[k]), requirement: a.requirement.map((n, k) => n - b.requirement[k]) };
};
const ZERO = { facing: [0, 0, 0], requirement: [0, 0, 0] };
const ONE = { facing: [1, 1, 1], requirement: [0, 0, 0] };

describe("Data's Emotion Chip (#2972)", () => {
  const without = moved(base, CHIP);

  it('quotes its clause, a facing gain to each Android present', () => {
    const [ability] = cardDefinitionOf(CHIP)!.abilities;
    expect(rowOf(CHIP).gametext).toContain(ability.clause.toLowerCase());
    expect(presentEquipmentGainsOf({ name: CHIP }, partnerTraitsOf(rowOf(LAL)))).toEqual([
      expect.objectContaining({ condition: 'facing', attrs: [2, -1, 0] }),
    ]);
    expect(presentEquipmentGainsOf({ name: CHIP }, partnerTraitsOf(rowOf(PICARD)))).toEqual([]);
  });

  it('makes each Android aboard Integrity +2 and Cunning -1 against a dilemma, and nobody else', () => {
    expect(gainOf(base, LAL, without)).toEqual({ facing: [2, -1, 0], requirement: [0, 0, 0] });
    expect(gainOf(base, PICARD, without)).toEqual(ZERO);
  });

  it('gives nothing from another group', () => {
    expect(gainOf(moved(base, CHIP, {}), LAL, without)).toEqual(ZERO);
  });

  it("is the bot's only: the table shows no gain", () => {
    const t = { ...base, attempt: undefined };
    const lal = find(crewOf(t), LAL)!;
    expect(attributeOf(tableReadOf(t).view, modifierCardOf(lal), 'integrity')).toBe(Number(lal.card!.integrity));
  });
});

describe('Boothby Groundskeeper (#2972)', () => {
  const without = moved(base, BOOTHBY);

  it('quotes its clause, a facing gain to each Cadet he commands', () => {
    const [ability] = cardDefinitionOf(BOOTHBY)!.abilities;
    expect(rowOf(BOOTHBY).gametext).toContain(ability.clause.toLowerCase());
    expect(personnelGainsOf({ name: BOOTHBY })).toEqual([expect.objectContaining({ condition: 'facing', grant: { traits: ['cadet'] } })]);
    expect(commandedGainsOf({ name: BOOTHBY }, partnerTraitsOf(rowOf(NOG)))).toEqual([
      expect.objectContaining({ condition: 'facing', attrs: [1, 1, 1] }),
    ]);
    expect(commandedGainsOf({ name: BOOTHBY }, partnerTraitsOf(rowOf(PICARD)))).toEqual([]);
  });

  it('makes each Cadet attributes +1 against a dilemma, Boothby attempting with him', () => {
    expect(gainOf(base, NOG, without)).toEqual(ONE);
    expect(gainOf(base, PICARD, without)).toEqual(ZERO);
  });

  it('makes each Cadet attributes +1 with Boothby at another mission, unstopped', () => {
    expect(gainOf(moved(base, BOOTHBY, {}), NOG, without)).toEqual(ONE);
    expect(gainOf(moved(base, BOOTHBY, { stopped: true }), NOG, without)).toEqual(ZERO);
  });

  it('gives nothing while Boothby is stopped', () => {
    expect(gainOf(stopped(base, BOOTHBY), NOG, without)).toEqual(ZERO);
  });
});
