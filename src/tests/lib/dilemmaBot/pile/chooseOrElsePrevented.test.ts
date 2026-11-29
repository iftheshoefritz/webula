import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { PileAttempt, PilePersonnel } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../../lib/dilemmaBot/pile/registry';

// Issue #2077: the "if you cannot" branch of every choose-or-else title runs when no personnel qualifies, and when a
// response prevented the stop of the chosen one. "if the first effect is not performed completely, you must perform
// the second. … If you choose Relam to be stopped by Command Decisions, then use his text to prevent that, you have not
// completely performed the first effect, and must then randomly select a personnel to be killed." (Rulebook v4,
// "2. Execute Orders" › "Facing Dilemmas", p. 12)

function person(name: string, level: number): PilePersonnel {
  const levels = BOT_SKILLS.map(() => level);
  return {
    name,
    cost: 3,
    attrs: [5, 5, 5],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: level ? BOT_SKILLS.length : 0,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [5, 5, 5] },
  };
}

const attemptOf = (personnel: PilePersonnel[]): PileAttempt => ({
  personnel,
  requirements: parseRequirementBranches('Cunning>0')!,
  mission: { kind: 'planet', points: 35, span: 2, nebula: false },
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
});

// Each title's "if you cannot" branch, with three personnel who have every skill at level 2: the chosen one is P0.
const KILL = { stopped: 0, killed: 1 };
const NONE = { stopped: 0, killed: 0 };
const BRANCHES: Record<string, { stopped: number; killed: number }> = {
  'Command Decisions': KILL,
  'Neurogenic Field': KILL,
  'Night Terrors': KILL,
  'Back Room Dealings': KILL,
  'Covert Extraction': KILL,
  "Guess Who's Coming to Dinner?": KILL,
  'Magnetic Field Disruptions': KILL,
  Triage: KILL,
  'Cultural Differences': KILL,
  'Dark Page': KILL,
  'Pillage and Plunder': KILL,
  'The First Duty': KILL,
  'Healing Hand': NONE,
  'Honorable Pursuit': NONE,
  'Ingenious Jury-rig': NONE,
  'Two-Dimensional Creatures': NONE,
  // "all your personnel are stopped": the prevented one stays.
  'Unconventional Consideration': { stopped: 2, killed: 0 },
};

const play = (title: string, personnel: PilePersonnel[], prevent: boolean) =>
  playPileStack(attemptOf(personnel), [REGISTRY.get(title)!], seededRandom(7), undefined, 0, {
    chooses: (_count, pool) => [pool[0]],
    ...(prevent ? { prevented: (op, k) => op === 'stop' && k === 0 } : {}),
  });
const group = (level: number) => [person('P0', level), person('P1', level), person('P2', level)];

describe('the "if you cannot" branch of a choose-or-else title (#2077)', () => {
  it.each(Object.keys(BRANCHES))('%s: stops the chosen one, or takes the branch after a prevent', (title) => {
    expect(REGISTRY.get(title)?.family).toBe('choose-or-else');
    const plain = play(title, group(2), false);
    expect({ stopped: plain.stopped, killed: plain.killed }).toEqual({ stopped: 1, killed: 0 });
    const prevented = play(title, group(2), true);
    expect({ stopped: prevented.stopped, killed: prevented.killed }).toEqual(BRANCHES[title]);
  });

  it('Command Decisions with no Leadership or Officer present kills a random personnel, as before', () => {
    const r = play('Command Decisions', group(0), false);
    expect({ stopped: r.stopped, killed: r.killed }).toEqual(KILL);
  });
});
