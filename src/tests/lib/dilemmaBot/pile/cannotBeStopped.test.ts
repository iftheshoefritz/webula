import { cannotBeStoppedOf } from '../../../../lib/dilemmaBot/gains';
import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { PileAttempt, PilePersonnel, PlayEffect } from '../../../../lib/dilemmaBot/pile/model';
import { pilePersonnelOf } from '../../../../lib/dilemmaBot/pile/pile';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../../lib/dilemmaBot/pile/registry';

// Issue #2167: Lore The One, "While this personnel is facing a dilemma, he cannot be stopped." in the bot's play.
//
// "When a card is selected to perform an action and that card cannot perform that action, that action is ignored. …
// When a card has a player choose a card to perform an action, if that card cannot perform that action, that card
// cannot be chosen. For example: if a player's only Diplomacy or Leadership personnel is Lore, The One, his or her
// opponent cannot choose him to be stopped by Tense Negotiations." (Rulebook v4, "2. Execute Orders" › "Facing
// Dilemmas", p. 11)
//
// "if the first effect is not performed completely, you must perform the second." (the same section, p. 12)

function person(name: string, level: number, cannotBeStopped = false): PilePersonnel {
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
    ...(cannotBeStopped ? { cannotBeStopped: true as const } : {}),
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

const LORE = 0;
const play = (title: string, personnel: PilePersonnel[], options: Parameters<typeof playPileStack>[5] = {}) => {
  const effects: PlayEffect[] = [];
  const result = playPileStack(attemptOf(personnel), [REGISTRY.get(title)!], seededRandom(7), undefined, 0, {
    effects: (e) => effects.push(e),
    ...options,
  });
  return { result, effects };
};

describe('Lore The One cannot be stopped while facing a dilemma (#2167)', () => {
  it("reads the stop row of Lore's definition into the bot's personnel", () => {
    const row = {
      name: 'Lore The One',
      type: 'personnel',
      skills: 'Diplomacy Engineer Leadership',
      integrity: 10,
      cunning: 10,
      strength: 10,
      cost: 6,
    };
    expect(cannotBeStoppedOf(row)).toBe(true);
    expect(pilePersonnelOf(row as never).cannotBeStopped).toBe(true);
    expect(pilePersonnelOf({ ...row, name: 'Relam' } as never).cannotBeStopped).toBeUndefined();
  });

  it('Command Decisions: he is not in the pool of the choice, and a selection of him is refused', () => {
    let pool: number[] = [];
    const { result, effects } = play('Command Decisions', [person('Lore', 2, true), person('P1', 2)], {
      chooses: (_count, p) => {
        pool = p;
        return [LORE];
      },
    });
    expect(pool).toEqual([1]);
    const choice = effects.find((e) => e.op === 'playerChooses' && 'pool' in e);
    expect(choice).toMatchObject({ pool: [1], ks: [] });
    expect(result.stopped).toBe(0);
  });

  it('Command Decisions takes its "if you cannot" random kill when he is the only Leadership or Officer personnel', () => {
    const { result } = play('Command Decisions', [person('Lore', 2, true), person('P1', 0)], { picks: () => [LORE] });
    // "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a personnel to
    // be killed.": the kill may select Lore.
    expect({ stopped: result.stopped, killed: result.killed }).toEqual({ stopped: 0, killed: 1 });
  });

  it('a random stop that selects him is ignored, and recorded as one he cannot be stopped by', () => {
    // Morphogenic Virus: "Randomly select two personnel to be stopped."
    const title = 'Morphogenic Virus';
    const group = [person('Lore', 2, true), person('P1', 0), person('P2', 0)];
    const { result, effects } = play(title, group, { picks: (count, pool) => [LORE, ...pool.filter((k) => k !== LORE)].slice(0, count) });
    expect(result.stopped).toBe(1);
    const stop = effects.find((e) => e.op === 'stop');
    expect(stop).toMatchObject({ cannotBeStopped: [LORE] });
    expect(stop && 'ks' in stop ? stop.ks : []).not.toContain(LORE);
  });

  it('a kill still kills him', () => {
    const { result } = play('Command Decisions', [person('Lore', 0, true), person('P1', 0)], { picks: () => [LORE] });
    expect(result.killed).toBe(1);
  });

  it('a stop of every personnel leaves him unstopped, in the forks of the search too', () => {
    const group = [person('Lore', 0, true), person('P1', 0), person('P2', 0)];
    // Archaic Snare: "Unless you have …, all your personnel are stopped." A play with no recorder, as a fork of the
    // bot's search plays it.
    const r = playPileStack(attemptOf(group), [REGISTRY.get('Archaic Snare')!], seededRandom(7));
    expect(r.stopped).toBe(2);
    expect(r.fail).toBe(false);
  });
});
