import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { setModelLookup } from '../../../../lib/dilemmaBot/pile/define';
import { DilemmaModel, PileAttempt, PilePersonnel, PileTable, PlayEffect } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../../lib/dilemmaBot/pile/registry';
import { pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { LAB_TABLE } from '../../../../lib/dilemmaBot/pile/labAttempt';

// Tragic Turn (#2169, part B of #2087): "When a dilemma is overcome here, if that dilemma killed any of your
// personnel, randomly select a personnel attempting the mission to be killed. Otherwise, if that dilemma stopped any
// of your personnel, randomly select a personnel attempting the mission to be stopped." Its `dilemma.overcome` hook
// acts once a later dilemma is overcome beneath the mission (Glossary › attempting missions, 4.a, p. 16: "if the
// Active Player has not been instructed to place it somewhere, it is overcome").

function person(name: string): PilePersonnel {
  const levels = BOT_SKILLS.map(() => 0);
  return {
    name,
    cost: 2,
    attrs: [5, 5, 5],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: 0,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [5, 5, 5] },
  };
}

const attemptOf = (onMission: string[] = []): PileAttempt => ({
  personnel: [person('A'), person('B'), person('C'), person('D'), person('E')],
  requirements: parseRequirementBranches('Cunning>0')!,
  mission: { kind: 'planet', points: 35, span: 2, nebula: false },
  table: { ...LAB_TABLE, onMission } as PileTable,
  choice: 'best',
});

const invented = (title: string, extras: Partial<DilemmaModel>): DilemmaModel => ({
  title,
  kind: 'dual',
  printedCost: 0,
  family: 'own',
  status: 'play',
  goesUnder: true,
  play: () => {},
  ...extras,
});

/** Kills the first three unstopped personnel as one action. */
const MASSACRE = invented('Invented Massacre', { play: (s) => s.kill(s.unstopped().slice(0, 3)) });
const STOPPER = invented('Invented Stopper', { play: (s) => s.stop([s.unstopped()[0]]) });
const QUIET = invented('Invented Quiet', {});
/** Kills one, and goes to the core: it is not overcome. */
const ELSEWHERE = invented('Invented Elsewhere', { play: (s) => (s.kill([s.unstopped()[0]]), s.notPlacedUnder('to your core')) });
const INVENTED = new Map([MASSACRE, STOPPER, QUIET, ELSEWHERE].map((m) => [m.title, m]));

beforeAll(() => setModelLookup((title) => INVENTED.get(title) ?? REGISTRY.get(title)));
afterAll(() => setModelLookup((title) => REGISTRY.get(title)));

const TRAGIC = 'Tragic Turn';
const play = (attempt: PileAttempt, stack: DilemmaModel[]) => playPileStack(attempt, stack, seededRandom(1));

describe('Tragic Turn on the mission (#2169)', () => {
  it('has no gap left', () => {
    expect(REGISTRY.get(TRAGIC)!.gap).toBeUndefined();
  });

  it('kills one more personnel when an overcome dilemma killed any, one for a kill of three (p. 11, grey box)', () => {
    expect(play(attemptOf(), [MASSACRE]).killed).toBe(3);
    expect(play(attemptOf([TRAGIC]), [MASSACRE]).killed).toBe(4);
  });

  it('stops one more when the overcome dilemma stopped any and killed none', () => {
    const r = play(attemptOf([TRAGIC]), [STOPPER]);
    expect([r.killed, r.stopped]).toEqual([0, 2]);
  });

  it('does nothing after a dilemma that killed and stopped no one', () => {
    const r = play(attemptOf([TRAGIC]), [QUIET]);
    expect([r.killed, r.stopped]).toEqual([0, 0]);
  });

  it('does nothing after a dilemma that goes somewhere else, which is not overcome', () => {
    expect(play(attemptOf([TRAGIC]), [ELSEWHERE]).killed).toBe(1);
  });

  it('acts when the same stack placed it before the killing dilemma', () => {
    const tragic = REGISTRY.get(TRAGIC)!;
    expect(play(attemptOf(), [tragic, MASSACRE]).killed).toBe(4);
    // It is placed on the mission, not overcome, so it does not act on itself.
    expect(play(attemptOf(), [MASSACRE, tragic]).killed).toBe(3);
  });

  it('records its select and kill under the faced dilemma, after its overcome, with no why', () => {
    const effects: PlayEffect[] = [];
    playPileStack(attemptOf([TRAGIC]), [MASSACRE], seededRandom(1), undefined, 0, { effects: (e) => effects.push(e) });
    expect(effects.map((e) => [e.title, e.op, e.why, e.afterOvercome])).toEqual([
      ['Invented Massacre', 'kill', undefined, undefined],
      ['Invented Massacre', 'select', undefined, true],
      ['Invented Massacre', 'kill', undefined, true],
    ]);
  });

  // Neurogenic Field: "Choose a personnel who has Anthropology or Medical to be stopped, or else randomly select a
  // personnel to be killed." The group has neither, so it kills one, and Tragic Turn one more.
  const FIELD = 'Neurogenic Field';

  it("lists the extra kill after the faced dilemma's overcome in its Resolve, both selects from the kept roll", () => {
    const attempt = attemptOf([TRAGIC]);
    const ids = attempt.personnel.map((_, i) => `card-${i}`);
    const input = { personnelIds: ids, snapshotIds: ids, revealPicks: [['card-1'], ['card-4']] };
    const resolve = pileResolveOf({ originalName: FIELD }, attempt, { ...input, where: () => ({ at: 'row', stopped: false }) });
    if (!resolve.resolvable) throw new Error(resolve.reason);
    expect(resolve.actions).toEqual([
      { kind: 'select', ids: ['card-1'] },
      { kind: 'kill', op: 'kill', ids: ['card-1'] },
      { kind: 'overcome', ids: [] },
      { kind: 'select', ids: ['card-4'] },
      { kind: 'kill', op: 'kill', ids: ['card-4'] },
    ]);
    expect(resolve.preview).toBe('Kills 1; overcome; kills 1');
    expect(resolve.changes).toEqual([{ op: 'kill', ids: ['card-1', 'card-4'] }]);

    // With the dilemma's own actions and its overcome applied, the extra kill is what is left.
    const after = pileResolveOf({ originalName: FIELD }, attempt, {
      ...input,
      where: (id) => (id === 'card-1' ? { at: 'zone', zone: 'discard' } : { at: 'row', stopped: false }),
      applied: resolve.actions!.slice(0, 3),
    });
    if (!after.resolvable) throw new Error(after.reason);
    expect(after.actions).toEqual(resolve.actions);
    expect(after.changes).toEqual([{ op: 'kill', ids: ['card-4'] }]);
  });

  it('gives the same Resolve as before with no Tragic Turn on the mission', () => {
    const attempt = attemptOf();
    const ids = attempt.personnel.map((_, i) => `card-${i}`);
    const resolve = pileResolveOf({ originalName: FIELD }, attempt, {
      personnelIds: ids,
      snapshotIds: ids,
      revealPicks: [['card-1']],
      where: () => ({ at: 'row', stopped: false }),
    });
    if (!resolve.resolvable) throw new Error(resolve.reason);
    expect(resolve.actions?.map((a) => a.kind)).toEqual(['select', 'kill', 'overcome']);
    expect(resolve.preview).toBe('Kills 1');
  });
});
