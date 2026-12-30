import { readFileSync } from 'fs';
import { join } from 'path';
import {
  BotTableFacts,
  PartnerRequirement,
  PartnerTest,
  PersonnelGain,
  SelfGain,
  SkillLoss,
  TableCondition,
  attemptedMissionOf,
  personnelGainsOf,
  personnelLossOf,
} from '../../../lib/dilemmaBot/gains';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { defineCard, type AbilityInput, type CardDefinition } from '../../../lib/cards/model';
import { borgSkillLoss, selfGain } from '../../../lib/cards/modifierAbilities';
import { SKILLS } from '../../../lib/missionRequirements';
import { AFFILIATION_ICONS } from '../../../lib/playPlaces/words';
import { BOT_SKILLS, RequirementBranch, SKILL_INDEX, parseRequirementBranches } from '../../../lib/dilemmaBot/requirements';
import { LAB_TABLE } from '../../../lib/dilemmaBot/pile/labAttempt';
import { PileAttempt, PilePersonnel } from '../../../lib/dilemmaBot/pile/model';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { playPileStack } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { choosePileStack, scorePileStack } from '../../../lib/dilemmaBot/pile/search';
import { PileCardRow, PilePersonnelRow, pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { botTableFactsOf } from '../../../app/decks/practice/attempt';
import { CardInstance, initialTableState, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import {
  botPersonnelOf,
  partnerGainEntriesOf,
  partnerGroupOf,
  partnerTraitsOf,
  requirementProfileOf,
  seededRandom,
  withPartnerGains,
} from '../../../lib/dilemmaBot/simulator';

// The definitions of the invented personnel of `row` (#2109), which the projection finds as it finds a real card's.
const INVENTED = new Map<string, CardDefinition>();
// A proxy, not a spread: the module is still loading when a card file's import of `playPlaces/headquarters` (#2106)
// reaches this mock again, and a spread would read `CARD_DEFINITIONS` before it is initialized.
jest.mock('../../../lib/cards', () => {
  const actual = jest.requireActual('../../../lib/cards');
  const cardDefinitionOf = (name: string) => mockInventedDefinitionOf(name) ?? actual.cardDefinitionOf(name);
  return new Proxy(actual, { get: (target, key) => (key === 'cardDefinitionOf' ? cardDefinitionOf : target[key]) });
});
function mockInventedDefinitionOf(name: string): CardDefinition | undefined {
  return INVENTED.get(name.toLowerCase());
}

// The rows are read by hand and lowercased as `parseCardData` does: Jest does not load the real d3.
const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"')));
  return rows.map((r) => {
    const row = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()])) as Record<string, string> & {
      name: string;
    };
    row.originalName = r[head.indexOf('Name')];
    return row;
  });
})();

const ATTRIBUTE_NAMES = ['integrity', 'cunning', 'strength'];

const affiliationToken = (affiliation: string) => Object.keys(AFFILIATION_ICONS).find((token) => AFFILIATION_ICONS[token] === affiliation);

/** One partner test in a form to read in review: "[rom] dissident", "[baj] leadership personnel". */
const testText = (t: PartnerTest) =>
  [
    t.affiliation ? affiliationToken(t.affiliation) : '',
    t.notAffiliation ? `non-${affiliationToken(t.notAffiliation)}` : '',
    ...(t.icons ?? []),
    ...(t.skills ?? []).map((i) => BOT_SKILLS[i]),
    ...(t.traits ?? []),
    ...(t.notTraits ?? []).map((w) => `non-${w}`),
    t.title ? `{${t.title}}` : '',
    t.personnel ? 'personnel' : '',
    t.unique ? 'unique' : '',
    t.commandsItsShip ? 'commander aboard its ship' : '',
  ]
    .filter(Boolean)
    .join(' ');

/** A partner in a form to read in review: "[rom] dissident", "3 [pa]", "dissident or [fed] [cmd]". */
function partnerText({ anyOf, count, and = [] }: PartnerRequirement): string {
  return [`${count > 1 ? `${count} ` : ''}${anyOf.map(testText).join(' or ')}`, ...and.map(partnerText)].join(' and ');
}

/**
 * A table condition in a form to read in review: "no completed missions", "2+ completed space
 * missions", "1- completed missions", "1+ navigation personnel in discard", "10+ cards in discard",
 * "1+ events in core".
 */
function tableText(t: TableCondition): string {
  const range = t.max === 0 ? 'no' : t.min !== undefined ? `${t.min}+` : `${t.max}-`;
  if (t.count === 'completedMissions') {
    return `${range} completed ${t.missiontype === 's' ? 'space ' : t.missiontype === 'p' ? 'planet ' : ''}missions`;
  }
  if (t.count === 'coreEvents') return `${range} ${t.anyOf ? `${t.anyOf.map(testText).join(' or ')} ` : ''}events in core`;
  if (t.count === 'hand') return `${range} cards in hand`;
  if (t.count === 'captives') return `${range} captives`;
  if (t.count === 'firstCompleted') return `first completed ${t.missiontype === 's' ? 'space' : 'planet'} mission`;
  if (t.count === 'commanded') return `${range} ${t.anyOf!.map(testText).join(' or ')} commanded`;
  return `${range} ${t.anyOf!.map(testText).join(' or ') || 'cards'} in discard`;
}

/**
 * A gain in a form to read in review: "facing: attributes +1; diplomacy, 2 leadership", or with its
 * mission condition, "attempting space: attributes +1; diplomacy, law", "facing [dq]: attributes +4".
 * A partner gain reads "present with [rom] dissident: …", or "facing with [maq]: …" for the facing form.
 * A table gain, always `'attempting'`, reads "while no completed missions: …" (#1352). A gain of the
 * next ability of a skill loss ends in " (next ability)" (#1360).
 */
function gainText(gain: PersonnelGain): string {
  const [i, c, s] = gain.attrs;
  const attrs = i && i === c && c === s ? [`attributes +${i}`] : gain.attrs.flatMap((d, k) => (d ? [`${ATTRIBUTE_NAMES[k]} +${d}`] : []));
  const skills = gain.skills.flatMap((n, k) =>
    n ? [n < 0 ? `loses ${BOT_SKILLS[k]}` : n > 1 ? `${n} ${BOT_SKILLS[k]}` : BOT_SKILLS[k]] : [],
  );
  const m = gain.mission;
  const mission = m
    ? [
        m.missiontype === 's' ? 'space' : m.missiontype === 'p' ? 'planet' : '',
        m.quadrant ? `[${m.quadrant}q]` : '',
        m.minPoints !== undefined ? `${m.minPoints}+ points` : '',
        m.maxPoints !== undefined ? `${m.maxPoints}- points` : '',
        ...(m.missionIcons ?? []),
        m.minBeneath !== undefined ? `${m.minBeneath}+ beneath` : '',
        m.maxBeneath !== undefined ? `${m.maxBeneath}- beneath` : '',
        m.staffedShip ? 'staffed ship there' : '',
      ].filter(Boolean)
    : [];
  // A gain against a dilemma that requires a skill (#2973): "facing [dq] requiring officer or security".
  const requiring = gain.dilemmaRequires ? [`requiring ${gain.dilemmaRequires.map((i) => BOT_SKILLS[i]).join(' or ')}`] : [];
  const head = gain.partner
    ? `${gain.condition === 'facing' ? 'facing with' : 'present with'} ${partnerText(gain.partner)}`
    : gain.table
      ? `while ${tableText(gain.table)}`
      : [gain.condition, ...mission, ...requiring].join(' ');
  const per = gain.per
    ? ` per ${gain.per.anyOf ? `${gain.per.anyOf.map(testText).join(' or ')} ` : ''}${gain.per.count}${gain.limit === undefined ? '' : ` (limit ${gain.limit})`}`
    : '';
  // A gain to the others present (#2966): "to each [sf] human present".
  const to = gain.grant ? ` to each ${[gain.grantOthers ? 'other' : '', testText(gain.grant), 'present'].filter(Boolean).join(' ')}` : '';
  // An attribute requirement met with another attribute (#3020): "integrity requirements with strength".
  const meets = gain.meets
    ? `${gain.meets.missionOnly ? 'mission ' : ''}${gain.meets.required.map((a) => ATTRIBUTE_NAMES[a]).join(' and ')} requirements with ${gain.meets.who ? `${gain.meets.each ? 'each ' : ''}${[gain.meets.who].flat().map(testText).join(' or ')} ` : ''}${ATTRIBUTE_NAMES[gain.meets.by]}`
    : '';
  const adds = gain.adds ? `${ATTRIBUTE_NAMES[gain.adds.to]} + own ${ATTRIBUTE_NAMES[gain.adds.from]}` : '';
  return `${head}${to}: ${[attrs.join(', '), skills.join(', '), meets, adds].filter(Boolean).join('; ')}${per}${gain.nextAbility ? ' (next ability)' : ''}`;
}

