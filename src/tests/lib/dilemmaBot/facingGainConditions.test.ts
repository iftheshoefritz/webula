// Issue #2973 (batch 10b-3 of #2843, of #2758): new conditions of a personnel's own gain while it faces a dilemma.
//
// Tal Celes Imprecise Analyst (34V034): "While this personnel is facing a dilemma, if your corresponding Commander is
// present and aboard his or her ship, this personnel is attributes +2." A partner of her attempting group aboard the ship
// it is the Commander of ("Commander: <ship>", Glossary › Commander, p. 16): the table marks it (`commandsItsShip`), and
// the lab, which has no ship, takes a "Commander:" keyword for it.
//
// Tuvok Chief of Security (10R085): "While this personnel is facing a dilemma that requires Officer or Security at a [DQ]
// mission, he is attributes +2 and gains Security." A `dilemmaRequires` gain: the play settles it as it faces each
// dilemma, from the skills that dilemma's own checks read (`requiredSkillsOf`).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { botResolveOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { cardDefinitionOf } from '../../../lib/cards';
import { attemptedMissionOf, personnelGainsOf } from '../../../lib/dilemmaBot/gains';
import { labPileAttemptOf, labRowOf } from '../../../lib/dilemmaBot/pile/labAttempt';
import type { DilemmaModel, PileAttempt } from '../../../lib/dilemmaBot/pile/model';
import { playPileStack, requiredSkillsOf, type PlayState } from '../../../lib/dilemmaBot/pile/play';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import { SKILL_INDEX, parseRequirementBranches } from '../../../lib/dilemmaBot/requirements';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { partnerGroupOf, seededRandom } from '../../../lib/dilemmaBot/simulator';
import { tableCountsGain } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TAL = 'Tal Celes Imprecise Analyst';
const JANEWAY = 'Kathryn Janeway Forceful Captain'; // Commander: U.S.S. Voyager.
const PICARD = 'Jean-Luc Picard Vintner'; // no Commander keyword
const VOYAGER = 'U.S.S. Voyager Home Away From Home';
const GALAXY = 'U.S.S. Galaxy'; // no game text, and no personnel of the fixture's crew is its Commander

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};
const clauseOf = (title: string) => cardDefinitionOf(title)!.abilities.find((a) => a.clause.includes('facing a dilemma'))!;
const NONE = [0, 0, 0];

