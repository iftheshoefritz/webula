import { readFileSync } from 'fs';
import { join } from 'path';
import { parseDilemmaRequirementsTsv } from '../../../../lib/dilemmaRequirementsRule.js';
import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import type { DilemmaModel, PileAttempt, PilePersonnel, RequirementChange } from '../../../../lib/dilemmaBot/pile/model';
import { changedRequirements, playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REQUIREMENTS_UNREAD, pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { REGISTRY, modelOf } from '../../../../lib/dilemmaBot/pile/registry';

// Issue #2400: the player's change of the faced dilemma's requirements, "replace all levels of any one skill in that
// dilemma's requirements with 2 Programming" (Ascertain), as the bot's play of that dilemma reads it. A dilemma's
// requirements are its bold runs (Rulebook v4, Glossary › dilemmas, p. 17), and the pile models check them as branches
// (`has`, `hasAmong`): the change goes there, for the first dilemma of the play alone.

const sk = (name: string) => BOT_SKILLS.indexOf(name.toLowerCase());

function person(name: string, skills: Record<string, number>): PilePersonnel {
  const levels = BOT_SKILLS.map((s) => skills[s] ?? 0);
  return {
    name,
    cost: 3,
    attrs: [5, 5, 5],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: Object.keys(skills).length,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [5, 5, 5] },
  };
}

const attemptOf = (personnel: PilePersonnel[], faceRequirementChanges?: RequirementChange[]): PileAttempt => ({
  personnel,
  requirements: parseRequirementBranches('Cunning>0')!,
  mission: { kind: 'space', points: 35, span: 2, nebula: false },
  table: {
    headquarters: 1,
    completedMissions: 0,
    completedSpaceMission: false,
    handSize: 7,
    handHasCunning7Or11: false,
    discardCopiesMax: 0,
    missionSkills: [],
    underMission: [],
    turn: 1,
  },
  ...(faceRequirementChanges ? { faceRequirementChanges } : {}),
});

const ENGINEER_TO_2_PROGRAMMING: RequirementChange = { skill: sk('engineer'), with: sk('programming'), level: 2 };
const ENGINEER_TO_3_ACQUISITION: RequirementChange = { skill: sk('engineer'), with: sk('acquisition'), level: 3 };

describe('changedRequirements (#2400)', () => {
  it('replaces every level of the skill in each branch that requires it, and adds the new levels', () => {
    const branches = parseRequirementBranches('2 Engineer and Physics or Programming or Cunning>30')!;
    const changed = changedRequirements(branches, [ENGINEER_TO_2_PROGRAMMING]);
    expect(changed[0].skills[sk('engineer')]).toBe(0);
    expect(changed[0].skills[sk('programming')]).toBe(2);
    expect(changed[0].skills[sk('physics')]).toBe(1);
    // A branch that does not require Engineer stays as it is.
    expect(changed[1]).toBe(branches[1]);
    expect(changed[2]).toBe(branches[2]);
    // "Programming" already there adds up: "Engineer and Programming" becomes 3 Programming.
    expect(
      changedRequirements(parseRequirementBranches('Engineer and Programming')!, [ENGINEER_TO_2_PROGRAMMING])[0].skills[sk('programming')],
    ).toBe(3);
  });
});

