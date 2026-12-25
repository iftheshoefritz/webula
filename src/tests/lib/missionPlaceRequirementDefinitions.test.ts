// Issue #2002: the rows of the mission registry, the play places and the card requirement rows moved into the card
// definitions of `src/lib/cards/`. Each registry holds the rows it held before (`missionEquivalence.json`, recorded
// on `main` before the move; the five place models and Renewal Scroll's rows written the old way here), and nothing
// but its derived index.
import { readFileSync } from 'fs';
import { join } from 'path';
import { indexOf } from '../../lib/cards';
import { chooseSkill } from '../../lib/effectSteps';
import { MISSION_MODELS, type MissionModel } from '../../lib/missionModels';
import { ORDER_MODELS, type OrderModel } from '../../lib/orderModels';
import { PLACE_MODELS, type PlaceCardRow, type PlaceModel, type PlaceShip, type PlaceTable } from '../../lib/playPlaces';
import { headquartersSlots } from '../../lib/playPlaces/headquarters';
import { hasIcon, isPersonnel, str, titleMatches } from '../../lib/playPlaces/words';
import { CARD_REQUIREMENT_ROWS, type CardRequirementRow } from '../../lib/requirementRules';
import recordedMissions from '../fixtures/missionEquivalence.json';
import { expectSameRegistry, handWritten } from '../fixtures/registryEquality';

// The card data's rows, lowercased as the page reads them.
const CARDS: PlaceCardRow[] = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.missiontype = row.type === 'mission' ? row.mission : '';
    return row;
  });
})();
const find = (test: (c: PlaceCardRow) => boolean): PlaceCardRow => {
  const found = CARDS.find(test);
  if (!found) throw new Error('no such card');
  return found;
};
const named = (prefix: string) => find((c) => str(c.name).startsWith(prefix.toLowerCase()));
const isType = (c: PlaceCardRow, type: string) => str(c.type) === type;

const BRIAR_PATCH = find((c) => isType(c, 'mission') && str(c.keywords).includes('region: briar patch'));
const EARTH = named('Earth Cradle of the Federation');
const TOS_SHIP = find((c) => isType(c, 'ship') && hasIcon(c, '[tos]'));
const TOS_FOUR = find((c) => isPersonnel(c) && hasIcon(c, '[tos]') && Number(c.cost) >= 4);
const TOS_ONE = find((c) => isPersonnel(c) && hasIcon(c, '[tos]') && Number(c.cost) <= 2);
const ENTERPRISE_E = named('U.S.S. Enterprise-E');
const DOCTOR = named('The Doctor');
const HOLOGRAM = find((c) => isPersonnel(c) && /hologram/.test(str(c.species)));
const OLARRA = named('Olarra Chariot of Light');
const PLAYED = [
  named('Cousteau'),
  named('Spock Experienced Officer'),
  named('Danara Pel'),
  named('Saavik Seeking Possibilities'),
  HOLOGRAM,
  TOS_ONE,
];

let next = 0;
const ship = (card: PlaceCardRow, crew: PlaceCardRow[] = []): PlaceShip => ({ id: `ship-${++next}`, card, crew });
const slot = (mission: PlaceCardRow, awayTeam: PlaceCardRow[] = [], ships: PlaceShip[] = []) => ({
  mission,
  completed: false,
  awayTeam,
  ships,
});

// Tables where each model adds a place, and where it adds none.
const TABLES: PlaceTable[] = [
  { slots: [slot(EARTH, [], [ship(OLARRA)]), slot(BRIAR_PATCH, [ENTERPRISE_E])], core: [] },
  { slots: [slot(BRIAR_PATCH, [], [ship(ENTERPRISE_E)]), slot(EARTH, [DOCTOR], [ship(TOS_SHIP, [TOS_FOUR])])], core: [] },
  { slots: [slot(BRIAR_PATCH, [], [ship(TOS_SHIP, [TOS_ONE]), ship(OLARRA, [DOCTOR])])], core: [] },
];