/** A skill loss in a form to read in review: "loses skills while 1+ [bor] non-dissident commanded, and next ability". */
const lossText = (loss: SkillLoss) =>
  `loses skills while ${loss.table ? tableText(loss.table) : `present with ${partnerText(loss.partner!)}`}${loss.nextAbility ? ', and next ability' : ''}`;

let invented = 0;
/** An invented personnel whose definition holds `abilities` (#2109): a card of its own, which no other test reads. */
const row = (abilities: AbilityInput[], skills = '', attrs: [number, number, number] = [5, 5, 5]) => {
  const name = `Invented Personnel ${++invented}`;
  INVENTED.set(name.toLowerCase(), defineCard(name, abilities));
  return {
    name: name.toLowerCase(),
    originalName: name,
    cost: '2',
    integrity: String(attrs[0]),
    cunning: String(attrs[1]),
    strength: String(attrs[2]),
    skills,
  };
};

/** The gains of an invented personnel with `abilities`, in the form of `gainText`. */
const gainsOf = (...abilities: AbilityInput[]) => personnelGainsOf(row(abilities)).map(gainText);

/** "While this personnel is facing a dilemma, …": an invented clause with `gain`. */
const facing = (gain: Omit<SelfGain, 'span'>) =>
  selfGain('While this personnel is facing a dilemma, he gains it.', { span: 'facingDilemma', ...gain });
/** "While this personnel is attempting a mission, …": an invented clause with `gain`. */
const attempting = (gain: Omit<SelfGain, 'span'>) =>
  selfGain('While this personnel is attempting a mission, he gains it.', { span: 'attemptingMission', ...gain });
const ALL = (n: number) => ({ integrity: n, cunning: n, strength: n });

/** A real card with no gain: its printed profiles, under an invented name with no definition. */
const printedOf = <C extends object>(card: C) => ({
  ...card,
  name: 'invented personnel with no gain',
  originalName: 'Invented Personnel With No Gain',
});

const skillOf = (skills: number[], name: string) => skills[BOT_SKILLS.indexOf(name)];

type BotCardRow = PilePersonnelRow & PileCardRow;

/** The pile bot's attempt of `personnel` at a plain planet mission, on the lab's table. */
const pileAttempt = (personnel: PilePersonnel[], requirements: RequirementBranch[]): PileAttempt => ({
  personnel,
  requirements,
  mission: { kind: 'planet', points: 35, span: 2, nebula: false },
  table: LAB_TABLE,
  choice: 'best',
});
const playTitles = (attempt: PileAttempt, titles: string[], rand: () => number) =>
  playPileStack(
    attempt,
    titles.map((t) => REGISTRY.get(t)!),
    rand,
  );
/** The table's attempt of `cards` at `mission`, on a table with nothing else on it. */
const tableAttemptOf = (cards: { card: BotCardRow; stopped?: boolean }[], mission: PileCardRow) =>
  pileAttemptOf({ cards, mission, placedOn: [], underMission: [], missions: [], hand: [], discard: [], turn: 1 }).attempt;

describe('the projection of the gain rows (#2109)', () => {
  it('reads an attribute change and a skill list with a level', () => {
    expect(gainsOf(facing({ attrs: ALL(1), skills: ['Diplomacy', 'Leadership', 'Leadership', 'Officer', 'Physics'] }))).toEqual([
      'facing: attributes +1; diplomacy, 2 leadership, officer, physics',
    ]);
    expect(gainsOf(facing({ attrs: { strength: 2 }, skills: ['Security'] }))).toEqual(['facing: strength +2; security']);
  });

  it('reads an attempting gain at every mission, at a space or planet mission, in a quadrant and by points', () => {
    expect(gainsOf(attempting({ skills: ['Navigation'] }))).toEqual(['attempting: navigation']);
    expect(gainsOf(attempting({ attrs: ALL(1), skills: ['Diplomacy', 'Law'], mission: { missiontype: 's' } }))).toEqual([
      'attempting space: attributes +1; diplomacy, law',
    ]);
    expect(gainsOf(attempting({ attrs: ALL(1), mission: { quadrant: 'a' } }))).toEqual(['attempting [aq]: attributes +1']);
    expect(gainsOf(attempting({ attrs: { cunning: 1 }, skills: ['Leadership', 'Leadership'], mission: { minPoints: 50 } }))).toEqual([
      'attempting 50+ points: cunning +1; 2 leadership',
    ]);
    expect(gainsOf(facing({ attrs: ALL(4), mission: { quadrant: 'd' } }))).toEqual(['facing [dq]: attributes +4']);
  });

  it('reads a partner and its count, and the facing form', () => {
    const maco = { anyOf: [{ traits: ['maco'] }], count: 3 };
    expect(gainsOf(attempting({ attrs: ALL(1), partner: maco }))).toEqual(['present with 3 maco: attributes +1']);
    const honor = { anyOf: [{ skills: [SKILL_INDEX.honor], traits: ['klingon'] }, { title: 'odo' }], count: 1 };
    expect(gainsOf(attempting({ skills: ['Honor'], partner: honor }))).toEqual(['present with honor klingon or {odo}: honor']);
    expect(gainsOf(facing({ skills: ['Intelligence'], partner: { anyOf: [{ icons: ['[maq]'] }], count: 1 } }))).toEqual([
      'facing with [maq]: intelligence',
    ]);
  });

  it('reads a table condition', () => {
    const table: TableCondition = { count: 'discardPile', anyOf: [{ affiliation: 'bajoran', personnel: true }], min: 2 };
    expect(gainsOf(attempting({ attrs: ALL(2), table }))).toEqual(['while 2+ [baj] personnel in discard: attributes +2']);
    expect(gainsOf(attempting({ skills: ['Medical'], table: { count: 'completedMissions', max: 0 } }))).toEqual([
      'while no completed missions: medical',
    ]);
  });

  it('keeps the rows in their order, reads the loss, and marks the gain of the next ability', () => {
    const loss = borgSkillLoss(
      'While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.',
      true,
    );
    const card = row([loss, facing({ skills: ['Honor'], nextAbility: true }), attempting({ skills: ['Law'] })]);
    expect(personnelGainsOf(card).map(gainText)).toEqual(['facing: honor (next ability)', 'attempting: law']);
    expect(lossText(personnelLossOf(card)!)).toBe('loses skills while 1+ [bor] non-dissident commanded, and next ability');
  });

  it('gives no gain and no loss for a card with no row, or with no definition', () => {
    const card = row([]);
    expect([personnelGainsOf(card), personnelLossOf(card)]).toEqual([[], null]);
    expect([personnelGainsOf(printedOf({})), personnelLossOf(printedOf({}))]).toEqual([[], null]);
  });
});

