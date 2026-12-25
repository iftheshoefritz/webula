import { readFileSync } from 'fs';
import { join } from 'path';
import { placeTableOf, playPlacesOf, type PlayPlaces } from '../../../app/decks/practice/playPlaces';
import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { cardDefinitionOf } from '../../../lib/cards';
import { clauseTextsOf } from '../../../lib/modelCoverage';
import { playPlacesOfRow } from '../../../lib/playPlaces';
import { classifySentence, sentencesOf } from '../../../lib/playPlaces/parse';

// Where a personnel, a ship or an equipment may be played (#1855), on hand-built tables of real card rows,
// lowercased as the page reads them.

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
const cards = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    return row;
  });
})();
const row = (name: string) => {
  const found = cards.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};

let next = 0;
const instance = (name: string, crew: string[] = []): CardInstance => {
  const c: CardInstance = { id: `card-${++next}`, card: row(name), face: 'up' };
  if (crew.length) c.crew = crew.map((n) => instance(n));
  return c;
};

const tableOf = (slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  ...extra,
});

const sorted = (places: PlayPlaces | null) =>
  places && { awayTeams: [...places.awayTeams].sort(), crews: [...places.crews].sort(), shipRows: [...places.shipRows].sort() };

const EARTH = 'Earth Cradle of the Federation';
const MOAB = 'Moab IV Avert Danger';

describe('the headquarters rules', () => {
  it("makes a [TNG] personnel eligible at Earth's away team and the crews of its ship row, not at a planet", () => {
    const earthShip = instance('U.S.S. Enterprise-E Federation Envoy');
    const moabShip = instance('U.S.S. Enterprise-E Flagship of the Federation');
    const table = tableOf([
      { mission: instance(EARTH), ships: [earthShip] },
      { mission: instance(MOAB), ships: [moabShip] },
    ]);
    expect(sorted(playPlacesOf(row("Deanna Troi Ship's Counselor"), table))).toEqual({
      awayTeams: [0],
      crews: [earthShip.id],
      shipRows: [],
    });
    expect(sorted(playPlacesOf(row('U.S.S. Enterprise-E Federation Envoy'), table))).toEqual({ awayTeams: [], crews: [], shipRows: [0] });
  });

  it("reads Kira Nerys Starfleet Emissary's own headquarters through the headquarters table", () => {
    const table = tableOf([
      { mission: instance('Bajor Gift of the Prophets') },
      { mission: instance('Cardassia Prime Hardscrabble World') },
      { mission: instance('Ferenginar Financial Hub') },
    ]);
    expect(sorted(playPlacesOf(row('Kira Nerys Starfleet Emissary'), table))?.awayTeams).toEqual([0, 1]);
  });
});

describe("a ship's own text for the cards played aboard it", () => {
  it('U.S.S. Relativity takes a [Fut][Fed] personnel aboard, not a non-[Fut] one', () => {
    const relativity = instance('U.S.S. Relativity Federation Timeship');
    const table = tableOf([{ mission: instance(MOAB), ships: [relativity] }]);
    expect(sorted(playPlacesOf(row('Geordi La Forge Retired Engineer'), table))?.crews).toEqual([relativity.id]);
    expect(sorted(playPlacesOf(row("Deanna Troi Ship's Counselor"), table))?.crews).toEqual([]);
    expect(sorted(playPlacesOf(row('Tricorder'), table))?.crews).toEqual([relativity.id]);
  });

  it('U.S.S. Voyager takes a [Voy] personnel only while it is at a [DQ] mission, and Tykk takes no equipment', () => {
    const voyager = instance('U.S.S. Voyager Home Away From Home');
    const tykk = instance('Tykk');
    const kim = row(cards.find((c) => c.type === 'personnel' && c.icons.includes('[voy]') && c.affiliation === 'federation')!.originalName);
    const atAlpha = tableOf([{ mission: instance(MOAB), ships: [voyager, tykk] }]);
    const atDelta = tableOf([{ mission: instance("Caretaker's Array Protect Ocampa"), ships: [voyager, tykk] }]);
    expect(sorted(playPlacesOf(kim, atAlpha))?.crews).toEqual([]);
    expect(sorted(playPlacesOf(kim, atDelta))?.crews).toEqual([voyager.id]);
    expect(sorted(playPlacesOf(row('Tricorder'), atDelta))?.crews).toEqual([voyager.id]);
  });
});