describe('Tal Celes Imprecise Analyst (#2973)', () => {
  it('quotes her clause, a facing gain the table does not show', () => {
    const ability = clauseOf(TAL);
    expect(rowOf(TAL).gametext).toContain(ability.clause.toLowerCase());
    if (ability.model?.concern !== 'modifier') throw new Error('not a modifier');
    expect(tableCountsGain(ability.model.row.changes.selfGain!)).toBe(false);
    expect(personnelGainsOf({ name: TAL })).toEqual([
      expect.objectContaining({ condition: 'facing', partner: { anyOf: [{ commandsItsShip: true }], count: 1 } }),
    ]);
  });

  describe('in the dilemma lab, where a Commander is taken to be aboard his ship', () => {
    const MISSION = attemptedMissionOf({ missiontype: 's', quadrant: 'a', points: 30 });
    const groupOf = (names: string[]) =>
      partnerGroupOf(names.map((n) => pilePersonnelOf(labRowOf({ ...rowOf(n), gains: personnelGainsOf(rowOf(n)) }), MISSION)));
    const talOf = (names: string[]) => {
      const p = groupOf(names).personnel[names.indexOf(TAL)];
      return {
        facing: p.attrs.map((n, a) => n - p.printed.attrs[a]),
        requirement: p.requirementProfile!.attrs.map((n, a) => n - p.printed.attrs[a]),
      };
    };

    it('is attributes +2 against a dilemma with a Commander in the crew, not for the mission requirements', () => {
      expect(talOf([TAL, JANEWAY])).toEqual({ facing: [2, 2, 2], requirement: NONE });
    });

    it('gains nothing with no Commander, or alone', () => {
      expect(talOf([TAL, PICARD]).facing).toEqual(NONE);
      expect(talOf([TAL]).facing).toEqual(NONE);
    });

    it('is settled again before each dilemma, so a stopped Commander takes it away', () => {
      const { personnel, livePartners } = groupOf([TAL, JANEWAY]);
      expect(livePartners).toHaveLength(1);
      expect(livePartners![0].gains[0]).toMatchObject({ attempting: false, partners: [1], count: 1 });
      expect(personnel[0].attrs[0]).toBe(Number(rowOf(TAL).integrity) + 2);
    });
  });

  describe('at the practice table, a crew aboard a ship (?fixture=bot-drills)', () => {
    const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
    const base: TableState = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(TAL, JANEWAY) }).table;
    const slot = base.attempt!.missionIndex;
    const shipId = base.attempt!.shipId!;
    const withShip = (t: TableState, ship: string) => ({
      ...t,
      missions: t.missions.map((m, i) =>
        i !== slot ? m : { ...m, ships: m.ships.map((s) => (s.id === shipId ? { ...s, card: { ...rowOf(ship), name: ship } } : s)) },
      ),
    });
    const crewOf = (t: TableState) => t.missions[slot].ships.find((s) => s.id === shipId)!.crew ?? [];
    const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
    const talOf = (t: TableState, cardText = true) => {
      const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(t, slot, shipId, cardText));
      const p = attempt.personnel[personnelIds.indexOf(find(crewOf(t), TAL).id)];
      return {
        facing: p.attrs.map((n, a) => n - p.printed.attrs[a]),
        requirement: p.requirementProfile!.attrs.map((n, a) => n - p.printed.attrs[a]),
      };
    };

    it('is attributes +2 aboard U.S.S. Voyager with Janeway, its Commander, in the crew', () => {
      expect(crewOf(base).map((c) => c.card?.originalName)).toEqual(expect.arrayContaining([TAL, JANEWAY]));
      expect(talOf(withShip(base, VOYAGER))).toEqual({ facing: [2, 2, 2], requirement: NONE });
      // The bot reads her own gains whether or not card text applies to attributes.
      expect(talOf(withShip(base, VOYAGER), false).facing).toEqual([2, 2, 2]);
    });

    it('gains nothing aboard a ship no personnel of the crew is the Commander of', () => {
      expect(talOf(withShip(base, GALAXY)).facing).toEqual(NONE);
      expect(talOf(withShip(base, GALAXY), false).facing).toEqual(NONE);
    });
  });

  // The Resolve rebuilds the crew from the reveal's snapshot, and keeps the mark of a Commander aboard his ship. On
  // `?fixture=bot-resolve-noeffect`, Conflict of Interests asks Integrity>36 of a crew of U.S.S. Relativity: 36 without her
  // gain, 38 with Anthony Braxton, its Commander; 36 with Kargan Rash Captain, whose ship is I.K.S. Pagh, and of the same
  // Integrity as Braxton.
  describe('in the Resolve of the revealed dilemma (?fixture=bot-resolve-noeffect)', () => {
    const BRAXTON = 'Anthony Braxton Forward-thinking Recruiter'; // Commander: U.S.S. Relativity.
    const KARGAN = 'Kargan Rash Captain'; // Commander: I.K.S. Pagh.
    // Integrity 1, 5, 6, 6 (7 at a mission worth 40 or more), 6; one Archaeology, so the check reads Integrity alone.
    const CREW = [
      'Revised Janeway Cold-Blooded Killer *VP',
      'Seven of Nine Undercover Operative',
      'Simmons',
      'Beverly Crusher Captain Picard *VP',
      'Data Lucasian Chair *VP',
    ];
    const previewWith = (commander: string) => {
      const extra = [TAL, commander];
      const rows = extractDrawDeck(deckFromTsv(extra.map((n) => `1\t${n}`).join('\n'), cardData));
      const t: TableState = dealRevealFixtureWithDeck('bot-resolve-noeffect', false, { crew: rows }).table;
      const { missionIndex: slot, shipId } = t.attempt!;
      const names = [...CREW, ...extra];
      const crew = t.missions[slot].ships
        .find((s) => s.id === shipId)!
        .crew!.filter(
          (c, i, all) => names.includes(c.card?.originalName) && all.findIndex((d) => d.card?.originalName === c.card?.originalName) === i,
        );
      expect(crew).toHaveLength(names.length);
      const trimmed: TableState = {
        ...t,
        missions: t.missions.map((m, i) => (i !== slot ? m : { ...m, ships: m.ships.map((s) => (s.id === shipId ? { ...s, crew } : s)) })),
        attempt: {
          ...t.attempt!,
          revealSnapshot: { ...t.attempt!.revealSnapshot!, personnel: crew.map((c) => ({ id: c.id, stopped: false })) },
        },
      };
      const resolve = botResolveOf(trimmed);
      return resolve.resolvable ? resolve.preview : null;
    };

    it('counts her +2 with the Commander of the attempting ship in the crew', () => {
      expect(previewWith(BRAXTON)).toBe('No effect');
    });

    it('does not count it with the Commander of another ship', () => {
      expect(previewWith(KARGAN)).toBe('Stops all');
    });
  });
});