// The rows of the card definitions (#2109): data the bot reads, so each must be in the words it reads.
describe('the gain rows of the card definitions (#2109)', () => {
  const rows = CARD_DEFINITIONS.flatMap((d) =>
    d.abilities.flatMap((a) =>
      a.model?.concern === 'modifier' && (a.model.row.changes.selfGain || a.model.row.changes.skillLoss || a.model.row.changes.keywords)
        ? [{ title: d.title, clause: a.clause, changes: a.model.row.changes }]
        : [],
    ),
  );
  const tests = rows.flatMap(({ changes }) => [
    ...(changes.selfGain?.partner?.anyOf ?? []),
    ...(changes.selfGain?.table?.anyOf ?? []),
    ...(changes.skillLoss?.table?.anyOf ?? []),
    ...(changes.skillLoss?.partner?.anyOf ?? []),
    ...(changes.keywords?.partner?.anyOf ?? []),
  ]);

  it('opens each clause with "While"', () => {
    // Or "When this personnel is attempting a mission" (#2964), a span as "While" is (Glossary › attempting missions, 5.a, p. 16).
    // Or a "while" at the end (#2972): "Each of your Cadets is attributes +1 while he or she is facing a dilemma."
    // Or an "If" of a standing condition of its own (#3067): "If this personnel is present with three or more Holograms".
    expect(
      rows.filter(
        (r) =>
          !/^While\b/.test(r.clause) &&
          !/^If this personnel is present with /.test(r.clause) &&
          !/^When this personnel is attempting a /.test(r.clause) &&
          !/ while he or she is facing a dilemma\.$/.test(r.clause),
      ),
    ).toEqual([]);
  });

  it('spells each skill gained as `SKILLS` does', () => {
    expect(rows.flatMap((r) => (r.changes.selfGain?.skills ?? []).filter((skill) => !SKILLS.includes(skill)))).toEqual([]);
  });

  it('reads each trait word of a partner or a table test as a keyword or a species of the card data', () => {
    const words = new Set(data.flatMap((c) => [...c.keywords.split('.'), ...c.species.split('/')].map((w) => w.trim()).filter(Boolean)));
    const traits = tests.flatMap((t) => [...(t.traits ?? []), ...(t.notTraits ?? [])]);
    expect(traits.length).toBeGreaterThan(0);
    expect(traits.filter((w) => !words.has(w))).toEqual([]);
  });

  it.each(['src/lib/dilemmaBot/gains.ts', 'src/app/decks/practice/attempt.ts', 'src/app/dilemma-lab/page.tsx'])(
    'leaves every card title of these rows out of %s (#2111)',
    (file) => {
      const source = readFileSync(join(process.cwd(), file), 'utf-8').toLowerCase();
      expect(rows.map((r) => r.title).filter((t) => source.includes(t.toLowerCase()))).toEqual([]);
    },
  );

  it("holds the keyword changes of Sphere 117 (#2111), Marouk (#2837), Orum (#2838) and Satan's Robot (#3067)", () => {
    expect(rows.filter((r) => r.changes.keywords).map((r) => r.title)).toEqual([
      'Marouk Sovereign of Acamar',
      'Orum Awoken From the Nightmare',
      "Satan's Robot Dangerous Minion",
      'Sphere 117 Renegade Borg Sphere',
    ]);
  });
});

