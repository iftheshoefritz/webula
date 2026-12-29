import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import type { DilemmaModel, PileAttempt, PilePersonnel, PlayEffect, SelectionChange } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { RANDOM_ORDER_CHOSEN, pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { modelOf } from '../../../../lib/dilemmaBot/pile/registry';
import { faceSelectionChangesOf } from '../../../../app/decks/practice/attempt';
import type { TableState } from '../../../../app/decks/practice/tableReducer';

// Issue #2522 (#2435 part 1): the player's change of who makes the selections of the faced dilemma, as the bot's play
// of that dilemma reads it. "When a card is to be chosen by random selection, shuffle together all eligible cards …"
// (Rulebook v4, Glossary › selections, p. 19). Overrun makes "each random selection made by that dilemma your choice";
// Rousing Reminiscence makes an opponent's choice of personnel "random instead". Like the changes of requirements
// (#2400), they reach the first dilemma of the play alone, and never a fork.

function person(name: string): PilePersonnel {
  const levels = BOT_SKILLS.map(() => 0);
  return {
    name,
    cost: 3,
    attrs: [5, 5, 5],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: 0,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [5, 5, 5] },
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

const group = () => ['A', 'B', 'C', 'D', 'E'].map(person);
const ids = ['a', 'b', 'c', 'd', 'e'];
const input = { personnelIds: ids, snapshotIds: ids, where: () => ({ at: 'row' as const, stopped: false }) };

function recorded(attempt: PileAttempt, stack: DilemmaModel[], options: Parameters<typeof playPileStack>[5] = {}) {
  const effects: PlayEffect[] = [];
  const result = playPileStack(attempt, stack, seededRandom(1), undefined, 0, { effects: (e) => effects.push(e), ...options });
  return { effects, result };
}

// Alice in Wonderland: "Randomly select three personnel. … stopped."
const alice = modelOf('Alice in Wonderland')!;
// The Oracle's Punishment: the opponent chooses two personnel to be stopped.
const oracle = modelOf("The Oracle's Punishment")!;

describe("randomIsPlayerChoice: a random selection of the faced dilemma becomes the player's choice (#2522)", () => {
  it("records playerChooses over the same pool and count, and plays the player's choice", () => {
    const { effects, result } = recorded(attemptOf(group(), ['randomIsPlayerChoice']), [alice], { chooses: () => [4, 3, 2] });
    const own = effects.filter((e) => e.title === alice.title);
    expect(own.some((e) => e.op === 'select')).toBe(false);
    expect(own.find((e) => e.op === 'playerChooses')).toMatchObject({ count: 3, pool: [0, 1, 2, 3, 4], ks: [4, 3, 2] });
    expect(own.find((e) => e.op === 'stop')).toMatchObject({ ks: [4, 3, 2] });
    expect(result.stopped).toBe(3);
  });

  it("gives a Resolve that waits for the player's selection, then stops it", () => {
    const attempt = attemptOf(group(), ['randomIsPlayerChoice']);
    const pending = pileResolveOf({ originalName: alice.title }, attempt, input);
    expect(pending.resolvable && pending.pending).toEqual({ candidates: ids });
    const chosen = pileResolveOf({ originalName: alice.title }, attempt, { ...input, selected: ['a', 'c', 'e'] });
    expect(chosen.resolvable && chosen.pending).toBeFalsy();
    expect(chosen.resolvable && chosen.changes).toEqual([{ op: 'stop', ids: ['a', 'c', 'e'] }]);
  });

  it('a random order stays a roll, and gives no Resolve', () => {
    // Chula: The Precipice selects the whole group in a random order, whose halves decide the stop.
    const precipice = modelOf('Chula: The Precipice')!;
    const four = group().slice(0, 4);
    const { effects } = recorded(attemptOf(four, ['randomIsPlayerChoice']), [precipice]);
    expect(effects.find((e) => e.op === 'select')).toMatchObject({ order: true });
    const r = pileResolveOf({ originalName: precipice.title }, attemptOf(four, ['randomIsPlayerChoice']), {
      ...input,
      personnelIds: ids.slice(0, 4),
      snapshotIds: ids.slice(0, 4),
    });
    expect(r).toEqual({ resolvable: false, reason: RANDOM_ORDER_CHOSEN });
    // A selection "until" is a random order too (#3116): the player's choice gives it no order either.
    const ghosts = pileResolveOf({ originalName: 'Ghosts of Reality' }, attemptOf(group(), ['randomIsPlayerChoice']), input);
    expect(ghosts).toEqual({ resolvable: false, reason: RANDOM_ORDER_CHOSEN });
  });

  it('a later dilemma of the stack still rolls', () => {
    const { effects } = recorded(attemptOf(group(), ['randomIsPlayerChoice']), [oracle, alice]);
    expect(effects.filter((e) => e.title === alice.title && e.op === 'select')).toHaveLength(1);
    expect(effects.some((e) => e.title === alice.title && e.op === 'playerChooses')).toBe(false);
  });

  it('a fork still rolls', () => {
    const forked: DilemmaModel = {
      title: 'Invented Fork Dilemma',
      kind: 'dual',
      printedCost: 1,
      goesUnder: true,
      status: 'play',
      family: 'own',
      play: (s) => {
        const ahead = s.fork();
        const before = ahead.rand;
        let rolled = 0;
        (ahead as unknown as { rand: () => number }).rand = () => (rolled++, before());
        expect(ahead.select(2)).toHaveLength(2);
        expect(rolled).toBe(2);
        // The play itself is the player's choice.
        expect(s.select(2)).toEqual([0, 1]);
      },
    };
    const { effects } = recorded(attemptOf(group(), ['randomIsPlayerChoice']), [forked]);
    expect(effects.map((e) => e.op)).toEqual(['playerChooses']);
  });
});

describe("botChoiceIsRandom: the opponent's choice of the faced dilemma becomes random (#2522)", () => {
  it('records a select over its live pool and count, and names the random pick', () => {
    const { effects } = recorded(attemptOf(group(), ['botChoiceIsRandom']), [oracle]);
    const own = effects.filter((e) => e.title === oracle.title);
    expect(own.some((e) => e.op === 'botChooses')).toBe(false);
    const select = own.find((e) => e.op === 'select');
    expect(select).toMatchObject({ count: 2, pool: [0, 1, 2, 3, 4] });
    const picked = select && 'ks' in select ? select.ks : [];
    expect(own.find((e) => e.op === 'stop')).toMatchObject({ ks: picked });
    const label = own.find((e) => e.op === 'label');
    expect(label && 'label' in label && label.label).toMatch(/^Selected at random: /);
  });

  it('takes the kept roll', () => {
    const { effects } = recorded(attemptOf(group(), ['botChoiceIsRandom']), [oracle], { picks: () => [3, 1] });
    expect(effects.find((e) => e.op === 'stop')).toMatchObject({ ks: [3, 1] });
    const r = pileResolveOf({ originalName: oracle.title }, attemptOf(group(), ['botChoiceIsRandom']), {
      ...input,
      revealPicks: [['d', 'b']],
    });
    expect(r.resolvable && r.changes).toEqual([{ op: 'stop', ids: ['d', 'b'] }]);
    expect(r.resolvable && r.steps?.selects).toEqual([['d', 'b']]);
  });

  it("a later dilemma of the stack keeps the bot's choice", () => {
    const { effects } = recorded(attemptOf(group(), ['botChoiceIsRandom']), [alice, oracle]);
    const later = effects.filter((e) => e.title === oracle.title);
    expect(later.some((e) => e.op === 'select')).toBe(false);
    expect(later.find((e) => e.op === 'botChooses')).toMatchObject({ count: 2 });
  });
});

describe('with no change, every play is as before (#2522)', () => {
  it("records the bot's choice with its pool, and labels it as chosen", () => {
    const { effects } = recorded(attemptOf(group()), [oracle]);
    const choice = effects.find((e) => e.op === 'botChooses');
    expect(choice).toMatchObject({ count: 2, pool: [0, 1, 2, 3, 4] });
    const label = effects.find((e) => e.op === 'label');
    expect(label && 'label' in label && label.label).toMatch(/^Chose /);
    expect(effects.some((e) => e.op === 'select')).toBe(false);
  });

  it('a random selection rolls', () => {
    const { effects } = recorded(attemptOf(group()), [alice]);
    expect(effects.find((e) => e.op === 'select')).toMatchObject({ count: 3 });
    expect(effects.some((e) => e.op === 'playerChooses')).toBe(false);
  });
});

describe('faceSelectionChangesOf (#2522)', () => {
  it('reads the selection of each timed change keyed to the dilemma, in the order of use', () => {
    const timed = [
      { title: 'Overrun', sourceId: 'o', targetId: 'd1', changes: {}, selection: 'randomIsPlayerChoice' as const },
      { title: 'Other', sourceId: 'x', targetId: 'd1', changes: { cunning: 1 } },
      { title: 'Rousing Reminiscence', sourceId: 'r', targetId: 'd2', changes: {}, selection: 'botChoiceIsRandom' as const },
    ];
    const table = { attempt: { timed } } as unknown as TableState;
    expect(faceSelectionChangesOf(table, 'd1')).toEqual(['randomIsPlayerChoice']);
    expect(faceSelectionChangesOf(table, 'd2')).toEqual(['botChoiceIsRandom']);
    expect(faceSelectionChangesOf(table, 'd3')).toEqual([]);
  });
});
