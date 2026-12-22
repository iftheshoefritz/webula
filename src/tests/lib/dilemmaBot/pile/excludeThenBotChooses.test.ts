import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import type { DilemmaModel, PileAttempt, PilePersonnel, PlayEffect, SelectionChange } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { modelOf } from '../../../../lib/dilemmaBot/pile/registry';

// Issue #2690: Lying in Wait's change of the faced dilemma's next random selection, as the bot's play of that dilemma
// reads it. "When a personnel is about to be randomly selected by a dilemma, if you command a [Rom] personnel at the
// same mission, make the selection as follows instead: the player who commands the eligible personnel excludes one from
// that selection, then the dilemma's owner chooses from the remaining eligible personnel."

function person(name: string, value = 5): PilePersonnel {
  const levels = BOT_SKILLS.map(() => 0);
  return {
    name,
    cost: 3,
    attrs: [value, value, value],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: 0,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [value, value, value] },
  };
}

const attemptOf = (personnel: PilePersonnel[], faceSelectionChanges?: SelectionChange[]): PileAttempt => ({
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
  ...(faceSelectionChanges ? { faceSelectionChanges } : {}),
});

const CHANGE: SelectionChange[] = ['excludeThenBotChooses'];
const group = () => ['A', 'B', 'C', 'D', 'E'].map((n) => person(n));
const ids = ['a', 'b', 'c', 'd', 'e'];
const input = { personnelIds: ids, snapshotIds: ids, where: () => ({ at: 'row' as const, stopped: false }) };

function recorded(attempt: PileAttempt, stack: DilemmaModel[], options: Parameters<typeof playPileStack>[5] = {}) {
  const effects: PlayEffect[] = [];
  playPileStack(attempt, stack, seededRandom(1), undefined, 0, { effects: (e) => effects.push(e), ...options });
  return effects;
}

// Alice in Wonderland: "Randomly select three personnel. … stopped."
const alice = modelOf('Alice in Wonderland')!;

// An invented dilemma with two random selections of one personnel each: the first stopped, the second killed.
const twice: DilemmaModel = {
  title: 'Invented Twice Dilemma',
  kind: 'dual',
  printedCost: 1,
  goesUnder: true,
  status: 'play',
  family: 'own',
  play: (s) => {
    s.stop(s.select(1));
    s.kill(s.select(1));
  },
};

describe('excludeThenBotChooses: the next random selection is an exclusion, then the bot’s choice (#2690)', () => {
  it('records the exclusion over the pool, then the bot’s choice of the count from the rest', () => {
    const effects = recorded(attemptOf(group(), CHANGE), [alice], { chooses: () => [2] });
    const own = effects.filter((e) => e.title === alice.title);
    expect(own.some((e) => e.op === 'select')).toBe(false);
    expect(own.find((e) => e.op === 'playerChooses')).toEqual(
      expect.objectContaining({ count: 1, pool: [0, 1, 2, 3, 4], ks: [2], exclude: true }),
    );
    const choice = own.find((e) => e.op === 'botChooses');
    expect(choice).toMatchObject({ count: 3, pool: [0, 1, 3, 4] });
    const chosen = choice && 'ks' in choice ? choice.ks : [];
    expect(chosen).not.toContain(2);
    expect(own.find((e) => e.op === 'stop')).toMatchObject({ ks: chosen });
    const label = own.find((e) => e.op === 'label');
    expect(label && 'label' in label && label.label).toMatch(/^Chose /);
  });

  it('with no player at hand, the model excludes the most valuable', () => {
    const personnel = group();
    personnel[3] = person('D', 9);
    const effects = recorded(attemptOf(personnel, CHANGE), [alice]);
    expect(effects.find((e) => e.op === 'playerChooses')).toMatchObject({ ks: [3], exclude: true });
  });

  it('reaches the next selection only: a second random selection of the same dilemma stays random', () => {
    const effects = recorded(attemptOf(group(), CHANGE), [twice], { chooses: () => [0] });
    const ops = effects.filter((e) => ['select', 'playerChooses', 'botChooses'].includes(e.op)).map((e) => e.op);
    expect(ops).toEqual(['playerChooses', 'botChooses', 'select']);
  });

  it('a pool of one that the player excludes leaves the selection with nobody', () => {
    const effects = recorded(attemptOf([person('A')], CHANGE), [alice], { chooses: () => [0] });
    expect(effects.find((e) => e.op === 'botChooses')).toMatchObject({ pool: [], ks: [] });
    expect(effects.some((e) => e.op === 'stop' && e.ks.length)).toBe(false);
  });

  it('a later dilemma of the stack still rolls', () => {
    const effects = recorded(attemptOf(group(), CHANGE), [twice, alice]);
    expect(effects.filter((e) => e.title === alice.title && e.op === 'select')).toHaveLength(1);
    expect(effects.some((e) => e.title === alice.title && e.op === 'playerChooses')).toBe(false);
  });
});

describe('the Resolve of the change (#2690)', () => {
  it('waits for the exclusion, labelled as one, then plays the bot’s choice from the rest', () => {
    const attempt = attemptOf(group(), CHANGE);
    const pending = pileResolveOf({ originalName: alice.title }, attempt, input);
    expect(pending).toMatchObject({ resolvable: true, preview: 'Exclude 1 personnel from the selection', changes: [] });
    expect(pending.resolvable && pending.pending).toEqual({ candidates: ids });
    const excluded = pileResolveOf({ originalName: alice.title }, attempt, { ...input, selected: ['b'] });
    expect(excluded.resolvable && excluded.pending).toBeFalsy();
    const stopped = excluded.resolvable ? excluded.changes.flatMap((c) => c.ids) : [];
    expect(stopped).toHaveLength(3);
    expect(stopped).not.toContain('b');
  });
});

describe('the kept roll (#2690)', () => {
  it('a second random selection takes its own place in it: the exclusion keeps the first place, unread', () => {
    const roll = [[0], [4]];
    let call = 0;
    const effects = recorded(attemptOf(group(), CHANGE), [twice], { picks: () => roll[call++], chooses: () => [1] });
    expect(call).toBe(2);
    expect(effects.find((e) => e.op === 'kill')).toMatchObject({ ks: [4] });
    const stop = effects.find((e) => e.op === 'stop');
    expect(stop && 'ks' in stop && stop.ks).not.toContain(1);
  });
});