describe('the gains of the card data', () => {
  const byName = (name: string) => data.find((c) => c.originalName === name)!;

  it('reads the named cards', () => {
    expect(personnelGainsOf(byName('Tim Watters Valiant Captain')).map(gainText)).toEqual([
      'facing: attributes +1; diplomacy, 2 leadership, officer, physics',
    ]);
    expect(personnelGainsOf(byName('Seven of Nine Representative of the Hive')).map(gainText)).toEqual(['facing: strength +2; security']);
    expect(personnelGainsOf(byName('Kira Nerys Starfleet Emissary'))).toEqual([]);
    expect(personnelGainsOf(byName('Kathryn Janeway Forceful Captain')).map(gainText)).toEqual(['facing [dq]: attributes +4']);
    expect(personnelGainsOf(byName('William T. Riker Wistful Admiral')).map(gainText)).toEqual([
      'attempting space: attributes +1; diplomacy, law',
    ]);
    expect(personnelGainsOf(byName('Selar Frontier Physician')).map(gainText)).toEqual(['attempting planet: programming']);
  });

  // Every personnel the parser or the override table gives a gain or a skill loss (#1360), so a wrong
  // parse shows in review.
  it('lists every personnel with a gain', () => {
    const lines = new Set<string>();
    for (const c of data) {
      if (c.type !== 'personnel') continue;
      const loss = personnelLossOf(c);
      const parts = [...(loss ? [lossText(loss)] : []), ...personnelGainsOf(c).map(gainText)];
      if (parts.length) lines.add(`${c.originalName} | ${parts.join(' | ')}`);
    }
    expect(Array.from(lines).sort()).toEqual([
      'Akorem Laan Revered Poet | while 2+ [baj] personnel in discard: attributes +2',
      'Anneli | while 1+ events in core: attributes +1',
      "B'Elanna Torres Mostly Assimilated | loses skills while 1+ [bor] non-dissident commanded, and next ability",
      'Beverly Crusher Captain Picard *VP | attempting 40+ points: attributes +1; medical',
      'Beverly Crusher Captain Picard | attempting 40+ points: attributes +1; medical',
      'Bevvox Ancient Intellect | attempting 50+ points: cunning +1; 2 anthropology',
      'Boothby Groundskeeper | facing to each cadet present: attributes +1',
      'Bronok | attempting 30- points: attributes +1',
      'Bruce Maddox Chair of Robotics | present with android: attributes +1; exobiology, science',
      'Chakotay Freedom Fighter | facing to each other [maq] present: attributes +1',
      'Charles Tucker III "Trip" (Promo) | facing: leadership, security',
      'Charles Tucker III "Trip" | facing: leadership, security',
      'Cyber Drone | attempting [dq]: attributes +2',
      'Data Aspirer (Promo) | facing: integrity +2; honor',
      'Data Aspirer | facing: integrity +2; honor',
      'Deanna Troi Major Rakal (Promo) | present with [rom] dissident: attributes +1; intelligence, leadership, security',
      'Deanna Troi Major Rakal *VP | present with [rom] dissident: attributes +1; intelligence, leadership, security',
      'Deanna Troi Major Rakal | present with [rom] dissident: attributes +1; intelligence, leadership, security',
      'Donatra Compassionate Patriot | facing: honor, security',
      'Dorian Collins Acting Chief Petty Officer | facing: attributes +1; anthropology, engineer, geology, honor, transporters',
      'Dr. Leah Brahms Holographic Representation | attempting space: attributes +1; engineer',
      'Eight of Eleven Laura | loses skills while 1+ [bor] non-dissident commanded, and next ability',
      'Evek Harsh Interrogator | while 1+ captives: biology, law',
      'Five of Twelve Axum | loses skills while 1+ [bor] non-dissident commanded, and next ability',
      'Geordi La Forge Conn Officer | attempting planet: loses astrometrics, engineer, loses navigation, loses officer, physics, programming',
      'Gilora Rejal Subspace Researcher | facing: physics, science',
      'Grebnedlog Pakled Captain | present with non-[na]: loses honor, transporters, treachery',
      'Harry Kim Eager to Please (FOW) | facing [dq] to each programming present: attributes +1',
      'Harry Kim Eager to Please | facing [dq] to each programming present: attributes +1',
      'Hideaki Chang Conscientious Corporal | present with 3 maco: attributes +1',
      'Hoshi Sato Uneasy Educator *VP | facing: loses anthropology, loses science',
      'Hoshi Sato Uneasy Educator | facing: loses anthropology, loses science',
      'Isotope Drone | attempting 50+ points: attributes +2',
      'Jadzia Dax Communications Staffer | present with 3 [pa]: attributes +1; anthropology',
      'Jadzia Dax Science Officer (SS) | facing: geology, physics',
      'Jadzia Dax Science Officer *VP | facing: geology, physics',
      'Jadzia Dax Science Officer | facing: geology, physics',
      'Jadzia Dax Sworn Ally *VP | present with honor klingon: attributes +1; honor',
      'Jadzia Dax Sworn Ally | present with honor klingon: attributes +1; honor',
      'Jean Hajar Nova Squadron Navigator *VP | facing: attributes +1; astrometrics, navigation, physics, security, transporters',
      'Jean Hajar Nova Squadron Navigator | facing: attributes +1; astrometrics, navigation, physics, security, transporters',
      'Joe Carey Next In Line | attempting 3- beneath: attributes +1',
      'Julian Bashir Visiting Colleague | present with android: engineer, programming',
      'Jural | present with gul: physics',
      'Kang Vigilant Commander *A | facing to each klingon present: integrity +2',
      'Kang Vigilant Commander | facing to each klingon present: integrity +2',
      'Karen Farris Rigorous Leader | facing: attributes +1; astrometrics, engineer, leadership, officer, security',
      'Kasidy Yates Freighter Captain | attempting staffed ship there: attributes +2; honor, navigation',
      'Kathryn Janeway Forceful Captain (FOW) | facing [dq]: attributes +4',
      'Kathryn Janeway Forceful Captain *A | facing [dq]: attributes +4',
      'Kathryn Janeway Forceful Captain | facing [dq]: attributes +4',
      'Kathryn Janeway Mostly Assimilated | loses skills while 1+ [bor] non-dissident commanded, and next ability',
      'Kira Nerys Bit of a Fighter | while 10+ cards in discard: cunning +1; diplomacy, leadership, officer',
      'Kohlar Pilgrim Commander (FOW) | attempting [dq] to each klingon present: attributes +1',
      'Kohlar Pilgrim Commander | attempting [dq] to each klingon present: attributes +1',
      'Koloth Ingratiating Captain *A | facing to each klingon present: cunning +2',
      'Koloth Ingratiating Captain | facing to each klingon present: cunning +2',
      'Kor Courageous Governor *A | facing to each klingon present: strength +1',
      'Kor Courageous Governor | facing to each klingon present: strength +1',
      'Korinas Observer from the Obsidian Order | facing to each [car] intelligence present: integrity + own cunning',
      'Kulan Militia Soldier | while 1+ navigation personnel in discard: navigation',
      'Kurros Brilliant Tactician | attempting 50+ points: cunning +1; 2 leadership',
      'Larg Piece of Baktag | attempting: attributes +1 per assault or maneuver coreEvents (limit 3)',
      'Latara | attempting [gq]: honor, security',
      'Leonard H. McCoy Remarkable Man (Promo) | while no completed missions to each present: attributes +2',
      'Leonard H. McCoy Remarkable Man *VP | while no completed missions to each present: attributes +2',
      'Leonard H. McCoy Remarkable Man | while no completed missions to each present: attributes +2',
      'Locutus Almost Human | loses skills while 1+ [bor] non-dissident commanded, and next ability',
      'Marie Kaplan Observant Officer | attempting [dq]: biology, medical',
      'Marquay | attempting 3+ beneath: security, treachery',
      'Martok Founder False Flag Officer | attempting: integrity requirements with strength',
      'Maxwell Forrest Starfleet Executive | while first completed space mission: attributes +1',
      "Miles O'Brien Conn Officer | attempting: attributes +1 per missionSpan",
      "Miles O'Brien Friendly Repairman | attempting [gq]: cunning +1 per equipment (limit 3)",
      'Morak Pilgrim Cynic | facing [dq]: security, transporters, treachery',
      'Motura Eminent Sculptor | while no completed missions: anthropology, archaeology, diplomacy, honor, law, science | while 1- completed missions: attributes +1',
      'Nadia Myers | while 1+ completed space missions: navigation | while 2+ completed space missions: attributes +2',
      'Neelix Morale Officer (FOW) | facing [dq]: acquisition, honor',
      'Neelix Morale Officer | facing [dq]: acquisition, honor',
      'Nicholas Locarno Nova Squadron Leader | facing: diplomacy, leadership, navigation, officer, treachery',
      'One Peerless | loses skills while 1+ [bor] non-dissident commanded',
      'Opaka Healer *VP | attempting [gq]: mission cunning and strength requirements with each kai or prylar or vedek integrity',
      'Opaka Healer | attempting [gq]: mission cunning and strength requirements with each kai or prylar or vedek integrity',
      'Quark Little Green Man *VP | present with [pa]: attributes +1; acquisition, diplomacy, treachery',
      'Quark Little Green Man | present with [pa]: attributes +1; acquisition, diplomacy, treachery',
      'Riley Shepard Confident Cadet | facing: attributes +1; biology, 2 navigation, programming, security',
      'Riley Shepard Smug Saboteur | present with treachery admiral: intelligence, treachery',
      'Rom Diagnostic and Repair Technician | facing: attributes +1; astrometrics, honor, physics',
      'Rom Undercover Spy (SS) | present with dissident: astrometrics, engineer, programming',
      'Rom Undercover Spy | present with dissident: astrometrics, engineer, programming',
      'Rossi | attempting [sf]: attributes +1 per dilemmasBeneath (limit 5)',
      "S'rrel *VP | present with honor: integrity +2 | present with treachery: strength +2",
      "S'rrel | present with honor: integrity +2 | present with treachery: strength +2",
      'Scout Drone | attempting [aq]: attributes +1',
      'Selar Frontier Physician | attempting planet: programming',
      'Seth Matthews Red Squad Cadet | facing: exobiology, science',
      'Seven of Nine Annika *VP | loses skills while 1+ [bor] non-dissident commanded, and next ability | attempting [dq]: attributes +1 (next ability)',
      'Seven of Nine Annika | loses skills while 1+ [bor] non-dissident commanded, and next ability | attempting [dq]: attributes +1 (next ability)',
      'Seven of Nine Ideal Candidate | attempting 50+ points: cunning +2; exobiology',
      'Seven of Nine Representative of the Hive (FOW) | facing: strength +2; security',
      'Seven of Nine Representative of the Hive (Promo) | facing: strength +2; security',
      'Seven of Nine Representative of the Hive | facing: strength +2; security',
      'Sfreett Deadly Flower | present with [fed] and [kli] and [rom]: diplomacy, security, treachery',
      'Shran Exchange Officer | attempting to each [sf] human present: integrity +1',
      'Sito Jaxa Nova Squadron Pilot | facing: attributes +1; engineer, navigation, programming, science, transporters',
      'Six of Ten Korok | loses skills while 1+ [bor] non-dissident commanded, and next ability',
      'Soto (Klingon) | while 1+ assault or maneuver events in core: geology, treachery',
      'Soval Idealist | while no cards in hand: biology, exobiology, geology',
      'Stefan DeSeve Disillusioned Expatriate *VP | present with dissident or [fed] [cmd]: attributes +1',
      'Stefan DeSeve Disillusioned Expatriate | present with dissident or [fed] [cmd]: attributes +1',
      'Stol Wealthy Cousin | attempting: attributes +1 per non-ferengi partners (limit 3)',
      'Sullin Gifted Researcher | attempting 50+ points: cunning +1; 2 transporters',
      "T'Pol Subcommander | present with human: diplomacy, exobiology",
      'Tal Celes Imprecise Analyst | facing with commander aboard its ship: attributes +2',
      'The Doctor Shmullus | while no completed missions: medical, programming',
      'Third of Five Altruistic Individual | loses skills while 1+ [bor] non-dissident commanded, and next ability',
      'Three of Twelve Specialty Drone | attempting to each unique present: attributes +1',
      'Tim Watters Valiant Captain | facing: attributes +1; diplomacy, 2 leadership, officer, physics',
      'Treyam Militia Soldier | while 1+ medical personnel in discard: medical',
      'Tuvok Chief of Security (FOW) | facing [dq] requiring officer or security: attributes +2; security',
      'Tuvok Chief of Security *VP | facing [dq] requiring officer or security: attributes +2; security',
      'Tuvok Chief of Security | facing [dq] requiring officer or security: attributes +2; security',
      'Tuvok Mostly Assimilated | loses skills while 1+ [bor] non-dissident commanded, and next ability | facing [dq]: law, leadership, officer, security (next ability)',
      'Tuvok Undercover *VP | facing with [maq]: attributes +1; intelligence',
      'Tuvok Undercover | facing with [maq]: attributes +1; intelligence',
      'Varis Sul Tetrarch of the Paqu | while 1+ [baj] leadership personnel in discard: diplomacy, leadership',
      'Wesley Crusher Nova Squadron Pilot *A | present with cadet: loses honor, navigation, treachery',
      'Wesley Crusher Nova Squadron Pilot | present with cadet: loses honor, navigation, treachery',
      'Wesley Crusher Prodigy | facing: engineer, exobiology, navigation, science',
      'Weyoun Faithful Servant | present with {odo}: attributes +2; honor',
      'Weyoun Instrument of the Founders | present with founder: attributes +2; security',
      'William Ross "Temporary" Ally *VP | facing: intelligence, treachery',
      'William Ross "Temporary" Ally | facing: intelligence, treachery',
      'William Smillie Commander in Chief | attempting [kli]: strength requirements with [tos] integrity',
      'William T. Riker Number One *VP | facing: anthropology, security',
      'William T. Riker Number One | facing: anthropology, security',
      'William T. Riker Wistful Admiral | attempting space: attributes +1; diplomacy, law',
      'Zayra Bigoted Witness | loses skills while present with non-[baj]',
    ]);
  });
});