describe("the played card's own text", () => {
  it('Tomek gets only the crews of [Rom] ships', () => {
    const romName = cards.find((c) => c.type === 'ship' && c.affiliation === 'romulan')!.originalName;
    const rom = instance(romName);
    const fed = instance('U.S.S. Enterprise-E Federation Envoy');
    const table = tableOf([{ mission: instance(MOAB), ships: [rom, fed] }]);
    expect(sorted(playPlacesOf(row('Tomek Displaced Alien'), table))).toEqual({ awayTeams: [], crews: [rom.id], shipRows: [] });
    expect(sorted(playPlacesOf(row("Telek R'Mor Astrophysical Researcher"), table))?.crews).toEqual([rom.id]);
  });

  it("Telek R'Mor Anachronistic Visitor boards a [Voy] ship that is not Borg, and no [Rom] one", () => {
    const voy = instance('U.S.S. Voyager Home Away From Home');
    const romName = cards.find((c) => c.type === 'ship' && c.affiliation === 'romulan' && !c.icons.includes('[voy]'))!.originalName;
    const rom = instance(romName);
    const table = tableOf([{ mission: instance(MOAB), ships: [voy, rom] }]);
    expect(sorted(playPlacesOf(row("Telek R'Mor Anachronistic Visitor"), table))?.crews).toEqual([voy.id]);
  });

  it('U.S.S. Reliant Searching for Lifeless Planets plays at Earth while a [TOS] personnel is commanded', () => {
    const lush = 'Earth Lush and Beautiful Home';
    const reliant = row('U.S.S. Reliant Searching for Lifeless Planets');
    const without = tableOf([{ mission: instance(EARTH) }, { mission: instance(lush) }, { mission: instance(MOAB) }]);
    expect(sorted(playPlacesOf(reliant, without))?.shipRows).toEqual([1]); // [TOS]: Earth Lush and Beautiful Home's own rule
    const withTos = tableOf([
      { mission: instance(EARTH) },
      { mission: instance(lush) },
      { mission: instance(MOAB), awayTeam: [instance('Tristan Adams Deranged Psychiatrist')] },
    ]);
    expect(sorted(playPlacesOf(reliant, withTos))?.shipRows).toEqual([0, 1]);
  });

  it('Shuttlepod One plays at the mission of an Enterprise, not of a U.S.S. Enterprise', () => {
    const table = tableOf([
      { mission: instance(MOAB), ships: [instance('U.S.S. Enterprise-E Federation Envoy')] },
      { mission: instance('Curnab Sector Prevent Historical Disruption'), ships: [instance('Enterprise Damaged Starship')] },
    ]);
    expect(sorted(playPlacesOf(row('Shuttlepod One Reliable Transport'), table))?.shipRows).toEqual([1]);
  });

  it("Tristan Adams's cost text adds no place", () => {
    const table = tableOf([{ mission: instance(MOAB), ships: [instance('U.S.S. Enterprise-E Federation Envoy')] }]);
    expect(sorted(playPlacesOf(row('Tristan Adams Deranged Psychiatrist'), table))).toEqual({ awayTeams: [], crews: [], shipRows: [] });
  });

  it('Kamok takes a place and leaves the cost: a [Kli] ship at a non-[AQ] mission', () => {
    const klingonShip = cards.find((c) => c.type === 'ship' && c.affiliation === 'klingon')!.originalName;
    const alpha = instance(klingonShip);
    const delta = instance(klingonShip);
    const table = tableOf([
      { mission: instance(MOAB), ships: [alpha] },
      { mission: instance("Caretaker's Array Protect Ocampa"), ships: [delta] },
    ]);
    expect(sorted(playPlacesOf(row('Kamok'), table))?.crews).toEqual([delta.id]);
  });
});