describe("a dilemma's own checks read the changed requirements (#2400)", () => {
  // Bynars' Password, "Unless you have a personnel who has 2 Engineer or a personnel who has 2 Programming, …": its
  // model checks the branches one personnel at a time.
  const bynars = modelOf("Bynars' Password")!;
  const engineer = person('Engineer', { engineer: 2 });
  const ferengi = person('Ferengi', { acquisition: 3 });

  it('the replaced skill no longer meets it, and the new one does', () => {
    expect(playPileStack(attemptOf([engineer]), [bynars], seededRandom(1)).stopped).toBe(0);
    expect(playPileStack(attemptOf([engineer], [ENGINEER_TO_2_PROGRAMMING]), [bynars], seededRandom(1)).stopped).toBe(1);
    expect(playPileStack(attemptOf([ferengi]), [bynars], seededRandom(1)).stopped).toBe(1);
    expect(playPileStack(attemptOf([ferengi], [ENGINEER_TO_3_ACQUISITION]), [bynars], seededRandom(1)).stopped).toBe(0);
  });

  it('only for the first dilemma of the play, the faced one', () => {
    // The same title faced second keeps its printed requirements.
    const second = playPileStack(
      attemptOf([ferengi, person('Other', {})], [ENGINEER_TO_3_ACQUISITION]),
      [modelOf('Dead Weight')!, bynars],
      seededRandom(1),
    );
    expect(second.stopped).toBeGreaterThan(0);
  });

  it('gives a Resolve that reads them', () => {
    const input = { personnelIds: ['f'], snapshotIds: ['f'], where: () => ({ at: 'row' as const, stopped: false }) };
    const r = pileResolveOf({ originalName: "Bynars' Password" }, attemptOf([ferengi], [ENGINEER_TO_3_ACQUISITION]), input);
    expect(r.resolvable && r.preview).toBe('No effect');
    const unchanged = pileResolveOf({ originalName: "Bynars' Password" }, attemptOf([ferengi]), input);
    expect(unchanged.resolvable && unchanged.preview).not.toBe('No effect');
  });

  it('gives no Resolve for a model that reads a replaced skill one personnel at a time before a check of branches', () => {
    const direct: DilemmaModel = {
      title: 'Invented Direct Dilemma',
      kind: 'dual',
      printedCost: 1,
      goesUnder: true,
      status: 'play',
      family: 'own',
      play: (s) => {
        if (!s.unstopped().some((k) => s.skill(k, sk('engineer')) >= 2)) s.stopAll();
      },
    };
    let unread = 0;
    playPileStack(attemptOf([engineer], [ENGINEER_TO_2_PROGRAMMING]), [direct], seededRandom(1), undefined, 0, {
      requirementsUnread: () => unread++,
    });
    expect(unread).toBeGreaterThan(0);
    // With no change, nothing is unread.
    unread = 0;
    playPileStack(attemptOf([engineer]), [direct], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(unread).toBe(0);
    // Bynars' Password reads Engineer one at a time only after its check, in plain type: its requirements are read.
    unread = 0;
    playPileStack(attemptOf([person('Lone', { engineer: 1 })], [ENGINEER_TO_2_PROGRAMMING]), [bynars], seededRandom(1), undefined, 0, {
      requirementsUnread: () => unread++,
    });
    expect(unread).toBe(0);
    expect(REQUIREMENTS_UNREAD).toMatch(/cannot read its changed requirements/);
  });
});

describe('the choose-or-else models read the changed requirements of their "who has" filter (#2414)', () => {
  const LEADERSHIP_TO_2_PROGRAMMING: RequirementChange = { skill: sk('leadership'), with: sk('programming'), level: 2 };
  const input = { personnelIds: ['a', 'b'], snapshotIds: ['a', 'b'], where: () => ({ at: 'row' as const, stopped: false }) };

  it('Command Decisions: Leadership → 2 Programming, the choice is among the 2 Programming or Officer personnel', () => {
    const group = [person('Leader', { leadership: 1 }), person('Programmer', { programming: 2 })];
    const changed = pileResolveOf({ originalName: 'Command Decisions' }, attemptOf(group, [LEADERSHIP_TO_2_PROGRAMMING]), input);
    expect(changed.resolvable && changed.pending).toEqual({ candidates: ['b'] });
    const unchanged = pileResolveOf({ originalName: 'Command Decisions' }, attemptOf(group), input);
    expect(unchanged.resolvable && unchanged.pending).toEqual({ candidates: ['a'] });
    // The player chooses the Programmer: it is stopped.
    const chosen = pileResolveOf({ originalName: 'Command Decisions' }, attemptOf(group, [LEADERSHIP_TO_2_PROGRAMMING]), {
      ...input,
      selected: ['b'],
    });
    expect(chosen.resolvable && chosen.pending).toBeFalsy();
    expect(chosen.resolvable && chosen.preview).toMatch(/stop/i);
  });

  it('Command Decisions: with nobody qualifying after the change, the kill runs', () => {
    const leader = [person('Leader', { leadership: 1 }), person('Other', { science: 1 })];
    let unread = 0;
    const changed = playPileStack(
      attemptOf(leader, [LEADERSHIP_TO_2_PROGRAMMING]),
      [modelOf('Command Decisions')!],
      seededRandom(1),
      undefined,
      0,
      {
        requirementsUnread: () => unread++,
      },
    );
    expect(unread).toBe(0);
    expect(changed).toMatchObject({ killed: 1, stopped: 0 });
    expect(playPileStack(attemptOf(leader), [modelOf('Command Decisions')!], seededRandom(1))).toMatchObject({ killed: 0, stopped: 1 });
  });

  // Each model with the skill of its filter replaced by 2 Programming: the one who had it is no candidate any more, and
  // a 2 Programming personnel is. Two-Dimensional Creatures' "2 Science" needs the level 2.
  const FAMILY: [string, string][] = [
    ['Command Decisions', 'officer'],
    ['Ingenious Jury-rig', 'transporters'],
    ['Unconventional Consideration', 'law'],
    ['Back Room Dealings', 'treachery'],
    ['Covert Extraction', 'intelligence'],
    ["Guess Who's Coming to Dinner?", 'diplomacy'],
    ['Magnetic Field Disruptions', 'navigation'],
    ['Triage', 'medical'],
    ['Dark Page', 'exobiology'],
    ['Healing Hand', 'medical'],
    ['Honorable Pursuit', 'honor'],
    ['Peremptory Plea', 'biology'],
    ['Pillage and Plunder', 'archaeology'],
    ['The Phase', 'officer'],
    ['Cultural Differences', 'anthropology'],
    ['Neurogenic Field', 'medical'],
    ['Night Terrors', 'science'],
    ['The First Duty', 'law'],
    ['Two-Dimensional Creatures', 'science'],
  ];

  it.each(FAMILY)('%s: the Resolve reads the change of %s', (title, skill) => {
    const change: RequirementChange = { skill: sk(skill), with: sk('programming'), level: 2 };
    const group = [person('Holder', { [skill]: 2 }), person('Programmer', { programming: 2 })];
    const changed = pileResolveOf({ originalName: title }, attemptOf(group, [change]), input);
    expect(changed.resolvable && changed.pending).toEqual({ candidates: ['b'] });
    const unchanged = pileResolveOf({ originalName: title }, attemptOf(group), input);
    expect(unchanged.resolvable && unchanged.pending).toEqual({ candidates: ['a'] });
  });

  it('with no change, gives the same result under Overwhelmed and under Pattern Loss placed on the mission', () => {
    // Overwhelmed stops the personnel whose skills pass a later check: a filter tried on each candidate is no such check,
    // so only the chosen one is stopped.
    const transporters = [person('A', { transporters: 1 }), person('B', { transporters: 1 }), person('C', { transporters: 1 })];
    const jury = modelOf('Ingenious Jury-rig')!;
    expect(playPileStack(attemptOf(transporters), [modelOf('Overwhelmed')!, jury], seededRandom(1))).toMatchObject({
      stopped: 1,
      killed: 0,
    });
    // Pattern Loss, "one more level" of each skill of a requirement naming Transporters, acts on a dilemma's check of
    // branches, not on its filter: 1 Transporters still qualifies.
    const placed = attemptOf(transporters.slice(0, 1));
    const onMission = { ...placed, table: { ...placed.table, onMission: ['Pattern Loss'] } };
    expect(playPileStack(onMission, [jury], seededRandom(1))).toMatchObject({ stopped: 1, killed: 0 });
  });
});

describe('the all-but-one, select-each-without and random-select models read the changed requirements (#2415)', () => {
  const ids = ['a', 'b', 'c'];
  // A kept roll, so that the random models give a Resolve (#2059).
  const input = () => ({
    personnelIds: ids,
    snapshotIds: ids,
    where: () => ({ at: 'row' as const, stopped: false }),
    rand: seededRandom(1),
  });
  const holders = (skill: string) => ids.map((id) => person(id, { [skill]: 2 }));
  const hit = (r: { stopped: number; killed: number }) => r.stopped + r.killed;

  // Three personnel with 2 of the skill the model's requirements name, that skill replaced by 2 Programming: the
  // personnel hit with the change, and with no change. Nobody has Programming, so nobody meets the changed requirement.
  const FAMILY: [string, string, number, number][] = [
    // "Unless you have <it>, all your personnel are stopped. If you have two or more …, all but one …"
    ['Personal Duty', 'officer', 3, 2],
    ['An Issue of Trust', 'honor', 3, 2],
    ['Blended', 'telepathy', 3, 2],
    ['Picking Up the Pieces', 'geology', 3, 2],
    // "Each of those personnel who does not have <it> is …"
    ['Assassination Attempt', 'treachery', 2, 0],
    ['Clashing Values', 'science', 3, 0],
    ['Derelict Robot', 'engineer', 3, 0],
    ['Temptation', 'honor', 3, 0],
    // "Randomly select a personnel who has <it> to be stopped."
    ['Show Trial', 'medical', 0, 1],
    ['Adversarial Trial', 'anthropology', 0, 1],
    ['Standing Trial', 'transporters', 0, 1],
    // "If that personnel has <it>, randomly select an additional personnel to be stopped."
    ['Shields Up!', 'navigation', 1, 2],
    ['Weight of Command', 'officer', 0, 3],
    ['The Needs of the Many', 'science', 0, 1],
    ['The Needs of the Few', 'engineer', 0, 1],
    ['Interstellar Exigence', 'law', 2, 3],
    ['Pitching In', 'security', 0, 1],
    // "Unless those personnel have 2 Officer or twelve different skills, all three are stopped."
    ['Chula: Trickery', 'officer', 3, 0],
  ];

  it.each(FAMILY)('%s: the play reads the change of %s', (title, skill, changedHit, unchangedHit) => {
    const change: RequirementChange = { skill: sk(skill), with: sk('programming'), level: 2 };
    const model = modelOf(title)!;
    let unread = 0;
    const changed = playPileStack(attemptOf(holders(skill), [change]), [model], seededRandom(1), undefined, 0, {
      requirementsUnread: () => unread++,
    });
    expect(unread).toBe(0);
    expect(hit(changed)).toBe(changedHit);
    expect(hit(playPileStack(attemptOf(holders(skill)), [model], seededRandom(1)))).toBe(unchangedHit);
    expect(pileResolveOf({ originalName: title }, attemptOf(holders(skill), [change]), input()).resolvable).toBe(true);
  });

  it('Hard of Heart: Geology → 2 Programming, the two selected no longer have Geology and Cunning>11', () => {
    const geologist = (name: string): PilePersonnel => ({ ...person(name, { geology: 1 }), attrs: [5, 7, 5] });
    const pair = [geologist('a'), geologist('b')];
    const change: RequirementChange = { skill: sk('geology'), with: sk('programming'), level: 2 };
    const model = modelOf('Hard of Heart')!;
    let unread = 0;
    const changed = playPileStack(attemptOf(pair, [change]), [model], seededRandom(1), undefined, 0, {
      requirementsUnread: () => unread++,
    });
    expect(unread).toBe(0);
    expect(changed.killed).toBe(2);
    expect(playPileStack(attemptOf(pair), [model], seededRandom(1)).killed).toBe(0);
    const twoIds = {
      personnelIds: ['a', 'b'],
      snapshotIds: ['a', 'b'],
      where: () => ({ at: 'row' as const, stopped: false }),
      rand: seededRandom(1),
    };
    expect(pileResolveOf({ originalName: 'Hard of Heart' }, attemptOf(pair, [change]), twoIds).resolvable).toBe(true);
  });
});

describe('the hand-written models read the changed requirements (#2416)', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));
  const input = (n: number) => ({
    personnelIds: ids(n),
    snapshotIds: ids(n),
    where: () => ({ at: 'row' as const, stopped: false }),
    rand: seededRandom(1),
  });
  const toProgramming = (skill: string): RequirementChange => ({ skill: sk(skill), with: sk('programming'), level: 2 });
  const play = (title: string, attempt: PileAttempt, seed = 1) => {
    let unread = 0;
    const r = playPileStack(attempt, [modelOf(title)!], seededRandom(seed), undefined, 0, { requirementsUnread: () => unread++ });
    return { ...r, unread };
  };
  // The Resolve with the change: offered, or refused for a reason that has nothing to do with the change (a move, a roll
  // that decides how many), never for REQUIREMENTS_UNREAD.
  const resolveOf = (title: string, attempt: PileAttempt) => {
    const r = pileResolveOf({ originalName: title }, attempt, input(attempt.personnel.length));
    return r.resolvable ? 'resolvable' : r.reason;
  };
  const MOVES = 'the dilemma moves personnel, which the table cannot apply yet';
  const ROLL = 'the number of personnel depends on the roll';

  it('Hippocratic Oath: Medical → 2 Programming, the Medical personnel is no personnel to place', () => {
    // A second personnel, so that the group meets the mission's Cunning>0 without the one placed.
    const medic = [person('Medic', { medical: 2 }), person('Other', {})];
    expect(play('Hippocratic Oath', attemptOf(medic, [toProgramming('medical')]))).toMatchObject({ unread: 0, moved: 0, stopped: 2 });
    expect(play('Hippocratic Oath', attemptOf(medic))).toMatchObject({ moved: 1, stopped: 0 });
    expect(
      play('Hippocratic Oath', attemptOf([person('Programmer', { programming: 2 }), person('Other', {})], [toProgramming('medical')])),
    ).toMatchObject({ moved: 1 });
    expect(resolveOf('Hippocratic Oath', attemptOf(medic, [toProgramming('medical')]))).toBe('resolvable');
  });

  it('Ominous Presence: Diplomacy → 2 Programming, no personnel is selected', () => {
    const diplomat = [person('Diplomat', { diplomacy: 2 })];
    expect(play('Ominous Presence', attemptOf(diplomat, [toProgramming('diplomacy')]))).toMatchObject({ unread: 0, stopped: 0 });
    expect(play('Ominous Presence', attemptOf(diplomat))).toMatchObject({ stopped: 1 });
    expect(resolveOf('Ominous Presence', attemptOf(diplomat, [toProgramming('diplomacy')]))).toBe('resolvable');
  });

  it('Alternatives to Fighting: Navigation → 2 Programming, Weapons>7 alone does not meet it, and two 1 Programming do', () => {
    const armed = (personnel: PilePersonnel[], changes?: RequirementChange[]): PileAttempt => ({
      ...attemptOf(personnel, changes),
      ship: { name: 'Ship', range: 8, weapons: 8, shields: 8 },
    });
    const navigator = [person('Navigator', { navigation: 2 })];
    expect(play('Alternatives to Fighting', armed(navigator, [toProgramming('navigation')]))).toMatchObject({ unread: 0, moved: 1 });
    expect(play('Alternatives to Fighting', armed(navigator))).toMatchObject({ moved: 0, stopped: 0 });
    // "you have": the group's levels add up.
    const pair = [person('A', { programming: 1 }), person('B', { programming: 1 })];
    expect(play('Alternatives to Fighting', armed(pair, [toProgramming('navigation')]))).toMatchObject({ moved: 0, stopped: 0 });
    expect(resolveOf('Alternatives to Fighting', armed(navigator, [toProgramming('navigation')]))).toBe(MOVES);
  });

  it('Nothing to Lose: Acquisition → 2 Programming, the Acquisition personnel with Integrity<4 no longer meets it', () => {
    const ferengi = [{ ...person('Ferengi', { acquisition: 2 }), attrs: [3, 5, 5] as [number, number, number] }];
    expect(play('Nothing to Lose', attemptOf(ferengi, [toProgramming('acquisition')]))).toMatchObject({ unread: 0, stopped: 1 });
    expect(play('Nothing to Lose', attemptOf(ferengi))).toMatchObject({ stopped: 0 });
    expect(resolveOf('Nothing to Lose', attemptOf(ferengi, [toProgramming('acquisition')]))).toBe('resolvable');
  });

  it("Covert Ambush: Engineer → 3 Acquisition, as Bynars' Password", () => {
    const ferengi = [person('Ferengi', { acquisition: 3 })];
    const changed = pileResolveOf({ originalName: 'Covert Ambush' }, attemptOf(ferengi, [ENGINEER_TO_3_ACQUISITION]), input(1));
    expect(changed.resolvable && changed.preview).toBe('No effect');
    const unchanged = pileResolveOf({ originalName: 'Covert Ambush' }, attemptOf(ferengi), input(1));
    expect(unchanged.resolvable && unchanged.preview).not.toBe('No effect');
    expect(play('Covert Ambush', attemptOf(ferengi, [ENGINEER_TO_3_ACQUISITION])).unread).toBe(0);
  });

  it('Ghosts of Reality: Telepathy → 2 Programming, the Telepathy personnel ends no selection', () => {
    // Four personnel of Cunning 5: the selected never have any attribute>20, so only a Telepathy personnel ends it.
    const group = [person('Telepath', { telepathy: 1 }), person('B', {}), person('C', {}), person('D', {})];
    expect(play('Ghosts of Reality', attemptOf(group, [toProgramming('telepathy')]), 2)).toMatchObject({ unread: 0, killed: 4 });
    expect(play('Ghosts of Reality', attemptOf(group), 2).killed).toBe(3);
    expect(resolveOf('Ghosts of Reality', attemptOf(group, [toProgramming('telepathy')]))).toBe(ROLL);
  });

  it('Chula: The Precipice: Leadership → 2 Programming, no half has the personnel with it', () => {
    // Six personnel, each with Leadership, Honor and Cunning 6: every half of three meets it.
    const group = ids(6).map((id) => ({ ...person(id, { leadership: 1, honor: 1 }), attrs: [5, 6, 5] as [number, number, number] }));
    expect(play('Chula: The Precipice', attemptOf(group, [toProgramming('leadership')]))).toMatchObject({ unread: 0, stopped: 3 });
    expect(play('Chula: The Precipice', attemptOf(group))).toMatchObject({ stopped: 0 });
    expect(resolveOf('Chula: The Precipice', attemptOf(group, [toProgramming('leadership')]))).toBe(ROLL);
  });
});