describe('the two profiles in a play', () => {
  const MEDICAL = [facing({ skills: ['Medical'] })];

  it('builds the dilemma profile with the gain and the requirements profile without it', () => {
    const p = botPersonnelOf(row([facing({ attrs: { strength: 2 }, skills: ['Medical'] })], 'medical'));
    expect(p.attrs).toEqual([5, 5, 7]);
    expect(skillOf(p.skills, 'medical')).toBe(2);
    expect(requirementProfileOf(p).attrs).toEqual([5, 5, 5]);
    expect(skillOf(requirementProfileOf(p).skills, 'medical')).toBe(1);
  });

  it('raises the level of a skill the personnel has, not the count of different skills', () => {
    const p = botPersonnelOf(row(MEDICAL, 'medical'));
    expect(skillOf(p.skills, 'medical')).toBe(2);
    expect(p.skills.filter((n) => n > 0)).toHaveLength(1);
  });

  it('counts a gained skill in a dilemma check and not in the requirements check', () => {
    // Trickery stops all three unless they have 2 Officer: two of them gain Officer while facing it.
    const officer = [facing({ skills: ['Officer'] })];
    const group = [pilePersonnelOf(row(officer)), pilePersonnelOf(row(officer)), pilePersonnelOf(row(MEDICAL))];
    const attempt = pileAttempt(group, parseRequirementBranches('2 Officer, Medical')!);
    const result = playTitles(attempt, ['Chula: Trickery'], seededRandom(1));
    expect(result.stopped).toBe(0);
    // The group meets 2 Officer and Medical only with the gains, which the requirements check leaves out.
    expect(result.fail).toBe(true);

    const plain = { ...attempt, personnel: [row([]), row([]), row([])].map((c) => pilePersonnelOf(c)) };
    expect(playTitles(plain, ['Chula: Trickery'], seededRandom(1)).stopped).toBe(3);
  });

  it('changes a dilemma attribute check and not the requirements check', () => {
    // Move Along Home stops all three when the highest Strength is even: 7 + 2 = 9 is odd.
    const strength = [facing({ attrs: { strength: 2 } })];
    const group = [row(strength, '', [5, 5, 7]), row(strength, '', [5, 5, 7]), row(strength, '', [5, 5, 7])].map((c) => pilePersonnelOf(c));
    const attempt = pileAttempt(group, parseRequirementBranches('Strength>21')!);
    const result = playTitles(attempt, ['Chula: Move Along Home'], seededRandom(1));
    expect(result.stopped).toBe(0);
    // 3 × 7 = 21 is not above 21; the gained 3 × 9 = 27 would be.
    expect(result.fail).toBe(true);

    const even = {
      ...attempt,
      personnel: [row([], '', [5, 5, 8]), row([], '', [5, 5, 8]), row([], '', [5, 5, 8])].map((c) => pilePersonnelOf(c)),
    };
    expect(playTitles(even, ['Chula: Move Along Home'], seededRandom(1)).stopped).toBe(3);
  });
});