describe("I.K.S. Voq'leng Ship of Prophecy (#3072)", () => {
  const VOQLENG = "I.K.S. Voq'leng Ship of Prophecy";
  const crewsAt = (mission: string, card: Record<string, string>) =>
    sorted(playPlacesOf(card, tableOf([{ mission: instance(mission), ships: [{ ...instance(VOQLENG), id: 'ship' }] }])))?.crews;
  const mission = (quadrant: string) =>
    cards.find((c) => c.type === 'mission' && c.quadrant === quadrant && c.missiontype !== 'h')!.originalName;
  const first = (type: string, affiliation = '') => cards.find((c) => c.type === type && c.affiliation === affiliation && !c.gametext)!;

  it('takes [Kli] personnel and equipment while at a [DQ] mission', () => {
    const equipment = cards.find((c) => c.type === 'equipment')!;
    expect(crewsAt(mission('d'), first('personnel', 'klingon'))).toEqual(['ship']);
    expect(crewsAt(mission('d'), equipment)).toEqual(['ship']);
    expect(crewsAt(mission('d'), first('personnel', 'romulan'))).toEqual([]);
    expect(crewsAt(mission('a'), first('personnel', 'klingon'))).toEqual([]);
    expect(crewsAt(mission('a'), equipment)).toEqual([]);
  });

  // (#3074) The first clause: Qo'noS the only [AQ] mission, completed missions counted too.
  describe('its own play', () => {
    const QONOS = "Qo'noS Heart of the Empire";
    const own = (...missions: { mission: ReturnType<typeof instance>; completed?: boolean }[]) =>
      sorted(playPlacesOf(row(VOQLENG), tableOf(missions)))?.shipRows;
    const gamma = () => ({ mission: instance(mission('g')) });
    const delta = () => ({ mission: instance(mission('d')) });

    it("plays at each [DQ] mission while Qo'noS is the only [AQ] mission", () => {
      expect(own({ mission: instance(QONOS) }, delta(), gamma(), delta())).toEqual(expect.arrayContaining([1, 3]));
      expect(own({ mission: instance(QONOS) }, delta(), gamma(), delta())).not.toContain(2);
    });

    it("plays at no [DQ] mission with another [AQ] mission, a completed one too, or with no Qo'noS", () => {
      expect(own({ mission: instance(QONOS) }, delta(), { mission: instance(MOAB) })).not.toContain(1);
      expect(own({ mission: instance(QONOS) }, delta(), { mission: instance(MOAB), completed: true })).not.toContain(1);
      expect(own({ mission: instance(MOAB) }, delta())).toEqual([]);
      expect(own(gamma(), delta())).toEqual([]);
    });
  });

  it('is quoted by its definition', () => {
    const own = "While you command {Qo'noS} and no other [AQ] missions, you may play this ship at your [DQ] mission.";
    expect(cardDefinitionOf(VOQLENG)?.abilities.map((a) => a.clause)).toContain(own);
    expect(row(VOQLENG).gametext).toContain(own.toLowerCase());
    const clause = 'While this ship is at a [DQ] mission, you may play [Kli] personnel and equipment aboard this ship.';
    expect(cardDefinitionOf(VOQLENG)?.abilities.map((a) => a.clause)).toContain(clause);
    expect(row(VOQLENG).gametext).toContain(clause.toLowerCase());
  });
});