// Each function of a model with what it did on each card and table: the adder calls of `places`, the crews `aboard`
// takes. The harness compares only what a function returns, and `places` returns nothing.
const outputsOf = (m: PlaceModel) => ({
  title: m.title,
  places:
    m.places &&
    TABLES.flatMap((table) =>
      PLAYED.map((card) => {
        const calls: string[] = [];
        m.places!(card, table, { slot: (i) => calls.push(`slot ${i}`), crew: (id) => calls.push(`crew ${id}`) });
        return calls;
      }),
    ),
  aboard:
    m.aboard &&
    TABLES.flatMap((table) =>
      PLAYED.map((card) => table.slots.flatMap((s, i) => s.ships.filter((sh) => m.aboard!(card, table, sh, i)).map((sh) => sh.id))),
    ),
});

// The models of a played card or a ship: the headquarters' rules of #2106 are `headquarters.ts`'s, which
// `hqEquality.test.ts` checks.
// `PLACES_ADDED_SINCE`: the models added since the move, each with the issue whose tests (`playPlaces.test.ts`) check it.
const PLACES_ADDED_SINCE: Record<string, string> = { 'Think Tank Ship Ivory Tower': '#3075' };
const PLAYED_PLACES = PLACE_MODELS.filter((m) => (m.places || m.aboard) && !(m.title in PLACES_ADDED_SINCE));

// The five models as `PLACE_MODELS` held them before #2002.
const OLD_PLACES: PlaceModel[] = [
  {
    title: "Cousteau Captain's Yacht",
    places: (_card, table, add) =>
      table.slots.forEach((s, i) => {
        if (!str(s.mission?.keywords).includes('region: briar patch')) return;
        const here = [...s.awayTeam, ...s.ships.flatMap((sh) => [sh.card, ...sh.crew])];
        if (here.some((c) => titleMatches(c, 'u.s.s. enterprise-e'))) add.slot(i);
      }),
  },
  {
    title: 'Spock Experienced Officer',
    places: (_card, table, add) => {
      for (const sh of table.slots.flatMap((s) => s.ships))
        if (hasIcon(sh.card, '[tos]') && sh.crew.some((c) => isPersonnel(c) && hasIcon(c, '[tos]') && Number(c.cost) >= 4)) add.crew(sh.id);
    },
  },
  {
    title: 'Danara Pel Loving Life',
    places: (_card, table, add) =>
      table.slots.forEach((s, i) => {
        if (s.awayTeam.some((c) => titleMatches(c, 'the doctor'))) add.slot(i);
        for (const sh of s.ships) if (sh.crew.some((c) => titleMatches(c, 'the doctor'))) add.crew(sh.id);
      }),
  },
  {
    title: 'Saavik Seeking Possibilities',
    places: (card, table, add) => {
      for (const icon of ['[tos]', '[tng]', '[ds9]', '[voy]'])
        for (const i of headquartersSlots(table, { ...card, icons: `${str(card.icons)}${icon}` })) add.slot(i);
    },
  },
  {
    title: 'Olarra Chariot of Light',
    aboard: (card, table) => /hologram/.test(str(card.species)) && headquartersSlots(table, card).length > 0,
  },
];

const OLD_REQUIREMENT: CardRequirementRow = {
  title: 'Renewal Scroll',
  text: 'Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play.',
  missions: 'each',
  add: 'named',
};

const OLD_ORDER: OrderModel = {
  title: 'Renewal Scroll',
  index: 0,
  text: 'Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play. This effect lasts until you lose command of this event or this order is executed again.',
  cost: [
    {
      kind: 'place',
      of: { kind: 'fromDiscardPile', test: [{ types: ['personnel'] }], text: 'a personnel from your discard pile' },
      to: { kind: 'onThis' },
    },
  ],
  steps: [chooseSkill(['Acquisition', 'Intelligence', 'Law', 'Telepathy'])],
};

