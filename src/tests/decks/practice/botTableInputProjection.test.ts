// Issue #1879: `pileTableInputOf` and `botTableFactsOf` are projections of the table view. A frozen
// copy of the builders of before, which walked the `TableState` themselves, is the reference: on the
// tables of the bot fixtures, and on tables with a stopped personnel, Sphere 117, Crescent Nebula and a
// named Roadblock, the projections give deep-equal results.
import { BOT_REVEAL_FIXTURES, botTableFactsOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { attemptingCards, CardInstance, createCardInstances, TableState } from '../../../app/decks/practice/tableReducer';
import { personnelAttributesOnTable, shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { rowCardTitleOf } from '../../../lib/cardTitle';
import { addedRequirements, requirementTextWith } from '../../../lib/requirementRules';
import { BotTableFacts, PartnerTraits } from '../../../lib/dilemmaBot/gains';
import { pileTitleOf } from '../../../lib/dilemmaBot/pile/registry';
import { partnerTraitsOf } from '../../../lib/dilemmaBot/simulator';
import { pileAttemptOf, type PileTableInput } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { SKILL_INDEX } from '../../../lib/dilemmaBot/requirements';
import { cardData, dealBotFixture, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// ---- The reference: the builders as they were before #1879. ----

function oldPersonnelRow(table: TableState, card: CardInstance): CardInstance['card'] {
  if (card.card?.type !== 'personnel') return card.card;
  return { ...card.card, ...personnelAttributesOnTable(table, card) };
}

function oldShipRow(table: TableState, ship: CardInstance): CardInstance['card'] {
  if (!ship.card) return ship.card;
  return { ...ship.card, range: shipRangeOnTable(table, ship), ...shipAttributesOnTable(table, ship) };
}

// The points of the fixtures' one mission whose text changes them (#2926): Bilana System is worth 10 more, 40, in an attempt
// aboard a ship with a printed attribute over 8, U.S.S. Relativity's Weapons 9. Written out here, not read from its row.
function withBilanaPoints(card: CardInstance['card'], ship: CardInstance | undefined): CardInstance['card'] {
  const over = !!ship?.card && [ship.card.range, ship.card.weapons, ship.card.shields].some((n) => Number(n) > 8);
  return over && card.originalName === 'Bilana System Evaluate Soliton Wave' ? { ...card, points: '40' } : card;
}

// The mark of #2973 on a personnel aboard the ship its "Commander:" keyword names. Written out here on the printed keywords
// and the ship's title, not read from `isCommanderOf`.
function withCommand(card: CardInstance['card'], ship: CardInstance | undefined): CardInstance['card'] {
  if (!ship?.card || card?.type !== 'personnel') return card;
  const named = String(card.keywords ?? '')
    .toLowerCase()
    .match(/commander:\s*([^,]*?)\.?\s*$/)?.[1];
  return named && rowCardTitleOf(ship.card).replace(/\.$/, '') === named ? { ...card, commandsItsShip: true } : card;
}

function oldMissionRow(table: TableState, missionIndex: number, ship: CardInstance | undefined): CardInstance['card'] | undefined {
  const printed = table.missions[missionIndex]?.mission?.card;
  if (!printed) return printed;
  const card = withBilanaPoints(printed, ship);
  const added = addedRequirements(table.missions.map((s) => s.mission?.card))[missionIndex];
  return added.length ? { ...card, skills: requirementTextWith(String(card.skills ?? ''), added) } : card;
}

// The Sphere 117 helpers of before #2111, frozen: its keyword change is now a row of its definition.
const isSphere117 = (card: { originalName?: string } | null | undefined) => card?.originalName === 'Sphere 117 Renegade Borg Sphere';
const sphere117Holds = (hasSphere: boolean, quadrants: string[]) => hasSphere && quadrants.length > 0 && quadrants.every((q) => q === 'd');
function asSphere117Dissident(traits: PartnerTraits): PartnerTraits {
  if (!traits.keywords.includes('drone')) return traits;
  const keywords = traits.keywords.filter((k) => k !== 'drone');
  return { ...traits, keywords: keywords.includes('dissident') ? keywords : [...keywords, 'dissident'] };
}

function oldBotTableFactsOf(table: TableState): BotTableFacts {
  const sphere = sphere117Holds(
    table.missions.some((s) => s.ships.some((ship) => isSphere117(ship.card))),
    table.missions.flatMap((s) => (s.mission?.card ? [String(s.mission.card.quadrant ?? '')] : [])),
  );
  return {
    completedMissions: table.missions.flatMap((s) => (s.completed && s.mission?.card ? [String(s.mission.card.missiontype)] : [])),
    discardPile: table.discard.flatMap((c) => (c.card ? [{ ...partnerTraitsOf(c.card), type: String(c.card.type) }] : [])),
    events: table.core.flatMap((c) => (c.card?.type === 'event' ? [{ ...partnerTraitsOf(c.card), type: 'event' }] : [])),
    coreEvents: table.core.filter((c) => c.card?.type === 'event').length,
    hand: table.hand.length,
    captives: table.brig.filter((c) => c.card?.type === 'personnel').length,
    commanded: table.missions
      .flatMap((s) => [...s.awayTeam, ...s.ships.flatMap((ship) => ship.crew ?? [])])
      .flatMap((c) => (c.card?.type === 'personnel' ? [partnerTraitsOf(c.card)] : []))
      .map((traits) => (sphere ? asSphere117Dissident(traits) : traits)),
  };
}

const oldConsumeTitles = (table: TableState) => [
  ...new Set(
    [...table.dilemmaPile, ...table.dilemmaHand, ...table.dilemmaStack].flatMap((c) =>
      /consume/i.test(String(c.card?.keywords ?? '')) ? [pileTitleOf(String(c.card!.originalName))] : [],
    ),
  ),
];

function oldPileTableInputOf(table: TableState, missionIndex: number, shipId?: string): PileTableInput {
  const slot = table.missions[missionIndex];
  const ship = slot?.ships.find((s) => s.id === shipId);
  // At a planet attempt (#3310), the unstopped personnel of each crew at the mission, read straight from the ships.
  const aboardShips = shipId
    ? []
    : (slot?.ships ?? [])
        .map((s) => ({
          id: s.id,
          name: String(s.card?.originalName ?? ''),
          crew: (s.crew ?? []).filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ card: c.card, id: c.id })),
        }))
        .filter((s) => s.crew.length);
  return {
    cards: (attemptingCards(table, missionIndex, shipId) ?? []).map((c) => ({
      ...c,
      card: withCommand(oldPersonnelRow(table, c), ship),
    })),
    mission: oldMissionRow(table, missionIndex, ship),
    ship: ship && oldShipRow(table, ship),
    placedOn: (slot?.mission?.placedOn ?? []).map((c) => c.card),
    // The cards on the attempting ship (#2187), read straight from the ship.
    ...(ship?.placedOn?.length ? { placedOnShip: ship.placedOn.map((c) => c.card) } : {}),
    // The names of the Self-Replicating Roadblocks on the mission card (#1789), as the old title test read them.
    returnedHere: Array.from(
      new Set(
        (slot?.mission?.placedOn ?? []).flatMap((c) =>
          rowCardTitleOf(c.card) === 'self-replicating roadblock' && c.named ? [c.named] : [],
        ),
      ),
    ),
    underMission: (slot?.underMission ?? []).map((c) => c.card),
    missions: table.missions.map((s) => ({ mission: s.mission?.card, completed: s.completed, under: s.underMission.map((c) => c.card) })),
    hand: table.hand.map((c) => c.card),
    discard: table.discard.map((c) => c.card),
    turn: table.turn,
    score: table.score,
    facts: oldBotTableFactsOf(table),
    core: table.core.map((c) => c.card),
    commanded: table.missions.flatMap((s) => [...s.awayTeam, ...s.ships.flatMap((ship) => ship.crew ?? [])]).map((c) => c.card),
    shipsAtMission: (slot?.ships ?? []).map((ship) => ({ staffed: (ship.crew ?? []).some((c) => c.card?.type === 'personnel') })),
    drawDeck: table.drawDeck.map((c) => c.card),
    dilemmaPile: table.dilemmaPile.map((c) => c.card),
    // The titles of the Consume dilemmas of the bot (#2824).
    ...(oldConsumeTitles(table).length ? { consumeTitles: oldConsumeTitles(table) } : {}),
    ...(table.botPile?.affiliations ? { botAffiliations: table.botPile.affiliations } : {}),
    ...(table.botPile?.missions ? { botMissions: table.botPile.missions } : {}),
    ...(table.botPile?.songCards ? { botSongCards: table.botPile.songCards } : {}),
    ...(aboardShips.length ? { aboardShips } : {}),
  };
}