// (#3091) "While you do not command a headquarters mission, you may play this ship at the same mission as your
// {U.S.S. Voyager}.": the ship row of each mission with that ship, and none while a headquarters is commanded.
describe.each(['Delta Flyer Innovative Vessel', 'Delta Flyer Rebuilt "Hot Rod"'])('%s (#3091)', (title) => {
  // The file doubles the quotes of "Hot Rod", which the rows here keep.
  const flyer = cards.find((c) => c.originalName.replace(/""/g, '"') === title)!.originalName;
  const CLAUSE = 'While you do not command a headquarters mission, you may play this ship at the same mission as your {U.S.S. Voyager}.';
  const shipRows = (...slots: Partial<MissionSlot>[]) => sorted(playPlacesOf(row(flyer), tableOf(slots)))?.shipRows;

  it('plays at the mission of U.S.S. Voyager, and at no other', () => {
    expect(
      shipRows({ mission: instance(MOAB) }, { mission: instance(MOAB), ships: [instance('U.S.S. Voyager Home Away From Home')] }),
    ).toEqual([1]);
    expect(shipRows({ mission: instance(MOAB) })).toEqual([]);
  });

  it('plays nowhere beside U.S.S. Voyager while the player commands a headquarters mission', () => {
    expect(
      shipRows({ mission: instance(EARTH) }, { mission: instance(MOAB), ships: [instance('U.S.S. Voyager Home Away From Home')] }),
    ).not.toContain(1);
  });

  it('is quoted by its definition, and the coverage keeps the name in braces whole', () => {
    expect(cardDefinitionOf(title)?.abilities.map((a) => a.clause)).toContain(CLAUSE);
    expect(row(flyer).gametext).toContain(CLAUSE.toLowerCase());
    expect(clauseTextsOf(row(flyer).gametext)).not.toContain('voyager}.');
  });
});

describe('Enterprise Damaged Starship (#3074)', () => {
  const ENTERPRISE = 'Enterprise Damaged Starship';
  const expanse = cards.filter(
    (c) =>
      c.type === 'mission' &&
      c.missiontype !== 'h' &&
      c.keywords.includes('region: delphic expanse') &&
      !c.gametext.includes('you may play'),
  );
  const first = (type: string, affiliation = '') => cards.find((c) => c.type === type && c.affiliation === affiliation && !c.gametext)!;
  const at = (mission: string, completed = false) => ({
    mission: instance(mission),
    completed,
    ships: [{ ...instance(ENTERPRISE), id: 'ship' }],
  });
  const crews = (card: Record<string, string>, ...slots: Parameters<typeof tableOf>[0]) =>
    sorted(playPlacesOf(card, tableOf(slots)))?.crews;

  it('takes [SF] personnel and equipment while at a Delphic Expanse mission', () => {
    const equipment = cards.find((c) => c.type === 'equipment')!;
    expect(crews(first('personnel', 'starfleet'), at(expanse[0].originalName))).toEqual(['ship']);
    expect(crews(equipment, at(expanse[0].originalName))).toEqual(['ship']);
    expect(crews(first('personnel', 'klingon'), at(expanse[0].originalName))).toEqual([]);
    expect(crews(first('personnel', 'starfleet'), at(MOAB))).toEqual([]);
  });

  it('takes [NA] personnel there only while a Delphic Expanse mission of the player is complete', () => {
    const na = first('personnel', 'non-aligned');
    const [one, two] = expanse.map((c) => c.originalName);
    expect(crews(na, at(one))).toEqual([]);
    expect(crews(na, at(one, true))).toEqual(['ship']);
    expect(crews(na, at(one), { mission: instance(two), completed: true })).toEqual(['ship']);
    expect(crews(na, at(one), { mission: instance(MOAB), completed: true })).toEqual([]);
    expect(crews(na, at(MOAB), { mission: instance(two), completed: true })).toEqual([]);
  });

  it('is quoted by its definition', () => {
    const clauses = cardDefinitionOf(ENTERPRISE)?.abilities.map((a) => a.clause) ?? [];
    expect(clauses).toHaveLength(2);
    for (const clause of clauses) expect(row(ENTERPRISE).gametext).toContain(clause.toLowerCase());
  });
});