describe('the gains while attempting a mission (#1350)', () => {
  const NAVIGATION = [attempting({ skills: ['Navigation'], mission: { missiontype: 's' } })];
  const SPACE = { missiontype: 's', quadrant: 'a', points: '35' };
  const PLANET = { missiontype: 'p', quadrant: 'a', points: '35' };

  it('counts an attempting gain in both profiles, and only at a mission of its type', () => {
    const atSpace = botPersonnelOf(row(NAVIGATION), SPACE);
    expect(skillOf(atSpace.skills, 'navigation')).toBe(1);
    expect(skillOf(requirementProfileOf(atSpace).skills, 'navigation')).toBe(1);

    for (const p of [botPersonnelOf(row(NAVIGATION), PLANET), botPersonnelOf(row(NAVIGATION))]) {
      expect(skillOf(p.skills, 'navigation')).toBe(0);
      expect(skillOf(requirementProfileOf(p).skills, 'navigation')).toBe(0);
    }
  });

  it('counts a facing gain at a [dq] mission in the dilemma profile only, and only in that quadrant', () => {
    const janeway = [facing({ attrs: ALL(4), mission: { quadrant: 'd' } })];
    const atDelta = botPersonnelOf(row(janeway), { ...SPACE, quadrant: 'd' });
    expect(atDelta.attrs).toEqual([9, 9, 9]);
    expect(requirementProfileOf(atDelta).attrs).toEqual([5, 5, 5]);
    expect(botPersonnelOf(row(janeway), SPACE).attrs).toEqual([5, 5, 5]);
  });

  it('reads the points of the mission', () => {
    const fifty = [attempting({ attrs: ALL(2), mission: { minPoints: 50 } })];
    expect(botPersonnelOf(row(fifty), { ...SPACE, points: '50' }).attrs).toEqual([7, 7, 7]);
    expect(botPersonnelOf(row(fifty), { ...SPACE, points: 40 }).attrs).toEqual([5, 5, 5]);
  });

  it('changes a dilemma check and the requirements check at a space mission, and neither at a planet mission', () => {
    // Move Along Home stops all three when the highest Strength is even: 8 + 1 = 9 is odd.
    const strength = [attempting({ attrs: { strength: 1 }, skills: ['Navigation'], mission: { missiontype: 's' } })];
    const group = (mission: typeof SPACE) =>
      [row(strength, '', [5, 5, 8]), row(strength, '', [5, 5, 8]), row(strength, '', [5, 5, 8])].map((c) => pilePersonnelOf(c, mission));
    // 3 × 8 = 24 is not above 24, and the base crew has no Navigation.
    const attempt = (mission: typeof SPACE) => pileAttempt(group(mission), parseRequirementBranches('Navigation, Strength>24')!);

    const space = playTitles(attempt(SPACE), ['Chula: Move Along Home'], seededRandom(1));
    expect(space).toMatchObject({ stopped: 0, fail: false });

    const planet = playTitles(attempt(PLANET), ['Chula: Move Along Home'], seededRandom(1));
    expect(planet.stopped).toBe(3);
    expect(planet.fail).toBe(true);
    expect(playTitles(attempt(PLANET), [], seededRandom(1)).fail).toBe(true);
  });

  it('gives the table and the lab the same profiles for the same crew at the same mission', () => {
    const byName = (name: string) => data.find((c) => c.originalName === name)!;
    const riker = { ...byName('William T. Riker Wistful Admiral'), type: 'personnel' } as unknown as BotCardRow;
    const mission = { ...data.find((c) => c.type === 'mission' && c.mission === 's' && c.skills)!, missiontype: 's' };
    const table = tableAttemptOf([{ card: riker }], mission);
    expect(table.personnel).toEqual([pilePersonnelOf(riker, attemptedMissionOf(mission))]);
    expect(requirementProfileOf(table.personnel[0]).skills).not.toEqual(requirementProfileOf(botPersonnelOf(riker)).skills);

    const planet = { ...mission, missiontype: 'p' };
    const atPlanet = tableAttemptOf([{ card: riker }], planet);
    expect(atPlanet.personnel).toEqual([pilePersonnelOf(riker)]);
  });
});

describe('the gains while present with a partner (#1356)', () => {
  it('gives no gain for the cards with two or three different partners', () => {
    const byName = (name: string) => data.find((c) => c.originalName === name)!;
    for (const name of ['Amanda Cole', "Talak'talan Keen Third"]) {
      expect(personnelGainsOf(byName(name))).toEqual([]);
    }
  });
});

describe('the partner gains of a group (#1356)', () => {
  const byName = (name: string) => ({ ...data.find((c) => c.originalName === name)!, type: 'personnel' }) as unknown as BotCardRow;
  const troi = byName('Deanna Troi Major Rakal');
  const dissident = byName("N'Vek Soldier of the Underground"); // [Rom], Dissident
  const tuvok = byName('Tuvok Undercover');
  const maquis = byName('Cal Hudson Convincing Recruiter'); // [Maq]
  const plain = byName('Jural'); // neither a Dissident nor [Maq]

  it("counts Troi's gain in both profiles with a Romulan Dissident, and in neither without one", () => {
    const [withPartner] = withPartnerGains([botPersonnelOf(troi), botPersonnelOf(dissident)]);
    const base = botPersonnelOf(troi);
    expect(withPartner.attrs).toEqual(base.attrs.map((a) => a + 1));
    expect(requirementProfileOf(withPartner).attrs).toEqual(base.attrs.map((a) => a + 1));
    for (const skill of ['intelligence', 'leadership', 'security']) {
      expect(skillOf(withPartner.skills, skill)).toBe(1);
      expect(skillOf(requirementProfileOf(withPartner).skills, skill)).toBe(1);
    }

    const [alone] = withPartnerGains([botPersonnelOf(troi), botPersonnelOf(plain)]);
    expect(alone.attrs).toEqual(base.attrs);
    expect(skillOf(alone.skills, 'intelligence')).toBe(0);
    expect(skillOf(requirementProfileOf(alone).skills, 'intelligence')).toBe(0);
  });

  it("counts Tuvok's gain in the dilemma profile only, with another [Maq] personnel", () => {
    const base = botPersonnelOf(tuvok);
    const [withPartner] = withPartnerGains([botPersonnelOf(tuvok), botPersonnelOf(maquis)]);
    expect(withPartner.attrs).toEqual(base.attrs.map((a) => a + 1));
    expect(skillOf(withPartner.skills, 'intelligence')).toBe(1);
    expect(requirementProfileOf(withPartner)).toEqual(requirementProfileOf(base));

    // He is [Maq] himself, and no personnel is its own partner.
    const [alone] = withPartnerGains([botPersonnelOf(tuvok), botPersonnelOf(plain)]);
    expect(alone.attrs).toEqual(base.attrs);
    expect(skillOf(alone.skills, 'intelligence')).toBe(0);
  });

  it('never makes a personnel its own partner', () => {
    const self = {
      ...row([attempting({ skills: ['Medical'], partner: { anyOf: [{ affiliation: 'romulan', traits: ['dissident'] }], count: 1 } })]),
      affiliation: 'romulan',
      keywords: 'dissident.',
    };
    const entries = partnerGainEntriesOf([botPersonnelOf(self)]);
    expect(entries).toEqual([expect.objectContaining({ personnel: 0, partners: [], count: 1 })]);
    expect(skillOf(withPartnerGains([botPersonnelOf(self)])[0].skills, 'medical')).toBe(0);

    const two = partnerGainEntriesOf([botPersonnelOf(self), botPersonnelOf(self)]);
    expect(two.map((e) => e.partners)).toEqual([[1], [0]]);
  });

  // The card data misspells his Engineer "Enginner"; his row reads Engineer (#2109).
  it('gives Rom, Undercover Spy Astrometrics, Engineer and Programming with a Dissident, and nothing without one', () => {
    const rom = byName('Rom Undercover Spy');
    const levels = (skills: number[]) => ['astrometrics', 'engineer', 'programming'].map((k) => skillOf(skills, k));
    const base = levels(botPersonnelOf(rom).skills);
    const [withDissident] = withPartnerGains([botPersonnelOf(rom), botPersonnelOf(dissident)]);
    expect(levels(withDissident.skills)).toEqual(base.map((n) => n + 1));
    expect(levels(requirementProfileOf(withDissident).skills)).toEqual(base.map((n) => n + 1));
    const [alone] = withPartnerGains([botPersonnelOf(rom), botPersonnelOf(plain)]);
    expect(levels(alone.skills)).toEqual(base);
    // His reprint shares the row.
    expect(personnelGainsOf(byName('Rom Undercover Spy (SS)'))).toEqual(personnelGainsOf(rom));
  });

  it('counts no partner gain for one personnel built alone', () => {
    const p = botPersonnelOf(troi);
    expect(p.partnerGains).toHaveLength(1);
    expect(skillOf(p.skills, 'intelligence')).toBe(0);
    expect(skillOf(requirementProfileOf(p).skills, 'intelligence')).toBe(0);
  });

  it('needs the count of different partners', () => {
    const jadzia = byName('Jadzia Dax Communications Staffer');
    const pa = byName('Quark Little Green Man'); // not [Pa]
    const paPersonnel = data.filter((c) => c.type === 'personnel' && c.icons.includes('[pa]')).slice(0, 3) as unknown as BotCardRow[];
    const two = withPartnerGains([jadzia, ...paPersonnel.slice(0, 2), pa].map((c) => botPersonnelOf(c)));
    expect(skillOf(two[0].skills, 'anthropology')).toBe(0);
    const three = withPartnerGains([jadzia, ...paPersonnel].map((c) => botPersonnelOf(c)));
    expect(skillOf(three[0].skills, 'anthropology')).toBe(1);
  });

  it('gives the table and the lab the same profiles for the same crew', () => {
    const found = data.find((c) => c.type === 'mission' && c.skills)!;
    const mission = { ...found, missiontype: found.mission };
    const table = tableAttemptOf([{ card: troi }, { card: dissident }, { card: plain }], mission);
    const lab = partnerGroupOf([troi, dissident, plain].map((c) => pilePersonnelOf(c, attemptedMissionOf(mission)))).personnel;
    expect(table.personnel).toEqual(lab);
    expect(skillOf(requirementProfileOf(table.personnel[0]).skills, 'leadership')).toBe(1);

    // A stopped Dissident is left out of the group, so Troi has no partner.
    const stopped = tableAttemptOf([{ card: troi }, { card: dissident, stopped: true }], mission);
    expect(skillOf(requirementProfileOf(stopped.personnel[0]).skills, 'leadership')).toBe(0);
  });
});