describe('every model of the registry reads the changed requirements, but those listed (#2416)', () => {
  // The models a change of requirements does not reach, each with its reason.
  const UNREAD: Record<string, string> = {
    'Infinite Diversity': 'the bot names "that skill" by reading the group\'s skills one personnel at a time',
  };

  const group = (name: string, level: (i: number, k: number) => number): PilePersonnel[] =>
    [0, 1, 2, 3].map((k) => {
      const skills = BOT_SKILLS.map((_, i) => level(i, k));
      return {
        ...person(`${name}${k}`, {}),
        skills,
        skillDots: skills.filter((n) => n > 0).length,
        printed: { skills: skills.slice(), attrs: [5, 5, 5] },
      };
    });
  // No skills; levels 0–2; every skill at 3.
  const GROUPS = [group('none', () => 0), group('mixed', (i, k) => (i + k) % 3), group('all', () => 3)];
  const root = join(__dirname, '..', '..', '..', '..', '..');
  const rows = parseDilemmaRequirementsTsv(readFileSync(join(root, 'data', 'dilemma_requirements.tsv'), 'utf8'));

  it('each skill of its row in data/dilemma_requirements.tsv, replaced by another skill at level 2', () => {
    const unread = new Set<string>();
    let played = 0;
    for (const row of rows) {
      const model = modelOf(row.Name);
      if (!model || !REGISTRY.has(model.title)) continue;
      const text = row.Requirements.toLowerCase();
      for (const i of BOT_SKILLS.keys()) {
        if (!new RegExp(`\\b${BOT_SKILLS[i]}\\b`).test(text)) continue;
        const change: RequirementChange = { skill: i, with: sk(BOT_SKILLS[i] === 'programming' ? 'engineer' : 'programming'), level: 2 };
        for (const personnel of GROUPS) {
          for (let seed = 1; seed <= 4; seed++) {
            played++;
            playPileStack(attemptOf(personnel, [change]), [model], seededRandom(seed), undefined, 0, {
              requirementsUnread: () => unread.add(model.title),
            });
          }
        }
      }
    }
    expect(played).toBeGreaterThan(1000);
    expect([...unread].sort()).toEqual(Object.keys(UNREAD).sort());
  });
});