describe("a mission's own text", () => {
  it('Curnab Sector takes Temporal ships, off while the player commands a headquarters', () => {
    const relativity = row('U.S.S. Relativity Federation Timeship');
    const curnab = { mission: instance('Curnab Sector Prevent Historical Disruption') };
    expect(sorted(playPlacesOf(relativity, tableOf([curnab])))?.shipRows).toEqual([0]);
    expect(sorted(playPlacesOf(relativity, tableOf([curnab, { mission: instance(EARTH) }])))?.shipRows).toEqual([]);
    expect(sorted(playPlacesOf(row('U.S.S. Enterprise-E Federation Envoy'), tableOf([curnab])))?.shipRows).toEqual([]);
  });

  it('Vanden Prime takes [Car] ships only while it is complete', () => {
    const carShip = row(cards.find((c) => c.type === 'ship' && c.affiliation === 'cardassian')!.originalName);
    const vanden = instance('Vanden Prime Coordinate Resistance Operations');
    expect(sorted(playPlacesOf(carShip, tableOf([{ mission: vanden }])))?.shipRows).toEqual([]);
    expect(sorted(playPlacesOf(carShip, tableOf([{ mission: vanden, completed: true }])))?.shipRows).toEqual([0]);
  });
});

describe('the shape of the answer', () => {
  it('gives null for an event, and three empty sets for a card with no eligible place', () => {
    const table = tableOf([{ mission: instance(MOAB) }]);
    expect(playPlacesOf(row('Inspiring Leader'), table)).toBeNull();
    expect(sorted(playPlacesOf(row("Deanna Troi Ship's Counselor"), table))).toEqual({ awayTeams: [], crews: [], shipRows: [] });
  });

  it('reads a raw-case row as it reads a lowercased one', () => {
    const table = tableOf([{ mission: instance(EARTH) }]);
    const raw = { name: "Deanna Troi Ship's Counselor", type: 'Personnel', affiliation: 'Federation', icons: '[Stf][TNG]', gametext: '' };
    expect(sorted(playPlacesOfRow(raw, placeTableOf(table)))?.awayTeams).toEqual([0]);
  });
});

describe('the parse', () => {
  it('keeps a brace reference with full stops in one sentence', () => {
    expect(sentencesOf('You may play this personnel aboard your {U.S.S. Voyager}. Order - Draw.')).toEqual([
      'you may play this personnel aboard your {u.s.s. voyager}',
      'order - draw',
    ]);
  });

  it('reads "non-" as the negation of the one token it is attached to', () => {
    expect(classifySentence('you may play this personnel aboard your non-[bor][voy] ship')).toEqual({
      kind: 'place',
      clause: { kind: 'own', conditions: [], places: [{ kind: 'aboardIconShip', any: [['[voy]']], not: false, without: '[bor]' }] },
    });
    expect(classifySentence('you may play this personnel aboard your non-[fed] ship')).toEqual({
      kind: 'place',
      clause: { kind: 'own', conditions: [], places: [{ kind: 'aboardIconShip', any: [['[fed]']], not: true }] },
    });
  });

  it("reads an opponent's ship as no place, and a condition it cannot read as unread", () => {
    expect(classifySentence("while you command two founders, you may play this personnel at cost +2 aboard an opponent's ship").kind).toBe(
      'notAPlace',
    );
    expect(
      classifySentence("while you command {qo'nos} and more cards than an opponent, you may play this ship at your [dq] mission").kind,
    ).toBe('unread');
    expect(classifySentence('while an opponent has more points, you may play this ship at your [dq] mission').kind).toBe('unread');
  });
});