// The rows recomposed since the move, each with the issue that changed its shape and not its behaviour (its own tests
// keep that), or that modelled one more of its clauses: a recorded row of another title still fails on a change.
const MISSIONS_RECOMPOSED_SINCE: Record<string, string> = {
  "Ba'ku Planet Collect Metaphasic Particles": '#2295',
  'Volan III Investigate Maquis Activity': '#2825',
};
// The missions modelled since the move, each with the issue that added it: `missionsShippedDecks17a2.test.ts`.
const MISSIONS_ADDED_SINCE: Record<string, string> = {
  'Obatta Cluster Stage Covert Fleet': '#2857',
  'Draylax System Investigate Stalled Ship': '#2861',
  'Ligon II Obtain Vaccine': '#2861',
  'Near Starbase 105 Identify Temporal Disturbance': '#2861',
  'Iota Geminorum IV Relocate Polygeminus Grex': '#2862',
  'Argratha Rehabilitate Convict': '#2907',
  'Grid 986 Destroy Transwarp Hub': '#2927',
  'Dorvan V Evacuate Colony': '#2825',
  'Aramis VI Search and Rescue': '#2825',
};

describe('the registries hold the same rows after their move into the card definitions (#2002)', () => {
  it('the mission registry: the rows recorded before the move', () => {
    const recomposed = (m: MissionModel) => m.title in MISSIONS_RECOMPOSED_SINCE;
    expect(
      MISSION_MODELS.filter(recomposed)
        .map((m) => m.title)
        .sort(),
    ).toEqual(Object.keys(MISSIONS_RECOMPOSED_SINCE).sort());
    // Sigma Iotia II's prevent left the registry for a trigger row of its definition (#2140).
    const recorded = (recordedMissions as MissionModel[]).filter(
      (m) => m.title !== 'Sigma Iotia II Assess Contamination' && !recomposed(m),
    );
    expectSameRegistry(
      recorded,
      MISSION_MODELS.filter((m) => !recomposed(m) && !(m.title in MISSIONS_ADDED_SINCE)),
      {
        orderFree: "`missionModelOf` reads by title, and the callers of `missionModelsWith` ask about each slot's mission",
      },
    );
  });

  it('the place models: the five written the old way, each with what it adds on the tables', () => {
    expectSameRegistry(OLD_PLACES.map(outputsOf), PLAYED_PLACES.map(outputsOf), {
      orderFree: '`playPlacesOfRow` finds one model by title',
    });
  });

  it('the tables make each place model add a place', () => {
    for (const m of PLAYED_PLACES.map(outputsOf))
      expect([m.title, [...(m.places ?? []), ...(m.aboard ?? [])].some((o) => o.length > 0)]).toEqual([m.title, true]);
  });

  it('the harness fails on a place model that adds another place', () => {
    const changed = OLD_PLACES.map((m) =>
      m.title === 'Danara Pel Loving Life'
        ? { ...m, places: (_c: PlaceCardRow, _t: PlaceTable, add: { slot: (i: number) => void }) => add.slot(0) }
        : m,
    );
    expect(() => expectSameRegistry(OLD_PLACES.map(outputsOf), changed.map(outputsOf))).toThrow();
  });

  it("the requirement rows and the orders: Renewal Scroll's, written the old way", () => {
    expectSameRegistry([OLD_REQUIREMENT], CARD_REQUIREMENT_ROWS, { orderFree: '`cardRequirementRowOf` reads by title' });
    const derived = indexOf('order').filter((r) => r.title === 'Renewal Scroll');
    expectSameRegistry([...handWritten(ORDER_MODELS, derived), OLD_ORDER], ORDER_MODELS, {
      orderFree: '`orderModelsOf` reads by title, and Renewal Scroll has one order',
    });
  });
});

describe('no row is left in the old arrays (#2002)', () => {
  it('each registry is its derived index', () => {
    expect(MISSION_MODELS).toEqual(indexOf('mission'));
    expect(PLACE_MODELS).toEqual(indexOf('place'));
    expect(CARD_REQUIREMENT_ROWS).toEqual(indexOf('requirement'));
  });
});
