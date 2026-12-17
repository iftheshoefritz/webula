import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import type { DilemmaModel, PileAttempt, PilePersonnel, RequirementChange } from '../../../../lib/dilemmaBot/pile/model';
import { changedRequirements, playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REQUIREMENTS_UNREAD, pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { modelOf } from '../../../../lib/dilemmaBot/pile/registry';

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
    expect(changedRequirements(parseRequirementBranches('Engineer and Programming')!, [ENGINEER_TO_2_PROGRAMMING])[0].skills[sk('programming')]).toBe(3);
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
    const second = playPileStack(attemptOf([ferengi, person('Other', {})], [ENGINEER_TO_3_ACQUISITION]), [modelOf('Dead Weight')!, bynars], seededRandom(1));
    expect(second.stopped).toBeGreaterThan(0);
  });

  it('gives a Resolve that reads them', () => {
    const input = { personnelIds: ['f'], snapshotIds: ['f'], where: () => ({ at: 'row' as const, stopped: false }) };
    const r = pileResolveOf({ originalName: "Bynars' Password" }, attemptOf([ferengi], [ENGINEER_TO_3_ACQUISITION]), input);
    expect(r.resolvable && r.preview).toBe('No effect');
    const unchanged = pileResolveOf({ originalName: "Bynars' Password" }, attemptOf([ferengi]), input);
    expect(unchanged.resolvable && unchanged.preview).not.toBe('No effect');
    // Command Decisions reads "a personnel who has Leadership or Officer" one personnel at a time: no Resolve.
    const leadership: RequirementChange = { skill: sk('leadership'), with: sk('programming'), level: 2 };
    const command = pileResolveOf({ originalName: 'Command Decisions' }, attemptOf([person('Leader', { leadership: 1 })], [leadership]), input);
    expect(command).toEqual({ resolvable: false, reason: REQUIREMENTS_UNREAD });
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
    playPileStack(attemptOf([engineer], [ENGINEER_TO_2_PROGRAMMING]), [direct], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(unread).toBeGreaterThan(0);
    // With no change, nothing is unread.
    unread = 0;
    playPileStack(attemptOf([engineer]), [direct], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(unread).toBe(0);
    // Bynars' Password reads Engineer one at a time only after its check, in plain type: its requirements are read.
    unread = 0;
    playPileStack(attemptOf([person('Lone', { engineer: 1 })], [ENGINEER_TO_2_PROGRAMMING]), [bynars], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(unread).toBe(0);
    expect(REQUIREMENTS_UNREAD).toMatch(/cannot read its changed requirements/);
  });
});