describe('Think Tank Ship Ivory Tower (#3075)', () => {
  const NAME = 'Think Tank Ship Ivory Tower';
  // Two real missions by their printed points, and neither a headquarters.
  const at = (test: (points: number) => boolean) =>
    cards.find((c) => c.type === 'mission' && c.missiontype !== 'h' && c.points !== '' && test(Number(c.points)))!.originalName;

  it('quotes its three clauses', () => {
    expect(cardDefinitionOf(NAME)?.abilities.map((a) => a.clause)).toEqual([
      'While you do not command {Unicomplex}, you may play this ship at a mission worth 50 or more points.',
      'You may play Think Tank personnel aboard this ship.',
      'Each Think Tank personnel aboard this ship gains Telepathy.',
    ]);
  });

  it('plays at each mission worth 50 or more, and at none with Unicomplex', () => {
    const slots = [{ mission: instance(at((p) => p >= 50)) }, { mission: instance(at((p) => p < 50)) }];
    expect(sorted(playPlacesOf(row(NAME), tableOf(slots)))).toEqual({ awayTeams: [], crews: [], shipRows: [0] });
    const unicomplex = [...slots, { mission: instance('Unicomplex Root of the Hive Mind') }];
    expect(sorted(playPlacesOf(row(NAME), tableOf(unicomplex)))?.shipRows).toEqual([]);
  });

  it('takes Think Tank personnel aboard, and no other personnel', () => {
    const ship = instance(NAME);
    const table = tableOf([{ mission: instance(MOAB), ships: [ship] }]);
    expect(sorted(playPlacesOf(row('Bevvox Ancient Intellect'), table))?.crews).toEqual([ship.id]);
    expect(sorted(playPlacesOf(row("Deanna Troi Ship's Counselor"), table))?.crews).toEqual([]);
    expect(sorted(playPlacesOf(row('Tricorder'), table))?.crews).toEqual([]);
  });
});

describe('Noonien Soong Often-Wrong (#3075)', () => {
  const NAME = 'Noonien Soong Often-Wrong';
  const DATA = 'Data Loyal Brother';
  const SHIP = 'U.S.S. Enterprise-E Flagship of the Federation';

  it('lets an Android be played to his away team on a planet, not aboard the ships there', () => {
    const table = tableOf([{ mission: instance(MOAB), awayTeam: [instance(NAME)], ships: [instance(SHIP)] }, { mission: instance(MOAB) }]);
    expect(sorted(playPlacesOf(row(DATA), table))).toEqual({ awayTeams: [0], crews: [], shipRows: [] });
    expect(sorted(playPlacesOf(row("Deanna Troi Ship's Counselor"), table))?.awayTeams).toEqual([]);
    expect(sorted(playPlacesOf(row('Tricorder'), table))?.awayTeams).toEqual([]);
  });

  it('lets an Android be played aboard his ship, not to the away team there', () => {
    const his = instance(SHIP, [NAME]);
    const table = tableOf([{ mission: instance(MOAB), awayTeam: [instance('Tykk')], ships: [his, instance(SHIP)] }]);
    expect(sorted(playPlacesOf(row(DATA), table))).toEqual({ awayTeams: [], crews: [his.id], shipRows: [] });
  });

  it('adds no place while he is stopped, in the hand, or at a headquarters mission, which is no planet', () => {
    const stopped = { ...instance(NAME), stopped: true };
    expect(sorted(playPlacesOf(row(DATA), tableOf([{ mission: instance(MOAB), awayTeam: [stopped] }])))?.awayTeams).toEqual([]);
    expect(sorted(playPlacesOf(row(DATA), tableOf([{ mission: instance(MOAB) }], { hand: [instance(NAME)] })))?.awayTeams).toEqual([]);
    const unicomplex = tableOf([{ mission: instance('Unicomplex Root of the Hive Mind'), awayTeam: [instance(NAME)] }]);
    expect(sorted(playPlacesOf(row(DATA), unicomplex))?.awayTeams).toEqual([]);
  });
});
