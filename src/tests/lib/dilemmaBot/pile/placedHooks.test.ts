import { migratedModifiers } from '../../../../app/decks/practice/savedGame';
import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { setModelLookup } from '../../../../lib/dilemmaBot/pile/define';
import { DilemmaModel, PileAttempt, PileModifiers, PilePersonnel, PileTable } from '../../../../lib/dilemmaBot/pile/model';
import { PlayState, playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../../lib/dilemmaBot/pile/registry';
import { modifiersClause, modifiersText, pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { LAB_TABLE } from '../../../../lib/dilemmaBot/pile/labAttempt';

// The hooks of a placed dilemma (#2102): the engine calls the hooks of the dilemmas on the attempted
// mission, so an invented one acts with no edit to the engine, and the titles keep their own logic.

function person(name: string, skills: Record<string, number> = {}): PilePersonnel {
  const levels = BOT_SKILLS.map((s) => skills[s] ?? 0);
  return {
    name,
    cost: 2,
    attrs: [5, 5, 5],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: Object.keys(skills).length,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [5, 5, 5] },
  };
}

const attemptOf = (onMission: string[] = [], personnel = [person('A', { physics: 1 }), person('B'), person('C')]): PileAttempt => ({
  personnel,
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

/** Placed on the mission, it stops the first unstopped personnel per copy before each dilemma. */
const SNARE = invented('Invented Snare', {
  family: 'changes-later',
  goesUnder: false,
  placement: 'placedOn',
  placed: {
    'dilemma.aboutToFace': (s, _faced, copies) => {
      for (let c = 0; c < copies && s.live > 0; c++) s.stop([s.unstopped()[0]], 'Invented Snare', true);
    },
  },
});
/** Placed on the mission, it raises each skill of a later dilemma's check by one. */
const FOG = invented('Invented Fog', {
  family: 'changes-later',
  goesUnder: false,
  placement: 'placedOn',
  placed: { 'dilemma.revealed': (branches) => branches.map((b) => ({ ...b, skills: b.skills.map((n) => (n > 0 ? n + 1 : 0)) })) },
});
const QUIET = invented('Invented Quiet', {});
const PHYSICS = parseRequirementBranches('Physics')!;
/** Unless Physics, stops all. */
const TEST = invented('Invented Physics Test', { play: (s) => (s.has(PHYSICS) ? undefined : s.stopAll()) });
const INVENTED = new Map([SNARE, FOG, QUIET, TEST].map((m) => [m.title, m]));

beforeAll(() => setModelLookup((title) => INVENTED.get(title) ?? REGISTRY.get(title)));
afterAll(() => setModelLookup((title) => REGISTRY.get(title)));

const play = (attempt: PileAttempt, stack: DilemmaModel[]) => playPileStack(attempt, stack, seededRandom(1));

describe('a placed dilemma\'s "about to face" hook (#2102)', () => {
  it('stops a personnel before a later dilemma when it is already on the mission', () => {
    expect(play(attemptOf(), [QUIET]).stopped).toBe(0);
    expect(play(attemptOf(['Invented Snare']), [QUIET]).stopped).toBe(1);
    expect(play(attemptOf(['Invented Snare', 'Invented Snare']), [QUIET]).stopped).toBe(2);
  });

  it('stops a personnel before a later dilemma when the same stack places it', () => {
    expect(play(attemptOf(), [SNARE]).stopped).toBe(0);
    expect(play(attemptOf(), [SNARE, QUIET]).stopped).toBe(1);
    expect(play(attemptOf(), [SNARE, SNARE, QUIET]).stopped).toBe(1 + 2);
  });

  it('records its stop under the faced dilemma, with its title as the why', () => {
    const effects: unknown[] = [];
    playPileStack(attemptOf(['Invented Snare']), [QUIET], seededRandom(1), undefined, 0, { effects: (e) => effects.push(e) });
    expect(effects).toEqual([{ title: 'Invented Quiet', why: 'Invented Snare', op: 'stop', ks: [0], hook: true }]);
  });
});

describe('a placed dilemma\'s "revealed" hook (#2102)', () => {
  it('raises a later check, on the mission or placed by the stack', () => {
    expect(play(attemptOf(), [TEST]).stopped).toBe(0);
    expect(play(attemptOf(['Invented Fog']), [TEST]).stopped).toBe(3);
    expect(play(attemptOf(), [FOG, TEST]).stopped).toBe(3);
  });
});

describe('the placed dilemmas of a fork (#2102)', () => {
  it('a fork that places Chula: The Game leaves the parent\'s count unchanged', () => {
    const game = REGISTRY.get('Chula: The Game')!;
    const parent = new PlayState({ attempt: attemptOf(), rand: seededRandom(1) });
    parent.queue = [game];
    const fork = parent.fork();
    fork.faceRest();
    expect(fork.placedCopies(game)).toBe(1);
    expect(parent.placedCopies(game)).toBe(0);
  });
});

describe('noChoice (#2102)', () => {
  const attempt = attemptOf([], [person('A'), person('B'), person('C'), person('D')]);
  const ids = attempt.personnel.map((_, i) => `card-${i}`);
  const input = { personnelIds: ids, snapshotIds: ids, where: () => ({ at: 'row' as const, stopped: false }) };

  it.each([
    ['The Captain\'s "Guest"', 'the choice follows a roll'],
    ['Toe to Toe', 'the choice follows a roll'],
    ['Distraction', 'the player stops personnel until their costs total 4'],
    ['Dramatis Personae', 'the player breaks a tie'],
  ])('%s gets no Resolve: %s', (title, reason) => {
    expect(pileResolveOf({ originalName: title }, attempt, input)).toEqual({ resolvable: false, reason });
  });
});

describe('an old save\'s overwhelmed (#2102)', () => {
  it('loads as the modifier named by its effect, with Overwhelmed as its source, and reads as before', () => {
    const loaded = migratedModifiers<unknown>({ abilitiesOff: true, overwhelmed: true }) as PileModifiers;
    expect(loaded).toEqual({ abilitiesOff: true, stopsSkillUsers: 'Overwhelmed' });
    expect(modifiersText(loaded, (id) => id)).toBe('Abilities off · Overwhelmed');
    expect(modifiersClause({}, loaded, (id) => id)).toBe('abilities off, overwhelmed for the rest of the attempt');
    expect(migratedModifiers({ firstSkillOff: true })).toEqual({ firstSkillOff: true });
  });
});
