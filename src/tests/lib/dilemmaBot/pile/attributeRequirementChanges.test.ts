import { readFileSync } from 'fs';
import { join } from 'path';
import { parseDilemmaRequirementsTsv } from '../../../../lib/dilemmaRequirementsRule.js';
import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import type { DilemmaModel, PileAttempt, PilePersonnel, RequirementChange } from '../../../../lib/dilemmaBot/pile/model';
import { changedRequirements, playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REQUIREMENTS_UNREAD, pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { REGISTRY, modelOf } from '../../../../lib/dilemmaBot/pile/registry';

// Issue #2609: the player's change of the faced dilemma's attribute requirements, "meet Cunning and Strength
// requirements of that dilemma using Integrity instead" (Team of Ambassadors), as the bot's play of that dilemma reads
// it. "You meet an attribute requirement by totaling all your personnel remaining in the attempt." (Rulebook v4, Execute
// Orders › Checking Mission Requirements, p. 12) The pile models check the totals as branches (`has`, `hasAmong`): the
// change goes there, for the first dilemma of the play alone.

const INTEGRITY = 0;
const CUNNING = 1;
const STRENGTH = 2;
const sk = (name: string) => BOT_SKILLS.indexOf(name.toLowerCase());

function person(name: string, attrs: [number, number, number], skills: Record<string, number> = {}): PilePersonnel {
  const levels = BOT_SKILLS.map((s) => skills[s] ?? 0);
  return {
    name,
    cost: 3,
    attrs,
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: Object.keys(skills).length,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [...attrs] },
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

// Team of Ambassadors', Team of Infiltrators' and Deleted Subroutines' changes.
const AMBASSADORS: RequirementChange = { attributes: [CUNNING, STRENGTH], with: INTEGRITY };
const INFILTRATORS: RequirementChange = { attributes: [INTEGRITY, STRENGTH], with: CUNNING };
const SUBROUTINES: RequirementChange = { attributes: [INTEGRITY], with: CUNNING };

describe('changedRequirements on attributes (#2609)', () => {
  it('moves the total of a replaced attribute to the attribute that meets it', () => {
    const [pitfall, cunning] = changedRequirements(parseRequirementBranches('3 Acquisition or Cunning>35')!, [AMBASSADORS]);
    expect(pitfall.attrs).toEqual([-1, -1, -1]);
    expect(cunning.attrs).toEqual([35, -1, -1]);
  });

  it('keeps the highest where two totals land on one attribute, or it has one of its own', () => {
    expect(changedRequirements(parseRequirementBranches('Cunning>30 and Strength>34')!, [AMBASSADORS])[0].attrs).toEqual([34, -1, -1]);
    expect(changedRequirements(parseRequirementBranches('Integrity>40 and Strength>30')!, [AMBASSADORS])[0].attrs).toEqual([40, -1, -1]);
  });

  it('leaves a branch with no replaced attribute as it is', () => {
    const branches = parseRequirementBranches('2 Astrometrics or Integrity>30')!;
    const changed = changedRequirements(branches, [AMBASSADORS]);
    expect(changed[0]).toBe(branches[0]);
    expect(changed[1]).toBe(branches[1]);
  });

  it('composes with a change of a skill, in order', () => {
    const changes: RequirementChange[] = [{ skill: sk('engineer'), with: sk('programming'), level: 2 }, SUBROUTINES];
    const [b] = changedRequirements(parseRequirementBranches('Engineer and Integrity>20')!, changes);
    expect(b.skills[sk('engineer')]).toBe(0);
    expect(b.skills[sk('programming')]).toBe(2);
    expect(b.attrs).toEqual([-1, 20, -1]);
    // Two attribute changes chain: Integrity to Cunning, then Cunning (and Strength) to Integrity.
    expect(changedRequirements(parseRequirementBranches('Integrity>20')!, [INFILTRATORS, AMBASSADORS])[0].attrs).toEqual([20, -1, -1]);
  });
});

describe("a dilemma's own checks read the changed attribute requirements (#2609)", () => {
  // Financial Pitfall, "Unless you have 3 Acquisition or Cunning>35, all your personnel are stopped and this dilemma
  // returns to its owner's dilemma pile.": eight personnel of Integrity 8 and Cunning 4, Integrity 64 and Cunning 32.
  const pitfall = modelOf('Financial Pitfall')!;
  const diplomats = Array.from({ length: 8 }, (_, k) => person(`Diplomat${k}`, [8, 4, 4]));

  it('the Integrity total meets the Cunning requirement once changed, and not before', () => {
    expect(playPileStack(attemptOf(diplomats), [pitfall], seededRandom(1)).stopped).toBe(8);
    expect(playPileStack(attemptOf(diplomats, [AMBASSADORS]), [pitfall], seededRandom(1)).stopped).toBe(0);
    // Cunning no longer meets it: eight personnel of Cunning 8 and Integrity 4.
    const sharp = Array.from({ length: 8 }, (_, k) => person(`Sharp${k}`, [4, 8, 4]));
    expect(playPileStack(attemptOf(sharp), [pitfall], seededRandom(1)).stopped).toBe(0);
    expect(playPileStack(attemptOf(sharp, [AMBASSADORS]), [pitfall], seededRandom(1)).stopped).toBe(8);
  });

  it('only for the first dilemma of the play, the faced one', () => {
    const r = playPileStack(attemptOf(diplomats, [AMBASSADORS]), [pitfall, pitfall], seededRandom(1));
    expect(r.stopped).toBe(8);
  });

  it('gives a Resolve that reads them', () => {
    const ids = diplomats.map((p) => p.name);
    const input = { personnelIds: ids, snapshotIds: ids, where: () => ({ at: 'row' as const, stopped: false }) };
    const r = pileResolveOf({ originalName: 'Financial Pitfall' }, attemptOf(diplomats, [AMBASSADORS]), input);
    expect(r.resolvable && r.preview).toBe('No effect');
    const unchanged = pileResolveOf({ originalName: 'Financial Pitfall' }, attemptOf(diplomats), input);
    expect(unchanged.resolvable && unchanged.preview).not.toBe('No effect');
  });

  it('gives no Resolve for a model that reads a replaced attribute one personnel at a time before a check of branches', () => {
    const direct: DilemmaModel = {
      title: 'Invented Direct Dilemma',
      kind: 'dual',
      printedCost: 1,
      goesUnder: true,
      status: 'play',
      family: 'own',
      play: (s) => {
        if (!s.unstopped().some((k) => s.attr(k, CUNNING) > 7)) s.stopAll();
      },
    };
    let unread = 0;
    playPileStack(attemptOf(diplomats, [AMBASSADORS]), [direct], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(unread).toBeGreaterThan(0);
    // An attribute the change does not replace is read.
    unread = 0;
    playPileStack(attemptOf(diplomats, [SUBROUTINES]), [direct], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(unread).toBe(0);
    // Financial Pitfall checks its branches as totals: its requirements are read.
    unread = 0;
    playPileStack(attemptOf(diplomats, [AMBASSADORS]), [pitfall], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(unread).toBe(0);
    expect(REQUIREMENTS_UNREAD).toMatch(/cannot read its changed requirements/);
  });
});

describe('the models that compare a total with their own numbers read the change (#2609)', () => {
  const cunning = Array.from({ length: 4 }, (_, k) => person(`Sharp${k}`, [3, 10, 3]));

  it('Excalbian Drama: "Unless you have Integrity>30", met with Cunning 50, over the 45 of three discards', () => {
    const drama = modelOf('Excalbian Drama')!;
    const five = [...cunning, person('Sharp4', [3, 10, 3])];
    expect(playPileStack(attemptOf(five), [drama], seededRandom(1)).stopped).toBe(5);
    let unread = 0;
    const r = playPileStack(attemptOf(five, [SUBROUTINES]), [drama], seededRandom(1), undefined, 0, { requirementsUnread: () => unread++ });
    expect(r.stopped).toBe(0);
    expect(unread).toBe(0);
  });

  it('Outmatched: "Cunning>15", met with Integrity 12, consumes nothing and stops all', () => {
    const outmatched = modelOf('Outmatched')!;
    const attempt = { ...attemptOf(cunning, [AMBASSADORS]), botPile: [] };
    expect(playPileStack(attempt, [outmatched], seededRandom(1)).stopped).toBe(4);
    expect(playPileStack({ ...attemptOf(cunning), botPile: [] }, [outmatched], seededRandom(1)).stopped).toBe(0);
  });
});

describe('every model of the registry reads the changed attribute requirements, but those listed (#2609)', () => {
  // The models an attribute change does not reach, each with its reason: each reads an attribute one personnel at a
  // time before its first check of branches. Their Resolve is withheld.
  const UNREAD: Record<string, string> = {
    'Chula: The Dice': 'three personnel, each with one attribute>6, read one personnel at a time: no total',
    'Nothing to Lose': '"an Acquisition personnel who has Integrity<4", read one personnel at a time: no total',
  };

  const ATTRS = ['integrity', 'cunning', 'strength'];
  const group = (name: string, attr: (k: number) => [number, number, number]): PilePersonnel[] =>
    [0, 1, 2, 3, 4, 5].map((k) => person(`${name}${k}`, attr(k), { diplomacy: 1, engineer: 1 }));
  const GROUPS = [group('low', () => [2, 2, 2]), group('mixed', (k) => [k + 2, 9 - k, 5]), group('high', () => [12, 12, 12])];
  const root = join(__dirname, '..', '..', '..', '..', '..');
  const rows = parseDilemmaRequirementsTsv(readFileSync(join(root, 'data', 'dilemma_requirements.tsv'), 'utf8'));

  it('each attribute of its row in data/dilemma_requirements.tsv, met with another', () => {
    const unread = new Set<string>();
    let played = 0;
    for (const row of rows) {
      const model = modelOf(row.Name);
      if (!model || !REGISTRY.has(model.title)) continue;
      const text = row.Requirements.toLowerCase();
      for (const a of ATTRS.keys()) {
        if (!new RegExp(`\\b${ATTRS[a]}\\b`).test(text)) continue;
        const change: RequirementChange = { attributes: [a], with: (a + 1) % 3 };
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
    expect(played).toBeGreaterThan(500);
    expect([...unread].sort()).toEqual(Object.keys(UNREAD).sort());
  });
});
