import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { PileAttempt, PilePersonnel, PileResult, PileTable, PlayEffect } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { CORE_EVENTS, REGISTRY, modelOf } from '../../../../lib/dilemmaBot/pile/registry';

// The dilemmas that take command of the player's personnel (#2459): Bio-neural Computer Core, Dangerous Standoff and
// Not Quite Domesticated Pets.

function person(
  name: string,
  { attrs = [5, 5, 5] as [number, number, number], skills = {} as Record<string, number> } = {},
): PilePersonnel {
  const levels = BOT_SKILLS.map((s) => skills[s] ?? 0);
  return {
    name,
    cost: 3,
    attrs: [...attrs] as [number, number, number],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: Object.keys(skills).length,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [...attrs] as [number, number, number] },
  };
}

function attemptOf(personnel: PilePersonnel[], table: Partial<PileTable> = {}): PileAttempt {
  return {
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
      ...table,
    },
  };
}

function play(attempt: PileAttempt, title: string, seed = 1): { result: PileResult; effects: PlayEffect[] } {
  const effects: PlayEffect[] = [];
  const result = playPileStack(attempt, [REGISTRY.get(title)!], seededRandom(seed), undefined, 0, { effects: (e) => effects.push(e) });
  return { result, effects };
}

const group = (n: number) => Array.from({ length: n }, (_, k) => person(`P${k}`));
const labelsOf = (r: PileResult) => r.labels.map((l) => l.label);
const takes = (effects: PlayEffect[]) => effects.filter((e) => e.op === 'takeCommand');

const BIO = 'Bio-neural Computer Core';
const STANDOFF = 'Dangerous Standoff';
const PETS = 'Not Quite Domesticated Pets';

describe('the registry', () => {
  it.each([BIO, STANDOFF, PETS])('has a model of %s', (title) => {
    expect(modelOf(title)?.title).toBe(title);
  });
});

describe('Bio-neural Computer Core', () => {
  it('takes command of two in one take when nine personnel remain after the first', () => {
    const { result, effects } = play(attemptOf(group(10)), BIO);
    expect(result.commanded).toBe(2);
    expect(result.stopped).toBe(0);
    expect(labelsOf(result)).toEqual(['Nine personnel remaining']);
    const [take, ...more] = takes(effects);
    expect(more).toEqual([]);
    expect(take).toMatchObject({ op: 'takeCommand' });
    expect(new Set((take as { ks: number[] }).ks).size).toBe(2);
  });

  it('only stops the first when fewer than nine remain', () => {
    const { result, effects } = play(attemptOf(group(9)), BIO);
    expect(result.stopped).toBe(1);
    expect(result.commanded).toBe(0);
    expect(takes(effects)).toEqual([]);
  });
});

describe('Dangerous Standoff', () => {
  it('takes command of one personnel without the requirement', () => {
    const { result, effects } = play(attemptOf(group(4)), STANDOFF);
    expect(result.commanded).toBe(1);
    expect(result.stopped).toBe(0);
    expect(labelsOf(result)).toEqual(['Commands Unicomplex']);
    expect(takes(effects)).toHaveLength(1);
  });

  it.each([
    ['Diplomacy, Leadership and Physics', [person('A', { skills: { diplomacy: 1, leadership: 1, physics: 1 } })]],
    ['Exobiology, Medical and Cunning>28', [person('B', { attrs: [5, 29, 5], skills: { exobiology: 1, medical: 1 } })]],
  ])('has no effect on a group with %s', (_, personnel) => {
    const { result } = play(attemptOf([...personnel, ...group(3)]), STANDOFF);
    expect(result.commanded).toBe(0);
    expect(result.stopped).toBe(0);
  });
});

describe('Not Quite Domesticated Pets', () => {
  it.each([undefined, 0, CORE_EVENTS - 1])('takes command of one personnel when your core holds %s events', (coreEvents) => {
    const { result, effects } = play(attemptOf(group(4), { coreEvents }), PETS);
    expect(result.commanded).toBe(1);
    expect(result.stopped).toBe(0);
    expect(labelsOf(result)).toEqual(['Bot has more events in its core']);
    expect(takes(effects)).toHaveLength(1);
  });

  it.each([CORE_EVENTS, CORE_EVENTS + 2])('only stops one when your core holds %s events', (coreEvents) => {
    const { result } = play(attemptOf(group(4), { coreEvents }), PETS);
    expect(result.stopped).toBe(1);
    expect(result.commanded).toBe(0);
  });

  it.each([
    ['Diplomacy, 2 Leadership and Integrity>28', [person('A', { attrs: [29, 5, 5], skills: { diplomacy: 1, leadership: 2 } })]],
    ['Biology, 2 Exobiology and Cunning>34', [person('B', { attrs: [5, 35, 5], skills: { biology: 1, exobiology: 2 } })]],
  ])('has no effect on a group with %s', (_, personnel) => {
    const { result } = play(attemptOf([...personnel, ...group(3)]), PETS);
    expect(result.commanded).toBe(0);
    expect(result.stopped).toBe(0);
  });
});
