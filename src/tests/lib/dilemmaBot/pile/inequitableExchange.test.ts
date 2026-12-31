import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { PileAttempt, PilePersonnel, PileResult, PlayEffect, costOf } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../../lib/dilemmaBot/pile/registry';
import { pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { pileAttemptOf, PileTableInput } from '../../../../lib/dilemmaBot/pile/tableAttempt';

// Issue #3189: Inequitable Exchange reads the bot's brig. "If your opponent has a captive in his or her brig, this
// dilemma is cost -3. Take a personnel you own from an opponent's brig (he or she joins this mission attempt). Then your
// opponent chooses a different personnel to be placed in his or her brig."

const levels = (skills: Record<string, number>) => BOT_SKILLS.map((s) => skills[s] ?? 0);

function person(name: string, skills: Record<string, number> = {}, attrs: [number, number, number] = [5, 5, 5]): PilePersonnel {
  return {
    name,
    cost: 3,
    attrs: [...attrs] as [number, number, number],
    skills: levels(skills),
    species: ['human'],
    affiliation: 'federation',
    skillDots: Object.keys(skills).length,
    hologram: false,
    printed: { skills: levels(skills), attrs: [...attrs] as [number, number, number] },
  };
}

function attemptOf(personnel: PilePersonnel[], botBrig?: PilePersonnel[], over: Partial<PileAttempt> = {}): PileAttempt {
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
    },
    ...(botBrig ? { botBrig } : {}),
    ...over,
  };
}

const EXCHANGE = 'Inequitable Exchange';
const model = REGISTRY.get(EXCHANGE)!;

function played(attempt: PileAttempt, titles = [EXCHANGE], seed = 1): { result: PileResult; effects: PlayEffect[] } {
  const effects: PlayEffect[] = [];
  const result = playPileStack(
    attempt,
    titles.map((t) => REGISTRY.get(t)!),
    seededRandom(seed),
    undefined,
    0,
    { effects: (e) => effects.push(e) },
  );
  return { result, effects };
}

const opsOf = (effects: PlayEffect[], title = EXCHANGE) => effects.filter((e) => e.title === title && e.op !== 'label').map((e) => e.op);
const ksOf = (effects: PlayEffect[], op: string) => effects.flatMap((e) => (e.op === op && 'ks' in e ? e.ks : []));

describe('Inequitable Exchange with an empty brig', () => {
  it.each([
    ['empty', []],
    ['absent', undefined],
  ])('costs 6 and the bot chooses one personnel for its brig (%s)', (_, brig) => {
    const attempt = attemptOf([person('A'), person('B'), person('C')], brig);
    expect(costOf(model, attempt)).toBe(6);
    const { result, effects } = played(attempt);
    expect(opsOf(effects)).toEqual(['botChooses', 'brig']);
    expect(result.brig).toBe(1);
    expect(ksOf(effects, 'join')).toEqual([]);
  });
});

describe('Inequitable Exchange with a captive', () => {
  const group = [person('A'), person('B')];
  const captive = person('Captive', { acquisition: 2 });

  it("costs 3, wherever the bot reads the cost: 'cost -3' applies once, however many captives", () => {
    expect(costOf(model, attemptOf(group, [captive]))).toBe(3);
    expect(costOf(model, attemptOf(group, [captive, person('Second')]))).toBe(3);
  });

  it('frees the captive into the attempt, then brigs a different personnel', () => {
    const { result, effects } = played(attemptOf(group, [captive]));
    expect(opsOf(effects)).toEqual(['join', 'botChooses', 'brig']);
    // The captive follows the attempting personnel in the play's group.
    expect(ksOf(effects, 'join')).toEqual([2]);
    const brigged = ksOf(effects, 'brig');
    expect(brigged).toHaveLength(1);
    expect(brigged).not.toContain(2);
    expect(result.brig).toBe(1);
  });

  it('never offers the freed personnel to the bot, even when it is the most valuable', () => {
    const strong = person('Strong', { acquisition: 3, leadership: 3 }, [9, 9, 9]);
    const { effects } = played(attemptOf(group, [strong], { requirements: parseRequirementBranches('Leadership')! }));
    const choice = effects.find((e) => e.op === 'botChooses');
    expect(choice && 'pool' in choice ? choice.pool : null).toEqual([0, 1]);
  });

  it('counts the freed personnel for the skills of a later dilemma of the stack', () => {
    // Occupational Hazards: "Unless you have 2 Acquisition or 2 Treachery, randomly select a personnel to be killed".
    const freed = played(attemptOf(group, [captive]), [EXCHANGE, 'Occupational Hazards']);
    expect(freed.result.killed).toBe(0);
    // With the same personnel attempting from the start and no captive, the kill comes only when no one has the skill.
    const without = played(attemptOf(group, []), [EXCHANGE, 'Occupational Hazards']);
    expect(without.result.killed).toBe(1);
  });

  it('counts the freed personnel for the mission requirements', () => {
    const attempt = attemptOf(group, [captive], { requirements: parseRequirementBranches('2 Acquisition')! });
    expect(played(attempt).result.fail).toBe(false);
    expect(played(attemptOf(group, [], { requirements: parseRequirementBranches('2 Acquisition')! })).result.fail).toBe(true);
  });

  it('lets a later dilemma stop the freed personnel', () => {
    // Outclassed at a planet mission, with no ship: it stops everyone, the freed personnel too.
    const { result, effects } = played(attemptOf(group, [captive]), [EXCHANGE, 'Outclassed']);
    expect(ksOf(effects, 'stop')).toContain(2);
    expect(result.stopped).toBe(2);
  });

  it('frees one of several captives, the most valuable, and the others stay in the brig', () => {
    const weak = person('Weak', {}, [3, 3, 3]);
    const { effects } = played(attemptOf(group, [weak, captive]));
    expect(ksOf(effects, 'join')).toEqual([3]);
    expect(ksOf(effects, 'brig')).not.toContain(2);
  });

  it('never brigs the freed personnel when the bot choice is random (#2435)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const attempt = attemptOf([person('A')], [captive], { faceSelectionChanges: ['botChoiceIsRandom'] });
      const { effects } = played(attempt, [EXCHANGE], seed);
      expect(ksOf(effects, 'select')).toEqual([0]);
      expect(ksOf(effects, 'brig')).toEqual([0]);
    }
  });

  it('is not faced when every attempting personnel is stopped, and the captive stays in the brig', () => {
    // "If all the personnel you have attempting a mission are killed, stopped, or otherwise removed from the mission
    // attempt, your personnel do not face any remaining dilemmas … Instead, those remaining dilemmas are overcome."
    // (Rulebook v4, Execute Orders › Facing Dilemmas, p. 12)
    const { result, effects } = played(attemptOf([], [captive]));
    expect(ksOf(effects, 'join')).toEqual([]);
    expect(result.brig).toBe(0);
  });
});