// `cards` on its declared fields: the old builder handed whole `CardInstance`s, whose other fields the bot never reads.
const declared = (input: PileTableInput) => ({
  ...input,
  cards: input.cards.map((c) => ({ id: c.id, card: c.card, stopped: !!c.stopped })),
});

function expectSame(table: TableState, missionIndex: number, shipId?: string) {
  expect(declared(pileTableInputOf(table, missionIndex, shipId))).toEqual(declared(oldPileTableInputOf(table, missionIndex, shipId)));
  expect(botTableFactsOf(table)).toEqual(oldBotTableFactsOf(table));
}

const attemptAt = (table: TableState) => {
  if (!table.attempt) throw new Error('no attempt');
  return [table.attempt.missionIndex, table.attempt.shipId] as const;
};

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};

const botLabel = () => dealRevealFixtureWithDeck('bot-label').table;

describe('the bot table input is a projection of the table view (#1879)', () => {
  it('matches on ?fixture=bot, at every mission slot and every ship', () => {
    const table = dealBotFixture();
    table.missions.forEach((slot, i) => {
      expectSame(table, i);
      for (const ship of slot.ships) expectSame(table, i, ship.id);
    });
  });

  it.each(Object.keys(BOT_REVEAL_FIXTURES))('matches on ?fixture=%s, at the attempted slot', (fixture) => {
    const extras =
      fixture === 'bot-select-again' ? { core: [rowNamed("Let's Try That Again, Shall We?")], hand: [rowNamed('Dessert Disaster')] } : {};
    const table = dealRevealFixtureWithDeck(fixture, true, extras).table;
    expectSame(table, ...attemptAt(table));
  });

  it('keeps the stopped personnel in both `commanded`', () => {
    const base = botLabel();
    const stop = (c: CardInstance, i: number) => (i === 0 ? { ...c, stopped: true } : c);
    const table: TableState = {
      ...base,
      missions: base.missions.map((s) => ({
        ...s,
        awayTeam: s.awayTeam.map(stop),
        ships: s.ships.map((ship) => ({ ...ship, crew: (ship.crew ?? []).map(stop) })),
      })),
    };
    expect(table.missions.some((s) => s.awayTeam.some((c) => c.stopped))).toBe(true);
    expectSame(table, ...attemptAt(table));
    expectSame(table, 0);
  });

  it('reads a Drone as a Dissident while Sphere 117 holds', () => {
    const base = botLabel();
    const [sphere] = createCardInstances([rowNamed('Sphere 117 Renegade Borg Sphere')], 'up');
    const drone = cardData.find((r) => r.type === 'personnel' && /drone/.test(r.keywords) && /borg/.test(r.affiliation));
    expect(drone).toBeDefined();
    const [droneCard] = createCardInstances([drone], 'up');
    const table: TableState = {
      ...base,
      missions: base.missions.map((s, i) => ({
        ...s,
        mission: s.mission && { ...s.mission, card: { ...s.mission.card, quadrant: 'd' } },
        ...(i === 1 ? { ships: [...s.ships, { ...sphere, crew: [droneCard] }] } : {}),
      })),
    };
    const facts = botTableFactsOf(table);
    expect(facts.commanded.some((t) => /dissident/i.test(String(t.keywords)))).toBe(true);
    expectSame(table, ...attemptAt(table));
  });

  it('carries the requirements Crescent Nebula adds on the mission row', () => {
    const base = botLabel();
    const [nebula] = createCardInstances([rowNamed('Crescent Nebula Take Out the Trash')], 'up');
    const table: TableState = { ...base, missions: base.missions.map((s, i) => (i === 4 ? { ...s, mission: nebula } : s)) };
    const [missionIndex, shipId] = attemptAt(table);
    const old = oldPileTableInputOf(table, missionIndex, shipId);
    expect(old.mission).not.toBe(table.missions[missionIndex].mission?.card);
    expectSame(table, missionIndex, shipId);
  });

  it('reads `returnedHere` from a named Roadblock on the mission card', () => {
    const base = botLabel();
    const [missionIndex, shipId] = attemptAt(base);
    const [roadblock] = createCardInstances([rowNamed('Self-Replicating Roadblock')], 'up');
    const table: TableState = {
      ...base,
      missions: base.missions.map((s, i) =>
        i === missionIndex && s.mission
          ? { ...s, mission: { ...s.mission, placedOn: [...(s.mission.placedOn ?? []), { ...roadblock, named: 'Wavefront' }] } }
          : s,
      ),
    };
    expect(pileTableInputOf(table, missionIndex, shipId).returnedHere).toEqual(['Wavefront']);
    expectSame(table, missionIndex, shipId);
  });
});

