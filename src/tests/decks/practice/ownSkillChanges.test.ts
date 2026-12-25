// Issue #2837 (batch 15a of #2774, of #2758): a personnel that gains skills and loses one level of others while its
// condition holds, on the table and for the dilemma bot, and Marouk's change of the Gatherers at her mission.
//
// "When a skill is lost, only one level of that skill is lost" (Rulebook v4, Glossary › skills, p. 19).
import { keywordsOf } from '../../../lib/modifiers';
import { requirementProfileOf } from '../../../lib/dilemmaBot/simulator';
import { BOT_SKILLS } from '../../../lib/dilemmaBot/requirements';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { skillLevelsOnTableOf } from '../../../app/decks/practice/orders';
import { CardInstance, initialTableState, TableState } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { cardData } from '../../fixtures/botFixtureTables';

const inst = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const card = cardData.find((r) => r.originalName === name);
  if (!card) throw new Error(`no row ${name}`);
  return { id, card, face: 'up', ...extra };
};
interface Place {
  team?: CardInstance[];
  crew?: CardInstance[];
  mission?: { missiontype?: string; quadrant?: string };
}
const tableOf = ({ team = [], crew = [], mission = {} }: Place, completed = false): TableState => {
  const table = initialTableState;
  const planet = { type: 'mission', missiontype: 'p', quadrant: 'a', points: 30, span: 2, affiliation: '', requirements: '', gametext: '' };
  const slot = (i: number, extra: object) => ({
    id: `m${i}`,
    card: { ...planet, ...extra, name: `invented mission ${i}`, originalName: `Invented Mission ${i}` },
  });
  return {
    ...table,
    missions: table.missions.map((m, i) => ({
      ...m,
      mission: slot(i, i === 0 ? mission : {}),
      awayTeam: i === 0 ? team : [],
      ships: i === 0 && crew.length ? [{ ...inst('ship', 'Bajoran Interceptor'), crew }] : [],
      completed: i === 1 && completed,
    })),
  } as TableState;
};
const onTable = (t: TableState, id: string) =>
  skillLevelsOnTableOf(t, id)
    .map((s) => s.toLowerCase())
    .sort();
// The skills the bot counts, against a dilemma and for the mission's requirements.
const forBot = (t: TableState, id: string, shipId?: string) => {
  const input = pileTableInputOf(t, 0, shipId, true);
  const { attempt, personnelIds } = pileAttemptOf(input);
  const p = attempt.personnel[personnelIds.indexOf(id)];
  const words = (skills: ArrayLike<number>) =>
    Array.from(skills)
      .flatMap((n, i) => Array<string>(n).fill(BOT_SKILLS[i]))
      .sort();
  expect(words(requirementProfileOf(p).skills)).toEqual(words(p.skills));
  return words(p.skills);
};
const words = (text: string) => text.toLowerCase().split(' ').sort();
const both = (t: TableState, id: string, skills: string, shipId?: string) => {
  expect(onTable(t, id)).toEqual(words(skills));
  expect(forBot(t, id, shipId)).toEqual(words(skills));
};

describe('Marie Kaplan Observant Officer (#2837)', () => {
  const marie = inst('x', 'Marie Kaplan Observant Officer');
  it('gains Biology and a second Medical at a [DQ] mission, in the away team and aboard a ship', () => {
    both(tableOf({ team: [marie], mission: { quadrant: 'd' } }), 'x', 'Archaeology Biology Medical Medical Science Transporters');
    both(
      tableOf({ crew: [marie], mission: { quadrant: 'd', missiontype: 's' } }),
      'x',
      'Archaeology Biology Medical Medical Science Transporters',
      'ship',
    );
  });
  it('has her printed skills at another mission, and while stopped', () => {
    both(tableOf({ team: [marie] }), 'x', 'Archaeology Medical Science Transporters');
    expect(onTable(tableOf({ team: [{ ...marie, stopped: true }], mission: { quadrant: 'd' } }), 'x')).toEqual(
      words('Archaeology Medical Science Transporters'),
    );
  });
});

