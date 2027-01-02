// Issue #3272: Pavel A. Chekov Distracting Negotiator (67V051) and Quark Middleman (57V020), "While this personnel is
// attempting a mission, he and each of your [TOS] (or [Maq]) personnel present may use Hand Weapons as if they were in
// combat." Their rows and the Hand Weapons' are those of the card data; the other personnel are invented.
import { initialTableState, CardInstance, TableState, MISSION_SLOTS, type Attempt } from '../../../app/decks/practice/tableReducer';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, opts: Record<string, unknown> = {}): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'bajoran',
    icons: '[TOS]',
    species: 'Bajoran',
    keywords: '',
    skills: 'Officer',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...opts,
  });
const real = (id: string, title: string, opts: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { ...cardData.find((r) => r.originalName === title)!, ...opts },
  face: 'up',
});
const CHEKOV = 'Pavel A. Chekov Distracting Negotiator';
const QUARK = 'Quark Middleman';
const chekov = (opts: Record<string, unknown> = {}) => real('chekov', CHEKOV, opts);
const pistol = () => real('w', 'Bajoran Phaser Pistol');
const planet = card('m0', { type: 'mission', name: 'invented world', originalName: 'Invented World', missiontype: 'p', quadrant: 'a' });
const space = card('m0', { type: 'mission', name: 'invented void', originalName: 'Invented Void', missiontype: 's', quadrant: 'a' });
const ship = (crew: CardInstance[]): CardInstance & { crew: CardInstance[] } => ({
  ...card('ship', { type: 'ship', name: 'invented ship', originalName: 'Invented Ship', range: '7', weapons: '5', shields: '5' }),
  crew,
});

const ATTEMPT = { missionIndex: 0, personnel: 3, subtract: 0, phase: 'face', drawn: 0, draw: 0, spend: 0 } as Attempt;

const table = (team: CardInstance[], opts: { attempt?: boolean; space?: boolean } = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? (opts.space ? space : planet) : null,
    ships: i === 0 && opts.space ? [ship(team)] : [],
    awayTeam: i === 0 && !opts.space ? team : [],
    underMission: [],
  })),
  ...(opts.attempt === false ? {} : { attempt: { ...ATTEMPT, ...(opts.space ? { shipId: 'ship' } : {}) } }),
});
const strengthOf = (t: TableState, id: string) => {
  const slot = t.missions[0];
  const c = [...slot.awayTeam, ...slot.ships.flatMap((s) => s.crew ?? [])].find((x) => x.id === id)!;
  return personnelAttributesOnTable(t, c).strength;
};

describe.each([
  [CHEKOV, '[TOS]'],
  [QUARK, '[Maq]'],
])('%s (#3272)', (title, icon) => {
  it('quotes its clause', () => {
    const clause = `While this personnel is attempting a mission, he and each of your ${icon} personnel present may use Hand Weapons as if they were in combat.`;
    expect(CARD_DEFINITIONS.find((d) => d.title === title)?.abilities.map((a) => a.clause)).toEqual([clause]);
    expect(cardData.find((r) => r.originalName === title)!.gametext).toContain(clause.toLowerCase().slice(0, 60));
  });

  it('gives a Hand Weapon present to each attempting personnel with the icon that meets its own text', () => {
    const team = [
      real('src', title),
      person('a', { icons: icon }),
      person('b', { icons: '' }),
      person('c', { icons: icon, affiliation: 'federation' }),
      pistol(),
    ];
    const t = table(team);
    expect(strengthOf(t, 'a')).toBe(6);
    // No icon, or not [Baj] as the pistol's own text asks: nothing.
    expect(strengthOf(t, 'b')).toBe(5);
    expect(strengthOf(t, 'c')).toBe(5);
    // No combat begins.
    expect(tableReadOf(t).view.inCombat).toBeUndefined();
  });
});

describe('Pavel A. Chekov Distracting Negotiator (#3272)', () => {
  const printed = Number(cardData.find((r) => r.originalName === CHEKOV)!.strength);

  it('counts himself, by the weapon’s own text', () => {
    const rifle = real('w', 'TR-116 Rifle');
    // He is [Fed] with no Treachery: the TR-116 Rifle gives him nothing; with Treachery, +1.
    expect(strengthOf(table([chekov(), rifle]), 'chekov')).toBe(printed);
    const skills = `${cardData.find((r) => r.originalName === CHEKOV)!.skills} Treachery`;
    expect(strengthOf(table([chekov({ skills }), rifle]), 'chekov')).toBe(printed + 1);
  });

  it('holds only while he attempts, unstopped, among the attempting personnel', () => {
    const team = [chekov(), person('a'), pistol()];
    expect(strengthOf(table(team), 'a')).toBe(6);
    // No attempt under way: nothing.
    expect(strengthOf(table(team, { attempt: false }), 'a')).toBe(5);
    // Chekov stopped: nothing.
    expect(strengthOf(table([{ ...chekov(), stopped: true }, person('a'), pistol()]), 'a')).toBe(5);
    // Chekov not in the attempting group: nothing.
    const apart: TableState = {
      ...table([person('a'), pistol()]),
    };
    apart.missions = apart.missions.map((m, i) => (i === 1 ? { ...m, mission: { ...planet, id: 'm1' }, awayTeam: [chekov()] } : m));
    expect(strengthOf(apart, 'a')).toBe(5);
  });

  it('holds for the crew of the ship that attempts a space mission', () => {
    const t = table([chekov(), person('a'), pistol()], { space: true });
    expect(strengthOf(t, 'a')).toBe(6);
    expect(strengthOf(table([chekov(), person('a'), pistol()], { space: true, attempt: false }), 'a')).toBe(5);
  });

  it('counts in the rows of the dilemma bot, also before the attempt is on the table', () => {
    const team = [chekov(), person('a'), pistol()];
    const strength = (t: TableState) => Number(pileTableInputOf(t, 0).cards.find((c) => c.id === 'a')!.card?.strength);
    expect(strength(table(team))).toBe(6);
    expect(strength(table(team, { attempt: false }))).toBe(6);
    expect(strength(table([person('a'), pistol()]))).toBe(5);
    // The attempt's totals, which the mission's Strength requirement reads.
    const total = (t: TableState) => pileAttemptOf(pileTableInputOf(t, 0)).attempt.personnel.reduce((n, p) => n + p.attrs[2], 0);
    expect(total(table(team))).toBe(printed + 6);
  });
});

describe("Satan's Robot Dangerous Minion with Chekov (#3272)", () => {
  const hologram = (id: string, opts: Record<string, unknown> = {}) => person(id, { species: 'Hologram', icons: '', ...opts });
  const robot = () => real('robot', "Satan's Robot Dangerous Minion");

  it('is a Hand Weapon he may use while it has gained the keyword, with three other Holograms present', () => {
    const three = [chekov(), robot(), hologram('a', { icons: '[TOS]' }), hologram('h1'), hologram('h2')];
    expect(strengthOf(table(three), 'a')).toBe(6);
    const two = [chekov(), robot(), hologram('a', { icons: '[TOS]' }), hologram('h1')];
    expect(strengthOf(table(two), 'a')).toBe(5);
  });
});