describe("Inequitable Exchange's Resolve", () => {
  const row = (name: string, extra: Record<string, string> = {}) => ({
    name,
    originalName: name,
    type: 'personnel',
    cost: '3',
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: '',
    ...extra,
  });
  const input = (brig: { card: ReturnType<typeof row>; id: string }[]): PileTableInput => ({
    cards: [
      { card: row('Data', { integrity: '5', cunning: '5', strength: '5' }), id: 'data' },
      { card: row('Worf', { integrity: '5', cunning: '5', strength: '5' }), id: 'worf' },
    ],
    mission: { originalName: 'Moab IV', type: 'mission', missiontype: 'p', skills: 'Cunning>0' } as never,
    placedOn: [],
    underMission: [],
    missions: [],
    hand: [],
    discard: [],
    turn: 1,
    botBrig: brig,
  });

  it("reads the player's captives after the attempting personnel, with their ids", () => {
    const { attempt, personnelIds } = pileAttemptOf(input([{ card: row('Riker', { cunning: '6' }), id: 'riker' }]));
    expect(attempt.personnel.map((p) => p.name)).toEqual(['Data', 'Worf']);
    expect(attempt.botBrig?.map((p) => p.name)).toEqual(['Riker']);
    expect(personnelIds).toEqual(['data', 'worf', 'riker']);
    expect(pileAttemptOf(input([])).attempt.botBrig).toBeUndefined();
  });

  it('frees the captive from the brig, then brigs a personnel of the row', () => {
    const { attempt, personnelIds } = pileAttemptOf(input([{ card: row('Riker', { cunning: '6' }), id: 'riker' }]));
    const where = (id: string) => (id === 'riker' ? { at: 'zone' as const, zone: 'botBrig' } : { at: 'row' as const, stopped: false });
    const r = pileResolveOf({ originalName: EXCHANGE, type: 'dilemma', cost: '6' } as never, attempt, {
      personnelIds,
      snapshotIds: ['data', 'worf'],
      where,
    });
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.changes[0]).toEqual({ op: 'join', ids: ['riker'] });
    expect(r.changes[1].op).toBe('brig');
    expect(r.changes[1].ids).toHaveLength(1);
    expect(r.changes[1].ids).not.toContain('riker');
    expect(r.preview).toMatch(/^Frees Riker from the bot's brig into the attempt; Places (Data|Worf) in the bot's brig/);
    expect(r.byTable).toEqual([]);
  });

  it('counts a join done once the captive is in the row', () => {
    const { attempt, personnelIds } = pileAttemptOf(input([{ card: row('Riker', { cunning: '6' }), id: 'riker' }]));
    const r = pileResolveOf({ originalName: EXCHANGE, type: 'dilemma', cost: '6' } as never, attempt, {
      personnelIds,
      snapshotIds: ['data', 'worf'],
      where: () => ({ at: 'row', stopped: false }),
    });
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.changes.map((c) => c.op)).toEqual(['brig']);
    expect(r.done).toEqual([{ op: 'join', done: 1, of: 1 }]);
  });
});

describe('another dilemma with a captive in the brig', () => {
  // Abrasive Allies counts the affiliations of the player's personnel: a captive is not one the player commands.
  it('does not count the affiliation of a captive for Abrasive Allies', () => {
    const group = [person('A'), person('B')];
    const captive = { ...person('Riker'), affiliation: 'klingon' };
    const stopped = (brig?: PilePersonnel[]) =>
      ksOf(played(attemptOf(group, brig, { botAffiliations: ['romulan'] }), ['Abrasive Allies']).effects, 'stop');
    expect(stopped()).toHaveLength(1);
    expect(stopped([captive])).toHaveLength(1);
  });
});