describe('Geordi La Forge Conn Officer (#2837)', () => {
  const geordi = inst('x', 'Geordi La Forge Conn Officer');
  it('swaps his three skills on a planet', () => {
    both(tableOf({ team: [geordi] }), 'x', 'Engineer Physics Programming');
  });
  it('keeps them aboard a ship, at a planet mission too', () => {
    expect(onTable(tableOf({ crew: [geordi] }), 'x')).toEqual(words('Astrometrics Navigation Officer'));
    both(tableOf({ crew: [geordi], mission: { missiontype: 's' } }), 'x', 'Astrometrics Navigation Officer', 'ship');
  });
});

describe('Wesley Crusher Nova Squadron Pilot and Grebnedlog Pakled Captain (#2837)', () => {
  const wesley = inst('x', 'Wesley Crusher Nova Squadron Pilot');
  const greb = inst('x', 'Grebnedlog Pakled Captain');
  it('Wesley loses Honor and gains two skills with another Cadet present', () => {
    const cadet = inst('c', 'Sito Jaxa Nova Squadron Pilot');
    both(tableOf({ team: [wesley, cadet] }), 'x', 'Astrometrics Navigation Navigation Physics Programming Treachery');
    both(tableOf({ team: [wesley, greb] }), 'x', 'Astrometrics Honor Navigation Physics Programming');
    expect(onTable(tableOf({ team: [wesley], crew: [cadet] }), 'x')).toContain('honor');
  });
  it('Grebnedlog loses Honor and gains two skills with a non-[NA] personnel present', () => {
    both(tableOf({ team: [greb, inst('c', 'Geordi La Forge Conn Officer')] }), 'x', 'Exobiology Leadership Officer Transporters Treachery');
    both(tableOf({ team: [greb, inst('c', 'Volnoth')] }), 'x', 'Exobiology Honor Leadership Officer');
  });
  it('loses one level only: a second Honor stays', () => {
    const two = { ...greb, card: { ...greb.card, skills: String(greb.card!.skills).replace(/honor/i, '2 Honor') } };
    const t = tableOf({ team: [two, inst('c', 'Geordi La Forge Conn Officer')] });
    both(t, 'x', 'Exobiology Honor Leadership Officer Transporters Treachery');
  });
});

describe('Motura Eminent Sculptor (#2837)', () => {
  const motura = inst('x', 'Motura Eminent Sculptor');
  const printed = 'Anthropology Archaeology Diplomacy Honor Law Science';
  it('has each of his skills twice until a mission is completed', () => {
    both(tableOf({ team: [motura] }), 'x', `${printed} ${printed}`);
    both(tableOf({ team: [motura] }, true), 'x', printed);
  });
});

describe('Marouk Sovereign of Acamar (#2837)', () => {
  const marouk = inst('m', 'Marouk Sovereign of Acamar');
  const volnoth = inst('x', 'Volnoth');
  const keywords = (t: TableState, id: string) => {
    const { view } = tableReadOf(t);
    const card = view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)]).find((c) => c.id === id)!;
    return keywordsOf(view, card);
  };
  const printed = 'Anthropology Archaeology Engineer Exobiology';
  it('gives a Gatherer at her mission Geology and takes Thief from him, aboard a ship there too', () => {
    const t = tableOf({ team: [marouk, volnoth] });
    both(t, 'x', `${printed} Geology`);
    expect(keywords(t, 'x')).toEqual(['gatherer']);
    const apart = tableOf({ team: [volnoth], crew: [marouk] });
    both(apart, 'x', `${printed} Geology`);
    expect(keywords(apart, 'x')).toEqual(['gatherer']);
  });
  it('changes neither her nor a personnel that is no Gatherer', () => {
    const t = tableOf({ team: [marouk, volnoth, inst('g', 'Geordi La Forge Conn Officer')] });
    both(t, 'm', 'Diplomacy Law Leadership Leadership');
    expect(onTable(t, 'g')).not.toContain('geology');
  });
  it('changes nobody while she is stopped or elsewhere', () => {
    for (const t of [tableOf({ team: [{ ...marouk, stopped: true }, volnoth] }), tableOf({ team: [volnoth] })]) {
      expect(onTable(t, 'x')).toEqual(words(printed));
      expect(keywords(t, 'x')).toEqual(['gatherer', 'thief']);
    }
  });
});