describe('Tuvok Chief of Security (#2973)', () => {
  const TUVOK = 'Tuvok Chief of Security';
  const { officer: OFFICER, security: SECURITY } = SKILL_INDEX;
  const missionAt = (quadrant: 'a' | 'd') => ({ requirements: 'Diplomacy', missiontype: 'p', quadrant, points: 30 });
  const attemptAt = (quadrant: 'a' | 'd') =>
    labPileAttemptOf(
      [TUVOK, PICARD].map((n) => ({ ...rowOf(n), gains: personnelGainsOf(rowOf(n)) })),
      missionAt(quadrant),
      { placedCopies: 0, choice: 'best' },
    )!;

  // A dilemma whose one check is `requires`: its play records Tuvok's Integrity, Cunning and Strength, and his Security
  // where it requires a skill that is no Diplomacy (a skill its play reads is a skill it requires, #1761).
  const probe = (title: string, requires: string, seen: number[][]): DilemmaModel => ({
    title,
    kind: 'dual',
    printedCost: 0,
    goesUnder: true,
    status: 'play',
    family: 'own',
    play: (p: PlayState) => {
      seen.push([p.attr(0, 0), p.attr(0, 1), p.attr(0, 2), ...(requires === 'Diplomacy' ? [] : [p.skill(0, SECURITY)])]);
      p.has(parseRequirementBranches(requires)!);
    },
  });

  it('quotes his clause, a facing gain the table does not show', () => {
    const ability = clauseOf(TUVOK);
    expect(rowOf(TUVOK).gametext).toContain(ability.clause.toLowerCase());
    if (ability.model?.concern !== 'modifier') throw new Error('not a modifier');
    expect(tableCountsGain(ability.model.row.changes.selfGain!)).toBe(false);
    expect(personnelGainsOf({ name: TUVOK })).toEqual([
      expect.objectContaining({ condition: 'facing', mission: { quadrant: 'd' }, dilemmaRequires: [OFFICER, SECURITY] }),
    ]);
  });

  it('keeps the gain out of both profiles, for the play to settle against each dilemma', () => {
    const [tuvok] = attemptAt('d').personnel;
    expect(tuvok.attrs).toEqual(tuvok.printed.attrs);
    expect(tuvok.requirementProfile!.attrs).toEqual(tuvok.printed.attrs);
    expect(tuvok.dilemmaGains).toHaveLength(1);
    expect(attemptAt('a').personnel[0].dilemmaGains).toBeUndefined();
  });

  it('reads the skills a dilemma requires from its own checks', () => {
    const attempt = attemptAt('d');
    expect(requiredSkillsOf(modelOf('Command Decisions')!, attempt).has(OFFICER)).toBe(true);
    const conflict = requiredSkillsOf(modelOf('Conflict of Interests')!, attempt);
    expect([conflict.has(OFFICER), conflict.has(SECURITY)]).toEqual([false, false]);
  });

  const printed = () => [Number(rowOf(TUVOK).integrity), Number(rowOf(TUVOK).cunning), Number(rowOf(TUVOK).strength)];
  // The play of `stack` at `quadrant`: what each probe saw, once `requiredSkillsOf` has read each one, its own play apart.
  const seenIn = (quadrant: 'a' | 'd', requires: string[]) => {
    const seen: number[][] = [];
    const attempt = attemptAt(quadrant);
    const stack = requires.map((r) => probe(`${r} Test`, r, seen));
    for (const model of stack) requiredSkillsOf(model, attempt);
    seen.length = 0;
    playPileStack(attempt, stack, seededRandom(1));
    return seen;
  };

  it('is attributes +2 and gains Security against a dilemma that requires Officer or Security, at a [DQ] mission', () => {
    const plus = (d: number, ...security: number[]) => [...printed().map((n) => n + d), ...security];
    expect(seenIn('d', ['Officer', 'Diplomacy', 'Security'])).toEqual([plus(2, 2), plus(0), plus(2, 2)]);
  });

  it('gains nothing at a mission outside the Delta Quadrant', () => {
    expect(seenIn('a', ['Officer'])).toEqual([[...printed(), 1]]);
  });

  it('reads the skills of a model once per attempt', () => {
    const attempt: PileAttempt = attemptAt('d');
    const model = probe('Officer Test', 'Officer', []);
    expect(requiredSkillsOf(model, attempt)).toBe(requiredSkillsOf(model, attempt));
  });

  // Dangerous Liaisons, a dual dilemma: "Unless you have 2 Science and 2 Security or 3 Treachery, all your personnel are
  // stopped …". Tuvok's printed Security is the crew's only level, so the check passes with his gained one alone.
  it.each([
    ['d', 'No effect'],
    ['a', 'Stops all'],
  ])('counts the gained Security in the Resolve of a dilemma that requires it, at a [%sq] mission: %s', (quadrant, expected) => {
    const scientist = cardData.find(
      (r) => r.type === 'personnel' && /2 science/i.test(r.skills) && !/security|treachery|officer/i.test(r.skills) && !r.gametext,
    )!;
    const { table } = dealRevealFixtureWithDeck({ title: 'Dangerous Liaisons', collectorsInfo: '1C021' }, false, {
      crew: extractDrawDeck(deckFromTsv([TUVOK, scientist.originalName].map((n) => `1\t${n}`).join('\n'), cardData)),
    });
    const { missionIndex, shipId, revealSnapshot } = table.attempt!;
    const names = [TUVOK, scientist.originalName];
    const slot = table.missions[missionIndex];
    const crew = slot.ships.find((ship) => ship.id === shipId)!.crew!.filter((c) => names.includes(c.card?.originalName));
    expect(crew).toHaveLength(2);
    const resolve = botResolveOf({
      ...table,
      missions: table.missions.map((m, i) =>
        i !== missionIndex
          ? m
          : {
              ...m,
              mission: { ...m.mission!, card: { ...m.mission!.card!, quadrant } },
              ships: m.ships.map((ship) => (ship.id === shipId ? { ...ship, crew } : ship)),
            },
      ),
      attempt: { ...table.attempt!, revealSnapshot: { ...revealSnapshot!, personnel: crew.map((c) => ({ id: c.id, stopped: false })) } },
    });
    expect(resolve.resolvable ? resolve.preview : null).toMatch(expected);
  });
});
