import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { BOT_COUNTED_CREW } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';
import { BotTableFacts } from '../../../lib/dilemmaBot/gains';
import { PileCardRow, PilePersonnelRow, PileTableInput, pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { partnerTraitsOf, requirementProfileOf } from '../../../lib/dilemmaBot/simulator';
import { cardDefinitionOf } from '../../../lib/cards';
import { tableCountsGain } from '../../../lib/modifiers';
import type { SelfGain } from '../../../lib/dilemmaBot/gains';

// The counted gains of a personnel to itself (#2965): "attributes +1 for each …", each capped at its limit, read as the
// bot's attempt is built. Rows are lowercased as `parseCardData` makes them; the partners and the events are invented.

const personnel = (name: string, extra: Partial<PilePersonnelRow> = {}): PilePersonnelRow => ({
  name: name.toLowerCase(),
  originalName: name,
  type: 'personnel',
  cost: '2',
  integrity: '4',
  cunning: '4',
  strength: '4',
  skills: '',
  affiliation: 'federation',
  species: 'human',
  keywords: '',
  icons: '',
  ...extra,
});

const mission = (extra: Partial<PileCardRow> = {}): PileCardRow => ({
  name: 'invented mission',
  originalName: 'Invented Mission',
  type: 'mission',
  missiontype: 'p',
  quadrant: 'a',
  points: '35',
  affiliation: '[fed][sf]',
  skills: 'Diplomacy',
  ...extra,
});

const dilemma = (n: number): PileCardRow => ({ name: `invented dilemma ${n}`, originalName: `Invented Dilemma ${n}`, type: 'dilemma' });
// An equipment of the attempting row, beside the personnel: only its type is read.
const equipment = (n: number) =>
  ({ name: `invented equipment ${n}`, originalName: `Invented Equipment ${n}`, type: 'equipment' }) as unknown as PilePersonnelRow;
const event = (name: string, keywords: string) => ({ ...partnerTraitsOf({ name, keywords }), type: 'event' });

const input = (cards: PilePersonnelRow[], over: Partial<PileTableInput> = {}): PileTableInput => {
  const m = over.mission ?? mission();
  return {
    cards: cards.map((card, i) => ({ id: `card-${i}`, card })),
    mission: m,
    placedOn: [],
    underMission: [],
    missions: [{ mission: m }],
    hand: [],
    discard: [],
    turn: 1,
    ...over,
  };
};

/** The dilemma and the requirement profiles' Integrity, Cunning, Strength of the first attempting personnel. */
const attrsOf = (i: PileTableInput) => {
  const p = pileAttemptOf(i).attempt.personnel[0];
  return [p.attrs, requirementProfileOf(p).attrs];
};

const selfGainsOfDefinition = (name: string): SelfGain[] =>
  (cardDefinitionOf(name)?.abilities ?? []).flatMap((a) =>
    a.model?.concern === 'modifier' && a.model.row.changes.selfGain ? [a.model.row.changes.selfGain] : [],
  );

const facts = (events: BotTableFacts['events']): BotTableFacts => ({
  completedMissions: [],
  discardPile: [],
  coreEvents: events.length,
  events,
  commanded: [],
  hand: 0,
  captives: 0,
});

describe('Stol Wealthy Cousin (#2965)', () => {
  // "While this personnel is attempting a mission, he is attributes +1 for each non-Ferengi personnel present (limit +3)."
  const stol = personnel('Stol Wealthy Cousin', { affiliation: 'ferengi', species: 'ferengi' });
  const ferengi = (n: number) => personnel(`Invented Ferengi ${n}`, { affiliation: 'ferengi', species: 'ferengi' });
  const human = (n: number) => personnel(`Invented Human ${n}`);

  it('counts the other personnel of his group that are not Ferengi', () => {
    expect(attrsOf(input([stol, human(1), ferengi(1), human(2)]))).toEqual([
      [6, 6, 6],
      [6, 6, 6],
    ]);
  });

  it('gains nothing with only Ferengi beside him, and never counts himself', () => {
    expect(attrsOf(input([stol, ferengi(1)]))[0]).toEqual([4, 4, 4]);
  });

  it('stops at +3', () => {
    expect(attrsOf(input([stol, human(1), human(2), human(3), human(4), human(5)]))[0]).toEqual([7, 7, 7]);
  });
});

describe('Larg Piece of Baktag (#2965)', () => {
  // "While this personnel is attempting a mission, he is attributes +1 for each Assault and Maneuver event you command (limit +3)."
  const larg = personnel('Larg Piece of Baktag', { affiliation: 'klingon', species: 'klingon' });

  it('counts the events of the core with the keyword Assault or Maneuver', () => {
    const core = [
      event('Invented Assault', 'assault'),
      event('Invented Maneuver', 'maneuver. decay: 3'),
      event('Invented Other', 'decay: 2'),
    ];
    expect(attrsOf(input([larg], { facts: facts(core) }))).toEqual([
      [6, 6, 6],
      [6, 6, 6],
    ]);
  });

  it('stops at +3, and counts nothing with no event or no table', () => {
    const core = [1, 2, 3, 4].map((n) => event(`Invented Assault ${n}`, 'assault'));
    expect(attrsOf(input([larg], { facts: facts(core) }))[0]).toEqual([7, 7, 7]);
    expect(attrsOf(input([larg], { facts: facts([]) }))[0]).toEqual([4, 4, 4]);
    expect(attrsOf(input([larg]))[0]).toEqual([4, 4, 4]);
  });
});

describe("Miles O'Brien Friendly Repairman (#2965)", () => {
  // "While this personnel is attempting a [GQ] mission, he is Cunning +1 for each equipment he is equipped with (limit +3)."
  const obrien = personnel("Miles O'Brien Friendly Repairman");
  const gamma = mission({ quadrant: 'g' });

  it('counts the equipment of his attempting group at a [GQ] mission', () => {
    expect(attrsOf(input([obrien, equipment(1), equipment(2)], { mission: gamma }))).toEqual([
      [4, 6, 4],
      [4, 6, 4],
    ]);
  });

  it('stops at +3, and gains nothing at a mission of another quadrant', () => {
    const four = [1, 2, 3, 4].map(equipment);
    expect(attrsOf(input([obrien, ...four], { mission: gamma }))[0]).toEqual([4, 7, 4]);
    expect(attrsOf(input([obrien, ...four]))[0]).toEqual([4, 4, 4]);
  });
});

describe('Rossi (#2965)', () => {
  // "While attempting a [SF] mission, this personnel is attributes +1 for each dilemma beneath this mission (limit +5)."
  const rossi = personnel('Rossi', { affiliation: 'starfleet' });

  it('counts the dilemmas beneath a [SF] mission', () => {
    const under = [dilemma(1), dilemma(2), { name: 'invented event', type: 'event' }];
    expect(attrsOf(input([rossi], { underMission: under }))).toEqual([
      [6, 6, 6],
      [6, 6, 6],
    ]);
  });

  it('stops at +5, and gains nothing at a mission with no [SF] icon', () => {
    const under = [1, 2, 3, 4, 5, 6].map(dilemma);
    expect(attrsOf(input([rossi], { underMission: under }))[0]).toEqual([9, 9, 9]);
    expect(attrsOf(input([rossi], { underMission: under, mission: mission({ affiliation: '[fed]' }) }))[0]).toEqual([4, 4, 4]);
  });
});

describe('the counted gains on the table at rest (#2965)', () => {
  it('are counted by the bot during an attempt, never by the table', () => {
    for (const name of ['Stol Wealthy Cousin', 'Larg Piece of Baktag', "Miles O'Brien Friendly Repairman", 'Rossi']) {
      const rows = selfGainsOfDefinition(name);
      expect(rows).toHaveLength(1);
      expect(rows.map(tableCountsGain)).toEqual([false]);
    }
  });
});

describe('`?fixture=bot-counted` (#2965)', () => {
  it("counts Stol Wealthy Cousin's +3 in the attempt at Bilana System", () => {
    const rows = extractDrawDeck(deckFromTsv(BOT_COUNTED_CREW.map((n) => `1\t${n}`).join('\n'), cardData));
    const { table } = dealRevealFixtureWithDeck('bot-counted', false, { crew: rows, hand: [] });
    const attempt = table.attempt!;
    const built = pileAttemptOf(pileTableInputOf(table, attempt.missionIndex, attempt.shipId));
    const stol = built.attempt.personnel.find((p) => p.name === 'Stol Wealthy Cousin')!;
    expect(stol.attrs).toEqual([7, 7, 7]);
  });
});
