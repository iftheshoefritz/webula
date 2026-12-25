// Issue #2824 (batch 14a of #2773, of #2758): "cannot be stopped", "cannot be killed" by dilemmas under a condition read for
// each dilemma faced: its cost, its keyword, its requirements, its name, the mission, the ship and the personnel present.
// "When a card is selected to perform an action and that card cannot perform that action, that action is ignored."
// (Rulebook v4, Execute Orders › Facing Dilemmas, p. 11)
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { cardDefinitionOf } from '../../../lib/cards';
import type { DilemmaModel, PlayEffect } from '../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../lib/dilemmaBot/pile/play';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { seededRandom } from '../../../lib/dilemmaBot/simulator';
import { stoppableFacingDilemma } from '../../../lib/triggers/titles/aboutTo';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

type Row = Record<string, string>;
const card = (id: string, row: Row, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', name: id, originalName: id, ...row } as never,
  face: 'up',
  ...extra,
});
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};
const person = (id: string, row: Row = {}, extra: Partial<CardInstance> = {}) =>
  card(
    id,
    {
      type: 'personnel',
      integrity: '5',
      cunning: '5',
      strength: '5',
      skills: '',
      affiliation: 'bajoran',
      species: 'bajoran',
      icons: '',
      keywords: '',
      ...row,
    },
    extra,
  );

interface Place {
  mission?: Row;
  ship?: Row;
  core?: CardInstance[];
  faced?: CardInstance;
}
const SHIP = { type: 'ship', affiliation: 'klingon', range: '8', weapons: '8', shields: '8', staff: '' };
const tableOf = (group: CardInstance[], { mission = {}, ship, core = [], faced }: Place = {}): TableState => ({
  ...initialTableState,
  opponent: 'bot',
  core,
  ...(faced
    ? {
        dilemmaStack: [faced],
        attempt: { missionIndex: 0, ...(ship ? { shipId: 'ship' } : {}), phase: 'face' } as never,
      }
    : {}),
  missions: initialTableState.missions.map((m, i) =>
    i === 0
      ? {
          ...m,
          mission: card('m0', {
            type: 'mission',
            missiontype: ship ? 's' : 'p',
            quadrant: 'a',
            points: '35',
            skills: 'Cunning>0',
            ...mission,
          }),
          ships: ship ? [card('ship', { ...SHIP, ...ship }, { crew: group })] : [],
          awayTeam: ship ? [] : group,
        }
      : m,
  ),
});

// A dilemma of the registry with the cost given, whose play stops or kills everyone.
const everyone = (op: 'stop' | 'kill', cost: number, title = 'Assassination Attempt'): DilemmaModel => ({
  ...modelOf(title)!,
  printedCost: cost,
  cost: undefined,
  play: (s) => void s[op](s.unstopped()),
});
/** The names `op` leaves alone, of everyone of the group: those the record says cannot be stopped or killed. */
const spared = (table: TableState, model: DilemmaModel, before: DilemmaModel[] = []): string[] => {
  const ship = table.missions[0].ships.length ? 'ship' : undefined;
  const { attempt } = pileAttemptOf(pileTableInputOf(table, 0, ship));
  const effects: PlayEffect[] = [];
  playPileStack(attempt, [...before, model], seededRandom(1), undefined, 0, { effects: (e) => effects.push(e) });
  return effects.flatMap((e) => ('cannotBeStopped' in e ? (e.cannotBeStopped ?? []) : [])).map((k) => attempt.personnel[k].name);
};
const stops = (cost: number, title?: string) => everyone('stop', cost, title);
const kills = (cost: number, title?: string) => everyone('kill', cost, title);

it.each([
  'Data Battleship Officer',
  'Sfreett Deadly Flower',
  'Soval Vulcan Ambassador',
  "V'Las Treacherous Administrator",
  'Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue',
  'The Artificial Intelligence Soul of an Artist',
  'Six of Ten Korok',
  "Tom Paris Father of the Kuvah'magh",
  'Ling Herculean Adjutant',
  'Data From the City of Rateg',
])('%s quotes its clause', (title) => {
  const clauses = cardDefinitionOf(title)!.abilities.filter((a) => a.model?.concern === 'modifier' && 'byDilemmas' in a.model.row.changes);
  expect(clauses).toHaveLength(1);
  expect(cardData.find((r) => r.originalName === title)!.gametext).toContain(clauses[0].clause.toLowerCase());
});