describe('the partner gains in a play (#1357)', () => {
  // The cases that play a stack are in `pile/chulaPile.test.ts`, on the pile play (#1507).
  const byName = (name: string) => ({ ...data.find((c) => c.originalName === name)!, type: 'personnel' }) as unknown as BotCardRow;
  const troi = byName('Deanna Troi Major Rakal'); // 6/5/4; with a Dissident 7/6/5 and Intelligence, Leadership, Security
  const dissident = byName("N'Vek Soldier of the Underground"); // [Rom], Dissident, 4/5/6
  const jural = byName('Jural'); // 4/6/5, no Security
  const groupOf = (cards: BotCardRow[]) => partnerGroupOf(cards.map((c) => botPersonnelOf(c)));

  it('keeps live data only for the personnel with a gain some partners can meet', () => {
    const { livePartners } = groupOf([troi, dissident, jural]);
    expect(livePartners).toEqual([
      expect.objectContaining({ personnel: 0, gains: [expect.objectContaining({ partners: [1], count: 1, attempting: true })] }),
    ]);
    expect(livePartners![0].base.attrs).toEqual([6, 5, 4]);
    // Jural needs a Gul, and nobody is one.
    expect(groupOf([troi, jural]).livePartners).toBeUndefined();
  });

  describe('a crew with no "present with" text', () => {
    const crew = data.filter((c) => c.type === 'personnel' && !c.gametext.includes('present')).slice(0, 12) as unknown as BotCardRow[];
    const found = data.find((c) => c.type === 'mission' && c.skills && parseRequirementBranches(c.skills))!;
    const mission = { ...found, missiontype: found.mission };
    const drawn = [
      'Echoes',
      'The Dice',
      'Pick One to Save Two',
      'The Chandra',
      'Trickery',
      'Unfortunate Roll',
      'The Precipice',
      'The Game',
      'Move Along Home',
      'Echoes',
      'The Dice',
      'Pick One to Save Two',
    ].map((t) => `Chula: ${t}`);

    it('carries no partner data, and plays as a hand-built attempt of the same personnel', () => {
      const table = tableAttemptOf(
        crew.map((card) => ({ card })),
        mission,
      );
      expect(table.livePartners).toBeUndefined();
      const hand: PileAttempt = { ...table, personnel: crew.map((c) => pilePersonnelOf(c, attemptedMissionOf(mission))) };
      expect(scorePileStack(table, drawn.slice(0, 6), 200, 3)).toEqual(scorePileStack(hand, drawn.slice(0, 6), 200, 3));
    });

    it('chooses a stack for 12 personnel within a generous time bound', () => {
      const table = tableAttemptOf(
        crew.map((card) => ({ card })),
        mission,
      );
      const start = Date.now();
      choosePileStack(table, drawn, 12, 1);
      expect(Date.now() - start).toBeLessThan(20000);
    });
  });
});

describe('the gains on the player table (#1352)', () => {
  const byName = (name: string) => data.find((c) => c.originalName === name)! as unknown as BotCardRow;
  const traitsOf = (name: string, type = 'personnel') => ({ ...partnerTraitsOf(byName(name)), type });
  const facts = (overrides: Partial<BotTableFacts> = {}): BotTableFacts => ({
    completedMissions: [],
    discardPile: [],
    coreEvents: 0,
    events: [],
    commanded: [],
    hand: 1,
    captives: 0,
    ...overrides,
  });
  const both = (p: ReturnType<typeof botPersonnelOf>, skill: string) => [
    skillOf(p.skills, skill),
    skillOf(requirementProfileOf(p).skills, skill),
  ];

  it('gives no gain for a condition on an opponent or the hand', () => {
    expect(personnelGainsOf(byName('Rusot Proud Nationalist'))).toEqual([]);
    expect(personnelGainsOf(byName('Richardson'))).toEqual([]);
  });

  it('counts The Doctor, Shmullus only while no mission is completed', () => {
    const doctor = byName('The Doctor Shmullus');
    const open = botPersonnelOf(doctor, undefined, facts());
    expect(both(open, 'medical')).toEqual([2, 2]);
    expect(both(open, 'programming')).toEqual([1, 1]);
    const completed = botPersonnelOf(doctor, undefined, facts({ completedMissions: ['p'] }));
    expect(both(completed, 'medical')).toEqual([1, 1]);
    expect(both(completed, 'programming')).toEqual([0, 0]);
  });

  it('counts Kulan only while a Navigation personnel is in the discard pile', () => {
    const kulan = byName('Kulan Militia Soldier');
    const navigator = traitsOf('Kulan Militia Soldier');
    expect(both(botPersonnelOf(kulan, undefined, facts({ discardPile: [navigator] })), 'navigation')).toEqual([2, 2]);
    // An event, and a personnel with no Navigation, do not count.
    const event = { ...navigator, type: 'event' };
    const other = traitsOf('The Doctor Shmullus');
    expect(both(botPersonnelOf(kulan, undefined, facts({ discardPile: [event, other] })), 'navigation')).toEqual([1, 1]);
  });

  it('counts every table gain in the lab, which has no table', () => {
    expect(both(botPersonnelOf(byName('The Doctor Shmullus')), 'programming')).toEqual([1, 1]);
    expect(both(botPersonnelOf(byName('Kulan Militia Soldier')), 'navigation')).toEqual([2, 2]);
  });

  it('counts no gain of Rusot, with facts or without', () => {
    const rusot = byName('Rusot Proud Nationalist');
    const base = botPersonnelOf(printedOf(rusot));
    for (const p of [botPersonnelOf(rusot), botPersonnelOf(rusot, undefined, facts({ coreEvents: 5 }))]) {
      expect(p.skills).toEqual(base.skills);
      expect(requirementProfileOf(p).skills).toEqual(base.skills);
    }
  });

  it('counts the core events, the completed missions of a type, and the size of the discard pile', () => {
    const anneli = byName('Anneli');
    const printed = botPersonnelOf(anneli, undefined, facts()).attrs;
    expect(botPersonnelOf(anneli, undefined, facts({ coreEvents: 1 })).attrs).toEqual(printed.map((n) => n + 1));

    const nadia = byName('Nadia Myers');
    expect(skillOf(botPersonnelOf(nadia, undefined, facts({ completedMissions: ['p'] })).skills, 'navigation')).toBe(
      skillOf(botPersonnelOf(nadia, undefined, facts()).skills, 'navigation'),
    );
    expect(skillOf(botPersonnelOf(nadia, undefined, facts({ completedMissions: ['s'] })).skills, 'navigation')).toBe(
      skillOf(botPersonnelOf(nadia, undefined, facts()).skills, 'navigation') + 1,
    );

    const kira = byName('Kira Nerys Bit of a Fighter');
    const event = traitsOf('Anneli', 'event');
    expect(skillOf(botPersonnelOf(kira, undefined, facts({ discardPile: new Array(9).fill(event) })).skills, 'officer')).toBe(0);
    expect(skillOf(botPersonnelOf(kira, undefined, facts({ discardPile: new Array(10).fill(event) })).skills, 'officer')).toBe(1);
  });
});