// #2110: the row the bot reads leaves out the personnel's own gain rows, which the bot counts itself, so a partner
// gain counts once.
describe("the bot counts a personnel's own partner gain once", () => {
  const maddoxIn = () => {
    const base = botLabel();
    const [missionIndex, shipId] = attemptAt(base);
    const android = cardData.find((r) => r.type === 'personnel' && /android/.test(String(r.species)) && !/maddox/i.test(r.originalName));
    expect(android).toBeDefined();
    const [maddox, partner] = createCardInstances([rowNamed('Bruce Maddox Chair of Robotics'), android], 'up');
    const add = (cards: CardInstance[]) => [...cards, maddox, partner];
    const table: TableState = {
      ...base,
      missions: base.missions.map((s, i) =>
        i !== missionIndex
          ? s
          : shipId === undefined
            ? { ...s, awayTeam: add(s.awayTeam) }
            : { ...s, ships: s.ships.map((ship) => (ship.id === shipId ? { ...ship, crew: add(ship.crew ?? []) } : ship)) },
      ),
    };
    return { table, missionIndex, shipId, maddox };
  };

  it('with the card text', () => {
    const { table, missionIndex, shipId, maddox } = maddoxIn();
    // The table shows his gain.
    expect(personnelAttributesOnTable(table, maddox)).toEqual({ integrity: 5, cunning: 7, strength: 6 });
    const input = pileTableInputOf(table, missionIndex, shipId);
    const row = input.cards.find((c) => c.id === maddox.id)?.card;
    expect([row?.integrity, row?.cunning, row?.strength].map(Number)).toEqual([4, 6, 5]);
    expect(String(row?.skills)).not.toMatch(/exobiology|science/i);
    const bot = pileAttemptOf(input).attempt.personnel.find((p) => p.name === 'Bruce Maddox Chair of Robotics');
    expect(bot?.attrs).toEqual([5, 7, 6]);
    expect([bot?.skills[SKILL_INDEX.exobiology], bot?.skills[SKILL_INDEX.science]]).toEqual([1, 1]);
  });
});