describe('Data Battleship Officer', () => {
  const DATA = 'Data Battleship Officer';
  const data = () => real('d', DATA);
  const tng = (cost: string, icons = '[TNG]', extra = {}) => person('t', { cost, icons }, extra);

  it('cannot be stopped beside another [TNG] personnel of cost 4 or more, and can be killed', () => {
    expect(spared(tableOf([data(), tng('4')]), stops(2))).toEqual([DATA]);
    expect(spared(tableOf([data(), tng('4')]), kills(2))).toEqual([]);
  });

  it('can be stopped alone, beside one of cost 3, beside one with no [TNG], and once that one is stopped', () => {
    for (const other of [[], [tng('3')], [tng('5', '[DS9]')], [tng('5', '[TNG]', { stopped: true })]])
      expect(spared(tableOf([data(), ...other]), stops(2))).toEqual([]);
  });

  it('stays unprotected once a dilemma before stopped the other', () => {
    const stopOther: DilemmaModel = { ...stops(2), play: (s) => void s.stop([1]) };
    expect(spared(tableOf([data(), tng('4')]), stops(2), [stopOther])).toEqual([]);
  });
});

describe('Sfreett Deadly Flower', () => {
  const of = (...affiliations: string[]) => affiliations.map((affiliation, i) => person(`p${i}`, { affiliation }));
  const sfreett = () => real('s', 'Sfreett Deadly Flower');

  it('cannot be stopped, and gains the skills, with one of each of the three affiliations', () => {
    const all = tableOf([sfreett(), ...of('federation', 'klingon', 'romulan')]);
    expect(spared(all, stops(5))).toEqual(['Sfreett Deadly Flower']);
    const skillsOf = (t: TableState) => pileAttemptOf(pileTableInputOf(t, 0)).attempt.personnel[0].skills.reduce((a, b) => a + b, 0);
    expect(skillsOf(all)).toBe(6);
    const two = tableOf([sfreett(), ...of('federation', 'klingon', 'federation')]);
    expect(spared(two, stops(5))).toEqual([]);
    expect(skillsOf(two)).toBe(3);
  });
});

describe("Soval Vulcan Ambassador and V'Las Treacherous Administrator", () => {
  const SOVAL = 'Soval Vulcan Ambassador';
  const VLAS = "V'Las Treacherous Administrator";
  const two = (row: Row) => [person('a', row), person('b', row)];
  const vulcans = two({ species: 'vulcan' });

  it.each([
    [SOVAL, [3, 4], 2],
    [VLAS, [2, 3], 4],
  ])('%s: neither stopped nor killed at a cost of %j, and at %i both', (title, protectedAt, open) => {
    const t = tableOf([real('x', title), ...vulcans]);
    for (const cost of protectedAt) for (const m of [stops(cost), kills(cost)]) expect(spared(t, m)).toEqual([title]);
    for (const m of [stops(open), kills(open)]) expect(spared(t, m)).toEqual([]);
  });

  it('need two Vulcans, or two of the affiliation, and not one of each', () => {
    const at3 = (title: string, others: CardInstance[]) => spared(tableOf([real('x', title), ...others]), stops(3));
    expect(at3(SOVAL, two({ affiliation: 'starfleet' }))).toEqual([SOVAL]);
    expect(at3(SOVAL, [person('a', { affiliation: 'starfleet' }), person('b', { species: 'vulcan' })])).toEqual([]);
    expect(at3(VLAS, two({ affiliation: 'romulan' }))).toEqual([VLAS]);
    expect(at3(VLAS, two({ affiliation: 'starfleet' }))).toEqual([]);
    // Soval is a Vulcan himself, and is not present with himself.
    expect(at3(SOVAL, [person('a', { species: 'vulcan' })])).toEqual([]);
  });
});

it('Harcourt Fenton Mudd cannot be stopped beside an Android by a dilemma that costs 2 or less', () => {
  const MUDD = 'Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue';
  const t = tableOf([real('h', MUDD), person('a', { species: 'android' })]);
  expect([1, 2, 3].map((cost) => spared(t, stops(cost)).length)).toEqual([1, 1, 0]);
  expect(spared(tableOf([real('h', MUDD), person('a')]), stops(1))).toEqual([]);
});

it('The Artificial Intelligence cannot be stopped by a non-Consume dilemma at a mission worth 50 points', () => {
  const at = (points: string, keywords = '') => ({
    ...tableOf([real('ai', 'The Artificial Intelligence Soul of an Artist')], { mission: { points } }),
    dilemmaPile: [card('dil', { type: 'dilemma', originalName: 'No Kill I', keywords })],
  });
  expect(spared(at('50'), stops(2, 'No Kill I'))).toHaveLength(1);
  expect(spared(at('45'), stops(2, 'No Kill I'))).toEqual([]);
  expect(spared(at('50', 'Consume: 3.'), stops(2, 'No Kill I'))).toEqual([]);
});