describe('the skill loss while you command a [bor] non-dissident personnel (#1360)', () => {
  const byName = (name: string) => data.find((c) => c.originalName === name)! as unknown as BotCardRow;
  const facts = (commanded: string[]): BotTableFacts => ({
    completedMissions: [],
    discardPile: [],
    coreEvents: 0,
    events: [],
    commanded: commanded.map((name) => partnerTraitsOf(byName(name))),
    hand: 1,
    captives: 0,
  });
  const DQ = attemptedMissionOf({ missiontype: 'p', quadrant: 'd', points: '35' });
  const tuvok = byName('Tuvok Mostly Assimilated');
  const printed = botPersonnelOf(printedOf(tuvok));
  const levels = (p: ReturnType<typeof botPersonnelOf>) => [p.skills, requirementProfileOf(p).skills];
  const none = new Array(BOT_SKILLS.length).fill(0);

  it('reads the loss, its condition and its next ability', () => {
    expect(personnelLossOf(tuvok)).toEqual({
      table: { count: 'commanded', anyOf: [{ affiliation: 'borg', notTraits: ['dissident'] }], min: 1 },
      nextAbility: true,
    });
    expect(personnelLossOf(byName('One Peerless'))?.nextAbility).toBe(false);
    expect(personnelLossOf(byName('Cyber Drone'))).toBeNull();
  });

  it('takes every skill of Tuvok and his [dq] gain while the player commands a Borg non-Dissident', () => {
    const lost = botPersonnelOf(tuvok, DQ, facts(['Tuvok Mostly Assimilated', 'Cyber Drone']));
    expect(levels(lost)).toEqual([none, none]);
    // The partner tests of other personnel still read his printed skills.
    expect(lost.traits!.skills).toEqual(printed.skills);
  });

  it('keeps his skills and his [dq] gain while the player commands only Borg Dissidents, himself included', () => {
    const kept = botPersonnelOf(tuvok, DQ, facts(['Tuvok Mostly Assimilated', 'Seven of Nine Annika']));
    expect(levels(kept)[1]).toEqual(printed.skills);
    for (const skill of ['law', 'leadership', 'officer']) expect(skillOf(kept.skills, skill)).toBe(1);
    expect(skillOf(kept.skills, 'security')).toBe(2);
  });

  it('takes his skills in the lab, which has no table', () => {
    expect(levels(botPersonnelOf(tuvok))).toEqual([none, none]);
    expect(levels(botPersonnelOf(tuvok, DQ))).toEqual([none, none]);
  });

  describe('with Sphere 117, Renegade Borg Sphere (#1363)', () => {
    const inst = (id: string, name: string): CardInstance => ({ id, card: byName(name), face: 'up' });
    const dq = byName('Nudios Reestablish Neural Cooperative');
    const aq = data.find((c) => c.type === 'mission' && c.quadrant === 'a')!;
    // Tuvok at mission 0, a Cyber Drone on a ship at mission 1, the ship Sphere 117 unless `ship` says otherwise.
    const tableOf = ({ quadrant = 'd', ship = 'Sphere 117 Renegade Borg Sphere', crew = ['Cyber Drone'] } = {}): TableState => {
      const slot = (overrides: Partial<MissionSlot>): MissionSlot => ({
        mission: null,
        ships: [],
        awayTeam: [],
        underMission: [],
        ...overrides,
      });
      const missionOf = (i: number) => ({ id: `m${i}`, card: i === 4 && quadrant !== 'd' ? aq : dq, face: 'up' as const });
      return {
        ...initialTableState,
        missions: [
          slot({ mission: missionOf(0), awayTeam: [inst('t', 'Tuvok Mostly Assimilated')] }),
          slot({ mission: missionOf(1), ships: [{ ...inst('s', ship), crew: crew.map((name, i) => inst(`c${i}`, name)) }] }),
          slot({ mission: missionOf(2) }),
          slot({ mission: missionOf(3) }),
          slot({ mission: missionOf(4) }),
        ],
      };
    };
    const tuvokAt = (t: TableState) => botPersonnelOf(tuvok, DQ, botTableFactsOf(t));

    it('turns a commanded Drone into a Dissident while Sphere 117 holds, and leaves it alone otherwise', () => {
      const drone = (t: TableState) => botTableFactsOf(t).commanded.find((c) => c.name === 'cyber drone')!.keywords;
      expect(drone(tableOf())).toContain('dissident');
      expect(drone(tableOf())).not.toContain('drone');
      expect(drone(tableOf({ quadrant: 'a' }))).toEqual(['drone']);
      expect(drone(tableOf({ ship: 'Cyber Drone' }))).toEqual(['drone']);
      const queen = (t: TableState) => botTableFactsOf(t).commanded.find((c) => c.cardTitle === 'borg queen')!.keywords;
      expect(queen(tableOf({ crew: ['Cyber Drone', 'Borg Queen Bringer of Order'] }))).not.toContain('dissident');
    });

    it("keeps Tuvok's skills and his [dq] gain when his only [Bor] non-Dissident is a Drone", () => {
      const kept = tuvokAt(tableOf());
      expect(levels(kept)[1]).toEqual(printed.skills);
      expect(skillOf(kept.skills, 'security')).toBe(2);
    });

    it('takes his skills with a non-[DQ] mission, with no Sphere 117, or with a Borg Queen', () => {
      expect(levels(tuvokAt(tableOf({ quadrant: 'a' })))).toEqual([none, none]);
      expect(levels(tuvokAt(tableOf({ ship: 'Cyber Drone' })))).toEqual([none, none]);
      expect(levels(tuvokAt(tableOf({ crew: ['Cyber Drone', 'Borg Queen Bringer of Order'] })))).toEqual([none, none]);
    });

    it('ignores an empty mission slot', () => {
      const t = tableOf();
      const half: TableState = { ...t, missions: t.missions.map((s, i) => (i === 4 ? { ...s, mission: null } : s)) };
      expect(levels(tuvokAt(half))[1]).toEqual(printed.skills);
    });

    it('keeps his skills in the lab only when the deck says Sphere 117 holds', () => {
      expect(levels(botPersonnelOf(tuvok, DQ, undefined, true))[1]).toEqual(printed.skills);
      expect(levels(botPersonnelOf(tuvok, DQ, undefined, false))).toEqual([none, none]);
    });
  });

  it('drops the attributes of Seven of Nine, Annika, the gain of her next ability, with her skills', () => {
    const seven = byName('Seven of Nine Annika');
    const base = botPersonnelOf(printedOf(seven));
    expect(botPersonnelOf(seven, DQ, facts(['Cyber Drone'])).attrs).toEqual(base.attrs);
    expect(botPersonnelOf(seven, DQ, facts([])).attrs).toEqual(base.attrs.map((n) => n + 1));
  });
});