describe('Six of Ten Korok', () => {
  const korok = () => real('k', 'Six of Ten Korok');
  const DQ = { mission: { quadrant: 'd' } };
  // The model of the title says whether the dilemma requires a skill; the play kills everyone.
  const NO_SKILL = 'No Kill I';

  it('cannot be killed at a [DQ] mission by a dilemma that requires no skill', () => {
    expect(spared(tableOf([korok()], DQ), kills(4, NO_SKILL))).toEqual(['Six of Ten Korok']);
    expect(spared(tableOf([korok()], DQ), stops(4, NO_SKILL))).toEqual([]);
    expect(spared(tableOf([korok()]), kills(4, NO_SKILL))).toEqual([]);
    expect(spared(tableOf([korok()], DQ), kills(4, 'Assassination Attempt'))).toEqual([]);
  });

  it('loses it with his skills while the player commands a [Bor] non-Dissident personnel', () => {
    const drone = person('dr', { affiliation: 'borg', species: 'borg' });
    expect(spared(tableOf([korok(), drone], DQ), kills(4, NO_SKILL))).toEqual([]);
  });
});

it("Tom Paris cannot be stopped at a [DQ] mission aboard a [Kli] ship, and can on a planet or aboard another's", () => {
  const paris = () => [real('p', "Tom Paris Father of the Kuvah'magh")];
  const mission = { quadrant: 'd' };
  expect(spared(tableOf(paris(), { mission, ship: {} }), stops(4))).toHaveLength(1);
  expect(spared(tableOf(paris(), { mission, ship: { affiliation: 'federation' } }), stops(4))).toEqual([]);
  expect(spared(tableOf(paris(), { mission }), stops(4))).toEqual([]);
  expect(spared(tableOf(paris(), { ship: {} }), stops(4))).toEqual([]);
});

it('Ling cannot be killed while the player commands To Rule in Hell', () => {
  const ling = () => [real('l', 'Ling Herculean Adjutant')];
  const hell = tableOf(ling(), { core: [real('h', 'To Rule in Hell')] });
  expect(spared(hell, kills(4))).toHaveLength(1);
  expect(spared(hell, stops(4))).toEqual([]);
  expect(spared(tableOf(ling()), kills(4))).toEqual([]);
});

it('Data From the City of Rateg cannot be killed or stopped by the dilemma his order named', () => {
  const data = (named?: string) => tableOf([real('d', 'Data From the City of Rateg', named ? { named } : {})]);
  expect(spared(data('Assassination Attempt'), kills(4))).toHaveLength(1);
  expect(spared(data('Assassination Attempt'), stops(4))).toHaveLength(1);
  expect(spared(data('No Kill I'), kills(4))).toEqual([]);
  expect(spared(data(), kills(4))).toEqual([]);
});

describe('a cost that stops a personnel facing the dilemma (`stoppableFacingDilemma`)', () => {
  const dilemma = (cost: string, keywords = '') => card('top', { type: 'dilemma', originalName: 'No Kill I', cost, keywords });
  const can = (group: CardInstance[], place: Place) => stoppableFacingDilemma(tableViewOf(tableOf(group, place)), group[0].id);

  it('reads the faced dilemma and the personnel present', () => {
    const vulcans = [person('a', { species: 'vulcan' }), person('b', { species: 'vulcan' })];
    const soval = real('x', 'Soval Vulcan Ambassador');
    expect(can([soval, ...vulcans], { faced: dilemma('3') })).toBe(false);
    expect(can([soval, ...vulcans], { faced: dilemma('2') })).toBe(true);
    expect(can([soval, vulcans[0]], { faced: dilemma('3') })).toBe(true);
    expect(can([soval, ...vulcans], {})).toBe(true);
  });

  it('reads the mission, the keyword, the ship and the name', () => {
    const ai = [real('ai', 'The Artificial Intelligence Soul of an Artist')];
    expect(can(ai, { mission: { points: '50' }, faced: dilemma('2') })).toBe(false);
    expect(can(ai, { mission: { points: '50' }, faced: dilemma('2', 'Consume: 3.') })).toBe(true);
    expect(can(ai, { faced: dilemma('2') })).toBe(true);
    const paris = [real('p', "Tom Paris Father of the Kuvah'magh")];
    expect(can(paris, { mission: { quadrant: 'd' }, ship: {}, faced: dilemma('2') })).toBe(false);
    expect(can(paris, { mission: { quadrant: 'd' }, faced: dilemma('2') })).toBe(true);
    const data = (named: string) => [real('d', 'Data From the City of Rateg', { named })];
    expect(can(data('No Kill I'), { faced: dilemma('2') })).toBe(false);
    expect(can(data('Casualties'), { faced: dilemma('2') })).toBe(true);
  });
});
