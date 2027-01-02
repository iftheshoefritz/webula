import { BOT_SKILLS, RequirementBranch, RequirementPersonnel } from '../requirements';
import {
  LivePartnerProfile,
  Profile,
  Rand,
  partnerCountOf,
  partnersPresent,
  requirementProfileOf,
  seededRandom,
  type PartnerCount,
} from '../simulator';
import { coverOf, metBranch, metBranchCovered } from '../cover';
import { modelOf } from './define';
import { cardTitleOf } from '../../cardTitle';
import { facedPasses, type DilemmaImmunity, type FacedImmunityWhen, type PersonnelGain } from '../gains';
import { attributeMeeting, groupAttributeMeetsOf, type GroupAttributeMeet } from '../attributeMeets';
import {
  DilemmaModel,
  DilemmaPlacement,
  PersonnelOp,
  PileAttempt,
  PilePersonnel,
  PileResult,
  PlayContext,
  PlayEffect,
  PlayModifiers,
  RequirementChange,
  SelectionChange,
  lastingDamage,
  revealCostOf,
} from './model';

// The state of one play of a stack (#1320, the pilot). A family of the registry acts on it through
// these verbs: select, stop, kill, place in the brig, ask the player or the bot to choose, test skills.

export type Attr = 0 | 1 | 2;
export const ATTR_NAMES = ['Integrity', 'Cunning', 'Strength'] as const;

/** The profiles each play reads, built once per attempt: `choosePileStack` plays one attempt thousands of times. */
const PROFILES = new WeakMap<
  PileAttempt,
  {
    group: PilePersonnel[];
    requirement: RequirementPersonnel[];
    printed: RequirementPersonnel[];
    meets: GroupAttributeMeet[] | null;
    immunities: GroupImmunity[][] | null;
  }
>();

/** A protection of a member of the group from some dilemmas (#2824), with the members its `present` counts. */
interface GroupImmunity {
  immunity: DilemmaImmunity & { when: FacedImmunityWhen };
  present?: PartnerCount[];
}

/** The protections of each personnel of `attempt` (#2824) the attempting ship lets hold, or null when none has one. */
function groupImmunitiesOf(personnel: PilePersonnel[], { ship }: PileAttempt): GroupImmunity[][] | null {
  if (!personnel.some((p) => p.immunities)) return null;
  return personnel.map((p, k) =>
    (p.immunities ?? [])
      .filter(({ when }) => !when.shipAffiliation || !!ship?.affiliation?.includes(when.shipAffiliation))
      .map((immunity) => ({ immunity, present: immunity.when.present?.map((need) => partnerCountOf(personnel, k, need)) })),
  );
}

/**
 * The group of a play (#3189): the attempting personnel, then the captives of the bot's brig, who are out of the attempt
 * until a play frees one into it (`PlayState.join`), then the personnel aboard the player's ships at the mission, ship by
 * ship (#3310), out of it until a play exchanges them in (`PlayState.exchange`). With neither it is `attempt.personnel`
 * itself. The Resolve names a personnel by its index in it.
 */
export const groupOf = (attempt: PileAttempt): PilePersonnel[] =>
  attempt.botBrig?.length || attempt.aboardShips?.length
    ? [...attempt.personnel, ...(attempt.botBrig ?? []), ...(attempt.aboardShips ?? []).flatMap((s) => s.personnel)]
    : attempt.personnel;

/** The index in `attempt.aboardShips` of the ship the group's personnel `k` is aboard (#3310), or -1. */
export function aboardShipOf(attempt: PileAttempt, k: number): number {
  let start = attempt.personnel.length + (attempt.botBrig?.length ?? 0);
  const ships = attempt.aboardShips ?? [];
  for (let ship = 0; ship < ships.length; ship++) {
    const end = start + ships[ship].personnel.length;
    if (k >= start && k < end) return ship;
    start = end;
  }
  return -1;
}

function profilesOf(attempt: PileAttempt) {
  let profiles = PROFILES.get(attempt);
  if (!profiles) {
    const group = groupOf(attempt);
    profiles = {
      group,
      requirement: group.map(requirementProfileOf),
      printed: group.map((p) => p.printed),
      meets: groupAttributeMeetsOf(group),
      immunities: groupImmunitiesOf(group, attempt),
    };
    PROFILES.set(attempt, profiles);
  }
  return profiles;
}

/**
 * The dilemmas on the attempted mission before the play starts (#2102), each model with its copies, in the
 * order of `PileTable.onMission`, then those on the attempting ship (#2187, `PileTable.onShip`), which the group
 * aboard faces its dilemmas with: a title the registry lacks has no hook, and is left out. Built once per attempt.
 */
const PLACED = new WeakMap<PileAttempt, ReadonlyMap<DilemmaModel, number>>();
function placedOf(attempt: PileAttempt): ReadonlyMap<DilemmaModel, number> {
  let placed = PLACED.get(attempt);
  if (!placed) {
    const out = new Map<DilemmaModel, number>();
    for (const title of [...(attempt.table.onMission ?? []), ...(attempt.ship ? (attempt.table.onShip ?? []) : [])]) {
      const model = modelOf(title);
      if (model) out.set(model, (out.get(model) ?? 0) + 1);
    }
    placed = out;
    PLACED.set(attempt, placed);
  }
  return placed;
}

/** The cover option of Urgency's limit (#2263). */
const ONE_SKILL_EACH = { oneSkillEach: true };

/** The context of a fork: the copy takes every field from the state it copies. */
const FORK_CONTEXT = {} as PlayContext;

/** An effect less the title and the why the play adds: an `Omit` over each member of the union. */
type Untitled<E> = E extends PlayEffect ? Omit<E, 'title' | 'why'> : never;

export class PlayState {
  readonly attempt: PileAttempt;
  readonly group: PilePersonnel[];
  readonly rand: Rand;
  readonly trace?: (line: string) => void;
  /** The effect recorder (#1579), or undefined: a fork records nothing. */
  readonly effects?: (effect: PlayEffect) => void;
  /** The picks a random select of the first dilemma returns in place of its roll (#1588), or undefined: a fork takes none. */
  readonly picks?: (count: number, pool: number[], botChoice?: true) => number[];
  /** The player's choice of a `playerChooses` call of the first dilemma (#1593), or undefined: a fork takes none. */
  readonly chooses?: (count: number, pool: number[], optional?: true) => number[];
  /** The recorded outcomes of the first dilemma's checks (#2059), or undefined: a fork takes none. */
  readonly checks?: (ks: number[]) => boolean[] | undefined;
  /** Whether a response prevented an op of a personnel of the first dilemma (#2076), or undefined: a fork takes none. */
  readonly prevented?: (op: PersonnelOp, k: number) => boolean;
  /** The personnel of the player's recorded choice whose stop the play has not tried yet (#2869); a fork takes none. */
  private readonly chosenBefore?: Set<number>;
  /** Reports the modifiers once the first dilemma is faced (#1597), or undefined: a fork reports none. */
  readonly reportModifiers?: (modifiers: PlayModifiers) => void;
  /** 1 while the personnel is unstopped and still in the attempt. */
  readonly alive: Uint8Array;
  /**
   * 1 for a captive of the bot's brig not freed into the attempt yet (#3189), or null with no captive: it is neither alive
   * nor present, and no read of the group counts it until `join`.
   */
  private readonly outside: Uint8Array | null = null;
  /**
   * 1 while the personnel is still at the mission, stopped or not: a stop clears `alive` only, every
   * other result both. A lost ship takes every personnel aboard, the stopped ones too.
   */
  readonly present: Uint8Array;
  live: number;
  readonly result: PileResult;
  /** The requirements of the mission: Insurrection changes them. */
  requirements: RequirementBranch[];
  /** "Your personnel cannot use their abilities" (Dereliction of Duty): every profile is the printed one. */
  abilitiesOff = false;
  /** The skills no personnel can use while facing a dilemma (Harsh Conditions). */
  readonly blockedSkills = new Set<number>();
  /** "Each personnel cannot use their first-listed skill" (Accelerated Aging), the final check too. */
  firstSkillOff = false;
  /** The personnel of this cost or less cannot use their skills while facing a dilemma (Bread and Circuses). -1: none. */
  skillsOffCostAtMost = -1;
  /** What each attribute of every personnel gains until the end of the attempt (Parallel Romance). */
  attrBonus = 0;
  /**
   * Each dilemma check (`has`) that passes stops the personnel who supplied its skills: the title of the
   * dilemma that set it (Overwhelmed), the `why` of those stops. '': none.
   */
  stopsSkillUsers = '';
  /** The rest of the stack is not faced, and returns to the pile (Lack of Preparation). */
  stackEnded = false;
  /**
   * What each personnel loses from every attribute for the rest of the play (The Clown: Bitter Medicine),
   * the final check too, or null when none loses any. The attempt's personnel never change.
   */
  attrLoss: Int16Array | null = null;
  /** The dilemmas a play put on top of the rest of the stack (Vault of Tomorrow, Talosian Trial), faced next. */
  readonly onTop: DilemmaModel[] = [];
  /** The rest of the stack, not revealed yet, in order (#1555). */
  queue: DilemmaModel[] = [];
  /** How many dilemmas at the front of `queue` a fetch put there: each adds its extra budget at its reveal. */
  fetchedFront = 0;
  /**
   * The cost the bot may spend (#1555): the attempt's spend, plus the extra budget of every title of the
   * chosen stack, and of a fetched title from its reveal. Infinity when the attempt has no spend.
   */
  budget = Infinity;
  /** The total cost of the dilemmas revealed so far, with the discounts of `stackCostOf`. */
  spent = 0;
  /** The discount the last revealed dilemma gives the next one (Peremptory Plea). */
  discount = 0;
  /** A revealed dilemma took the cost over the budget: it and every later one are overcome (#1555). */
  overBudget = false;
  /** The titles of the stack faced so far, this one included. */
  readonly faced: string[] = [];
  /** The first dilemma of the stack has been taken from the queue (#1597). */
  private pastFirst = false;
  /** The title of the dilemma being faced. */
  current = '';
  /** The personnel the bot took command of in this play (#2460), in order: a later dilemma of the stack reads them as commanded. */
  private commandTaken: number[] = [];
  /** The personnel the dilemma being faced killed and stopped in its own play (#2087), for the `dilemma.overcome` hooks. */
  private facedKilled: number[] = [];
  private facedStopped: number[] = [];
  /** Set while the `dilemma.overcome` hooks act (#2087): their records come after the faced dilemma's overcome. */
  private overcoming = false;
  /** Set while the placed dilemmas' `dilemma.aboutToFace` hooks act (#2185), so the recorder marks their effects `hook`. */
  private hooking = false;
  /** The drawn dilemmas the stack does not hold: what the bot could consume (Outmatched). */
  readonly notInStack: number;
  /**
   * The dilemmas placed on the attempted mission, each with its copies (#2102): those there before the
   * attempt, and those this stack placed. Shared with the attempt and the forks until `place` copies it.
   */
  private placed: ReadonlyMap<DilemmaModel, number>;
  private readonly requirementProfiles: RequirementPersonnel[];
  private readonly printedProfiles: RequirementPersonnel[];
  /** The personnel whose partner gains the play settles again (#1357), or null when none has one. */
  private readonly partnered: LivePartnerProfile[] | null;
  /** The attribute requirements the group may meet with another attribute (#3020), or null with none. */
  private readonly attributeMeets: GroupAttributeMeet[] | null;
  /** The protections from some dilemmas of each personnel (#2824), or null when none has one. */
  private readonly immunities: ReadonlyArray<GroupImmunity[]> | null;
  /** The cost of the dilemma last revealed, as it was revealed. */
  private facedCost = 0;
  /** A personnel left the unstopped group since the dilemma profiles were last settled. */
  private dirty = false;
  /** The dilemmas this stack overcame so far, each beneath the mission now (#2826, `LivePartnerGain.afterOvercome`). */
  private overcomeCount = 0;
  /** Called on each skill the dilemma's own play reads (#1761); absent outside `modelRequiresSkill` and `requiredSkillsOf`. */
  private readonly skillRead?: (skill: number) => void;
  /** Called on each check of the group's requirements (#3024); absent outside `modelRequirementsUnmet`. */
  private readonly requirementsChecked?: (met: boolean) => void;
  /** The personnel with gains against a dilemma that requires some skills (#2973), or null when none has one. */
  private readonly dilemmaGains: ReadonlyArray<{ k: number; gains: PersonnelGain[] }> | null = null;
  /** The gains of `dilemmaGains` that hold against the dilemma faced, by personnel, or null with none: set for its play alone. */
  private facingBonus: ReadonlyArray<Profile | undefined> | null = null;
  /** The changes of the faced dilemma's requirements (#2400), or null with none: only the first dilemma's checks read them. */
  private readonly faceChanges: RequirementChange[] | null = null;
  /** Called on a skill of `faceChanges` the first dilemma reads outside its checks of branches (#2400). */
  private readonly requirementsUnread?: () => void;
  /** Set while the first dilemma of the play is played and `faceChanges` holds changes (#2400). */
  private facingFirst = false;
  /** Set once that play checks its requirements as branches (#2400): a skill read after it is no requirement read. */
  private branchChecked = false;
  /** The changes of who makes the faced dilemma's selections (#2435), or null with none: a fork takes none. */
  private readonly selectionChanges: ReadonlyArray<SelectionChange> | null = null;
  /** The personnel the player's cards left out of the faced dilemma's random selections (#2611), or null with none. */
  private readonly excluded: ReadonlyArray<number> | null = null;
  /** Set once the faced dilemma's selection made by exclusion and the bot's choice (#2690) is made: the change is spent. */
  private exclusionMade = false;
  /**
   * Set from the reveal of the first dilemma of the play until the next dilemma's (#2435): its own play, and the hooks
   * of its overcome, which act for it. A first dilemma revealed over the cost is not faced and never sets it.
   */
  private facingFirstTitle = false;
  /** Set while a check sums whole profiles, whose skill reads `passes` judges by its branches (#1761). */
  private summing = false;
  /** Buffers the requirement checks reuse, so a play allocates no array per check. */
  private readonly skillSums = new Array<number>(BOT_SKILLS.length).fill(0);
  private readonly attrSums = [0, 0, 0];

  constructor(context: PlayContext, notInStack = 0, from?: PlayState) {
    // A fork (#1555) is built by the constructor, not `Object.create`, so it shares the shape of every
    // other play: the forks of a fetch are a search's hottest path.
    if (from) {
      Object.assign(this, from);
      return;
    }
    this.attempt = context.attempt;
    const profiles = profilesOf(context.attempt);
    this.group = profiles.group;
    this.rand = context.rand;
    this.trace = context.trace;
    this.effects = context.effects;
    this.picks = context.picks;
    this.chooses = context.chooses;
    this.checks = context.checks;
    this.prevented = context.prevented;
    this.chosenBefore = context.chosenBefore?.length ? new Set(context.chosenBefore) : undefined;
    this.skillRead = context.skillRead;
    this.requirementsChecked = context.requirementsChecked;
    const dilemmaGains = this.group.flatMap((p, k) => (p.dilemmaGains?.length ? [{ k, gains: p.dilemmaGains }] : []));
    if (dilemmaGains.length) this.dilemmaGains = dilemmaGains;
    this.faceChanges = context.attempt.faceRequirementChanges?.length ? context.attempt.faceRequirementChanges : null;
    this.requirementsUnread = context.requirementsUnread;
    this.selectionChanges = context.attempt.faceSelectionChanges?.length ? context.attempt.faceSelectionChanges : null;
    this.excluded = context.attempt.faceExcluded?.length ? context.attempt.faceExcluded : null;
    this.reportModifiers = context.modifiers;
    this.alive = new Uint8Array(this.group.length).fill(1);
    this.present = new Uint8Array(this.group.length).fill(1);
    this.live = this.group.length;
    // The captives of the bot's brig follow the attempting personnel, out of the attempt (#3189).
    const attempting = context.attempt.personnel.length;
    if (this.group.length > attempting) {
      this.outside = new Uint8Array(this.group.length).fill(1, attempting);
      this.alive.fill(0, attempting);
      this.present.fill(0, attempting);
      this.live = attempting;
    }
    this.requirements = context.attempt.requirements;
    this.notInStack = notInStack;
    this.placed = placedOf(context.attempt);
    this.spent = context.attempt.revealedCost ?? 0;
    this.printedProfiles = profiles.printed;
    this.attributeMeets = profiles.meets;
    this.immunities = profiles.immunities;
    const partnered = context.attempt.livePartners?.length ? context.attempt.livePartners : null;
    this.partnered = partnered;
    if (!partnered) {
      this.requirementProfiles = profiles.requirement;
    } else {
      // The working profiles of the personnel with partner gains, copied once per play. Every other index
      // reads the attempt's own profiles.
      this.group = this.group.slice();
      this.requirementProfiles = profiles.requirement.slice();
      for (const { personnel: k } of partnered) {
        const p = this.group[k];
        this.group[k] = { ...p, attrs: [...p.attrs] as [number, number, number], skills: p.skills.slice() };
        const r = this.requirementProfiles[k];
        this.requirementProfiles[k] = { attrs: [...r.attrs] as [number, number, number], skills: r.skills.slice() };
      }
      this.dirty = true;
    }
    this.result = {
      fail: false,
      stopped: 0,
      killed: 0,
      heldInCore: 0,
      moved: 0,
      brig: 0,
      commanded: 0,
      returned: 0,
      shipLost: 0,
      labels: [],
    };
    this.applyModifiers(context.attempt.modifiers);
  }

  /** Start from what earlier dilemmas of the attempt changed (#1597). */
  private applyModifiers(m: PlayModifiers | undefined) {
    if (!m) return;
    if (m.abilitiesOff) this.abilitiesOff = true;
    for (const i of m.blockedSkills ?? []) this.blockedSkills.add(i);
    if (m.firstSkillOff) this.firstSkillOff = true;
    if (m.attrBonus) this.attrBonus = m.attrBonus;
    if (m.stopsSkillUsers) this.stopsSkillUsers = m.stopsSkillUsers;
    if (m.requirements) this.requirements = m.requirements;
    const losses = (m.attrLoss ?? []).filter(({ k, loss }) => loss > 0 && k >= 0 && k < this.group.length);
    if (losses.length) {
      this.attrLoss = new Int16Array(this.group.length);
      for (const { k, loss } of losses) this.attrLoss[k] = loss;
    }
  }

  /** The modifiers as they stand (#1597): what lasts for the rest of the attempt. */
  modifiersNow(): PlayModifiers {
    const m: PlayModifiers = {};
    if (this.abilitiesOff) m.abilitiesOff = true;
    if (this.blockedSkills.size) m.blockedSkills = Array.from(this.blockedSkills).sort((a, b) => a - b);
    if (this.firstSkillOff) m.firstSkillOff = true;
    if (this.attrBonus) m.attrBonus = this.attrBonus;
    if (this.stopsSkillUsers) m.stopsSkillUsers = this.stopsSkillUsers;
    if (this.requirements !== this.attempt.requirements) m.requirements = this.requirements;
    const losses: { k: number; loss: number }[] = [];
    if (this.attrLoss) this.attrLoss.forEach((loss, k) => loss > 0 && losses.push({ k, loss }));
    if (losses.length) m.attrLoss = losses;
    return m;
  }

  name(k: number) {
    return this.group[k].name;
  }

  /** The unstopped personnel, in group order. */
  unstopped(): number[] {
    const out: number[] = [];
    for (let k = 0; k < this.group.length; k++) if (this.alive[k]) out.push(k);
    return out;
  }

  /** The level of skill `i` of personnel `k` while facing a dilemma. */
  skill(k: number, i: number): number {
    if (this.skillRead && !this.summing) this.skillRead(i);
    // A skill of the faced dilemma's changed requirements read one personnel at a time, before any check of branches
    // (#2400): the model reads its requirements this way, and the change does not reach it.
    if (
      this.facingFirst &&
      !this.summing &&
      !this.branchChecked &&
      this.faceChanges!.some((c) => ('skill' in c && c.skill === i) || ('subtractSkill' in c && c.subtractSkill === i))
    )
      this.requirementsUnread?.();
    if (this.blockedSkills.has(i)) return 0;
    const p = this.group[k];
    if (p.cost <= this.skillsOffCostAtMost) return 0;
    const bonus = this.facingBonus && !this.abilitiesOff ? this.facingBonus[k] : undefined;
    const level = (this.abilitiesOff ? p.printed : p).skills[i] + (bonus ? bonus.skills[i] : 0);
    // The first skill off removes its listed levels only: a level gained on the table is not listed (#1958).
    if (this.firstSkillOff && p.firstSkill === i) return Math.max(0, level - (p.firstSkillLevel ?? level));
    return level;
  }

  attr(k: number, a: Attr): number {
    // An attribute of the faced dilemma's changed requirements read one personnel at a time, or as a total outside a check
    // of branches, before any such check (#2609): Armus Roulette's "one of them has Cunning>7" does not meet the change.
    if (
      this.facingFirst &&
      !this.summing &&
      !this.branchChecked &&
      this.faceChanges!.some((c) => ('attributes' in c && c.attributes.includes(a)) || 'reduceAttributes' in c)
    )
      this.requirementsUnread?.();
    const p = this.group[k];
    const bonus = this.facingBonus ? this.facingBonus[k] : undefined;
    return (
      (this.abilitiesOff ? p.printed.attrs[a] : p.attrs[a] + this.attrBonus + (bonus ? bonus.attrs[a] : 0)) -
      (this.attrLoss ? this.attrLoss[k] : 0)
    );
  }

  /**
   * The attribute `a` of personnel `k` for a requirement one personnel meets alone, "a personnel who has **Integrity>6**":
   * its own, or a higher one a card lets it meet the requirement with (#3020).
   */
  attrAsRequired(k: number, a: Attr): number {
    return this.requirementMeeting(a, this.attr(k, a), [k]);
  }

  /**
   * What the personnel `pool` have to meet a requirement on `a` (#3020): `own`, their total of it, or a higher total an
   * unstopped personnel lets them use. A stopped one's text does not act, but its source need not be in `pool`: "While
   * this personnel is attempting a mission" asks only that he attempts.
   */
  private requirementMeeting(
    a: Attr,
    own: number,
    pool: number[],
    value: (k: number, a: number) => number = (k, by) => this.attr(k, by as Attr),
    without: number[] = [],
    mission = false,
  ): number {
    if (!this.attributeMeets || this.abilitiesOff) return own;
    const live = this.attributeMeets.filter((m) => this.alive[m.source] && !without.includes(m.source) && (mission || !m.missionOnly));
    return attributeMeeting(a, own, live, pool, value);
  }

  /** The summed `attrs` of `pool`, each as it meets a requirement on it (#3020). */
  private attrsMeeting(attrs: number[], pool: () => number[]): number[] {
    if (!this.attributeMeets || this.abilitiesOff) return attrs;
    const ks = pool();
    this.summing = true;
    const out = attrs.map((own, a) => this.requirementMeeting(a as Attr, own, ks));
    this.summing = false;
    return out;
  }

  hasSkill(k: number, ...skills: number[]): boolean {
    return skills.some((i) => this.skill(k, i) > 0);
  }

  /**
   * Do the unstopped personnel meet one branch, as a dilemma reads them? This is the dilemma's own check,
   * so the placed dilemmas change its requirements and `stopsSkillUsers` stops the personnel whose skills pass it.
   */
  has(branches: RequirementBranch[]): boolean {
    const skills = this.skillSums.fill(0);
    const attrs = this.attrSums.fill(0);
    for (let k = 0; k < this.group.length; k++) if (this.alive[k]) this.addProfile(k, skills, attrs, false);
    if (this.requirementsChecked) this.requirementsChecked(this.facingMeets(branches));
    return this.passes(branches, skills, attrs, () => this.unstopped());
  }

  /**
   * Would everyone who faces the dilemma meet one branch of the check (#3024)? It counts a personnel the play stopped or
   * killed before the check, since "requirements you cannot meet" is asked before the dilemma's first action, when nobody
   * is selected yet. It acts on no one.
   */
  private facingMeets(branches: RequirementBranch[]): boolean {
    const skills: number[] = new Array(BOT_SKILLS.length).fill(0);
    const attrs = [0, 0, 0];
    const facing = this.group.flatMap((_, k) => (this.outside?.[k] ? [] : [k]));
    for (const k of facing) this.addProfile(k, skills, attrs, false);
    return this.branchMetBy(branches, skills, attrs, () => facing) !== undefined;
  }

  /**
   * A dilemma's check of summed profiles: the `dilemma.revealed` hooks of the placed dilemmas change its
   * requirements, and `stopsSkillUsers` stops the personnel of `pool` who pass it.
   */
  private passes(branches: RequirementBranch[], skills: number[], attrs: number[], pool: () => number[]): boolean {
    if (this.skillRead) this.branchSkillsRead(branches);
    const passed = this.branchMetBy(branches, skills, attrs, pool);
    if (passed && this.stopsSkillUsers)
      this.remove(this.skillUsers(passed, pool()), 'stopped', 'stop', 'stops', this.stopsSkillUsers, false, true);
    return passed !== undefined;
  }

  /** The branch the sums meet, once the placed dilemmas and the player changed the requirements; it acts on no one. */
  private branchMetBy(
    branches: RequirementBranch[],
    skills: number[],
    attrs: number[],
    pool: () => number[],
  ): RequirementBranch | undefined {
    let checked = branches;
    for (const [model, copies] of this.placed) {
      const change = model.placed?.['dilemma.revealed'];
      if (change) checked = change(checked, copies);
    }
    checked = this.facedRequirements(checked);
    attrs = this.attrsMeeting(attrs, pool);
    return this.oneSkillEach()
      ? metBranchCovered(checked, attrs, pool(), (k, i) => this.skill(k, i), ONE_SKILL_EACH)
      : metBranch(checked, skills, attrs);
  }

  /** Each skill a branch of a check names, to `skillRead`: the skills the dilemma requires (#1761, #2973). */
  private branchSkillsRead(branches: RequirementBranch[]) {
    for (const b of branches) b.skills.forEach((n, i) => n > 0 && this.skillRead!(i));
  }

  /**
   * The gains of `dilemmaGains` against `model` (#2973), by personnel, or null when none holds: a gain whose skills one of
   * the skills `model` requires names (`requiredSkillsOf`).
   */
  private facingBonusOf(model: DilemmaModel): Array<Profile | undefined> | null {
    const required = requiredSkillsOf(model, this.attempt);
    let out: Array<Profile | undefined> | null = null;
    for (const { k, gains } of this.dilemmaGains!) {
      for (const gain of gains) {
        if (!gain.dilemmaRequires!.some((i) => required.has(i))) continue;
        out ??= new Array(this.group.length).fill(undefined);
        const bonus = (out[k] ??= { skills: new Array(BOT_SKILLS.length).fill(0), attrs: [0, 0, 0] });
        gain.skills.forEach((n, i) => (bonus.skills[i] += n));
        gain.attrs.forEach((n, a) => (bonus.attrs[a] += n));
      }
    }
    return out;
  }

  /** The player's changes of the faced dilemma's requirements (#2400), on its own checks only. */
  private facedRequirements(branches: RequirementBranch[]): RequirementBranch[] {
    if (!this.facingFirst) return branches;
    this.branchChecked = true;
    return changedRequirements(branches, this.faceChanges!);
  }

  /**
   * Does personnel `k` alone meet one branch of a dilemma's "who has" filter (#2414), such as Command Decisions'
   * "Choose a personnel who has **Leadership** or **Officer**"? The bold skills are requirements (Rulebook v4, Glossary ›
   * dilemmas, p. 17), so the player's changes of the faced dilemma's requirements apply. Unlike `has`, it is not run
   * through `passes`: a filter tried on each candidate is not a check met by the group, so Overwhelmed's stop of the
   * skill users and the placed dilemmas' `dilemma.revealed` hooks (Pattern Loss) do not apply, and the skill levels are
   * those `skill` gives.
   */
  meetsAlone(branches: RequirementBranch[], k: number): boolean {
    if (this.skillRead) this.branchSkillsRead(branches);
    const skills = this.skillSums.fill(0);
    const attrs = this.attrSums.fill(0);
    this.addProfile(k, skills, attrs, false);
    return meets(
      this.facedRequirements(branches),
      skills,
      this.attrsMeeting(attrs, () => [k]),
    );
  }

  /** The copies of `model` placed on the attempted mission (#2102): those there before the attempt, and those this stack placed. */
  placedCopies(model: DilemmaModel): number {
    return this.placed.get(model) ?? 0;
  }

  /** `model` goes onto the attempted mission (#2102): its hooks act from the next dilemma on. */
  private place(model: DilemmaModel) {
    const placed = new Map(this.placed);
    placed.set(model, (placed.get(model) ?? 0) + 1);
    this.placed = placed;
  }

  /**
   * Whether a dilemma placed on the attempted mission limits each personnel to one skill (#2263, `oneSkillEach`):
   * Urgency's "Each personnel may use no more than one skill during each dilemma he or she faces. Each personnel may
   * use no more than one skill to meet a mission's requirements." It holds from the dilemma after it is placed on.
   */
  private oneSkillEach(): boolean {
    for (const model of this.placed.keys()) if (model.oneSkillEach) return true;
    return false;
  }

  /** The fewest personnel of `pool`, chosen greedily, whose skills cover the skills of `branch`: the cover of #2262. */
  skillUsers(branch: RequirementBranch, pool: number[] = this.unstopped()): number[] {
    return coverOf(branch, pool, (k, i) => this.skill(k, i), this.oneSkillEach() ? ONE_SKILL_EACH : {}).map((u) => u.k);
  }

  /**
   * Do the personnel `ks` together meet one branch, as a dilemma reads them: "unless those personnel have
   * …". It is a dilemma's own check, as `has` is. With `printedSkills`, their skills are the printed ones, as while they "cannot gain skills".
   */
  hasAmong(branches: RequirementBranch[], ks: readonly number[], printedSkills = false): boolean {
    const skills = this.skillSums.fill(0);
    const attrs = this.attrSums.fill(0);
    for (const k of ks) this.addProfile(k, skills, attrs, printedSkills);
    return this.passes(branches, skills, attrs, () => ks.slice());
  }

  private addProfile(k: number, skills: number[], attrs: number[], printedSkills: boolean) {
    const printed = this.group[k].printed.skills;
    this.summing = true;
    for (let i = 0; i < skills.length; i++) skills[i] += printedSkills ? Math.min(printed[i], this.skill(k, i)) : this.skill(k, i);
    for (let a = 0; a < 3; a++) attrs[a] += this.attr(k, a as Attr);
    this.summing = false;
  }

  totalAttr(a: Attr): number {
    return this.unstopped().reduce((s, k) => s + this.attr(k, a), 0);
  }

  /**
   * The total that meets an attribute requirement of the dilemma on `a`: its own, or for the faced dilemma the total of
   * the attribute the player's changes meet it with (#2609). A model that compares a total with its own numbers
   * (Excalbian Drama's raised Integrity>30, Outmatched's Cunning>15) reads it in place of `totalAttr`; it counts as a
   * check of its requirements. A reduction of each attribute requirement (#2919, Sinaren) adds its amount to the total, as
   * the requirement less that amount would read it.
   */
  requirementTotal(a: Attr): number {
    let by = a;
    let reduced = 0;
    if (this.facingFirst) {
      this.branchChecked = true;
      for (const c of this.faceChanges!) {
        if ('attributes' in c && c.attributes.includes(by)) by = c.with as Attr;
        else if ('reduceAttributes' in c) reduced -= c.reduceAttributes;
      }
    }
    return this.requirementMeeting(by, this.totalAttr(by), this.unstopped()) + reduced;
  }

  /**
   * Settle the partner gains (#1357): each dilemma profile, or with `requirement` each requirement
   * profile, of a personnel with partner gains is its base plus each gain whose partners in `present`
   * number at least its count. A requirement profile takes only the `'attempting'` gains.
   */
  private settle(requirement: boolean, present: ArrayLike<number>) {
    for (const { personnel: k, base, baseRequirement, gains } of this.partnered!) {
      const from = requirement ? baseRequirement : base;
      const to = requirement ? this.requirementProfiles[k] : this.group[k];
      for (let i = 0; i < from.skills.length; i++) to.skills[i] = from.skills[i];
      for (let a = 0; a < 3; a++) to.attrs[a] = from.attrs[a];
      let noSkills = false;
      for (const gain of gains) {
        if (requirement && !gain.attempting) continue;
        if (!partnersPresent(gain, present) || (gain.afterOvercome ?? 0) > this.overcomeCount) continue;
        // A lost level (#2837) takes one the personnel has.
        for (let i = 0; i < gain.skills.length; i++) to.skills[i] = Math.max(0, to.skills[i] + gain.skills[i]);
        for (let a = 0; a < 3; a++) to.attrs[a] += gain.attrs[a];
        if (gain.adds) to.attrs[gain.adds.to] += to.attrs[gain.adds.from];
        noSkills ||= !!gain.noSkills;
      }
      if (noSkills) to.skills.fill(0);
    }
  }

  /** Before a dilemma: settle the dilemma profiles against the unstopped personnel, when one left since. */
  settleBeforeDilemma() {
    if (!this.partnered || !this.dirty) return;
    this.settle(false, this.alive);
    this.dirty = false;
  }

  /** Would the unstopped personnel, less `without`, meet the mission requirements? */
  meetsWithout(without: number[] = []): boolean {
    if (this.partnered) {
      const present = this.alive.slice();
      for (const k of without) present[k] = 0;
      this.settle(true, present);
    }
    // The profiles the check after the last dilemma reads: the printed ones once abilities are off.
    const profiles = this.abilitiesOff ? this.printedProfiles : this.requirementProfiles;
    const skills = this.skillSums.fill(0);
    let attrs = this.attrSums.fill(0);
    const limited = this.oneSkillEach();
    const pool: number[] = [];
    const requirementAttr = (k: number, a: number) =>
      profiles[k].attrs[a] + (this.abilitiesOff ? 0 : this.attrBonus) - (this.attrLoss ? this.attrLoss[k] : 0);
    for (let k = 0; k < profiles.length; k++) {
      if (!this.alive[k] || without.includes(k)) continue;
      if (limited) pool.push(k);
      const p = profiles[k];
      for (let i = 0; i < skills.length; i++) skills[i] += p.skills[i];
      const first = this.group[k].firstSkill;
      // Its listed levels only, as `skill` reads them (#1958).
      if (this.firstSkillOff && first !== undefined)
        skills[first] -= Math.min(p.skills[first], this.group[k].firstSkillLevel ?? p.skills[first]);
      for (let a = 0; a < 3; a++) attrs[a] += requirementAttr(k, a);
    }
    if (this.attributeMeets && !this.abilitiesOff) {
      const left = this.unstopped().filter((k) => !without.includes(k));
      attrs = attrs.map((own, a) => this.requirementMeeting(a as Attr, own, left, requirementAttr, without, true));
    }
    if (!limited) return meets(this.requirements, skills, attrs);
    // Under Urgency's limit (#2263) the summed skills overstate the pool: each personnel provides one level of one skill.
    const level = (k: number, i: number) => {
      const p = profiles[k];
      const first = this.group[k].firstSkill;
      return this.firstSkillOff && first === i
        ? p.skills[i] - Math.min(p.skills[i], this.group[k].firstSkillLevel ?? p.skills[i])
        : p.skills[i];
    };
    return metBranchCovered(this.requirements, attrs, pool, level, ONE_SKILL_EACH) !== undefined;
  }

  /**
   * Up to `count` different unstopped personnel, in a random order, from `pool` or the whole group. With
   * the recorder on, it records the selection (#1588); `order` marks a selection of the whole pool whose
   * order the play reads, `until` ends that order after the first personnel with whom it holds (#3116), and `why` a selection that is not the dilemma's own (Chula: The Game). While the
   * first dilemma of the stack is faced, `picks`, when set, decides the selection in place of the roll. `botChoice` marks
   * the opponent's choice made random (#2524), so `picks` can tell it from a select the play made before the change.
   */
  select(
    count: number,
    pool: number[] = this.unstopped(),
    { order, until, why, botChoice }: { order?: boolean; until?: (selected: number[]) => boolean; why?: string; botChoice?: true } = {},
  ): number[] {
    // The personnel excluded from the faced dilemma's random selections (#2611) are not eligible for its own.
    if (!why && this.excluded && this.selectionChanged('excludeChosen')) pool = pool.filter((k) => !this.excluded!.includes(k));
    // The player's choice in place of the roll (#2435), over the same pool and count. A random order stays a roll: its
    // use depends on the order, which no row selection gives, so `pileResolveOf` gives no Resolve.
    if (!why && !order && this.selectionChanged('randomIsPlayerChoice')) return this.chooseFor(pool.slice(), count);
    const take = Math.min(count, pool.length);
    // The next random selection made by exclusion, then the bot's choice of the rest (#2690, Lying in Wait). It still
    // takes its place in the kept roll, unread, so the later selects keep their picks.
    if (!why && !order && !this.exclusionMade && this.selectionChanged('excludeThenBotChooses')) {
      this.exclusionMade = true;
      if (this.picks && this.faced.length === 1) this.picks(take, pool.slice());
      const out = this.excludeFor(pool.slice());
      return this.botChoice(
        pool.filter((k) => !out.includes(k)),
        count,
      );
    }
    let picked: number[];
    if (this.picks && !why && this.faced.length === 1) {
      picked = this.picks(take, pool.slice(), botChoice).slice(0, take);
    } else {
      const out = pool.slice();
      for (let i = 0; i < take; i++) {
        const j = i + Math.floor(this.rand() * (out.length - i));
        [out[i], out[j]] = [out[j], out[i]];
      }
      picked = out.slice(0, take);
    }
    // Fewer than the pool is a selection the reveal kept, which already ended: it stands as it was made, also after a
    // swap of one of its personnel (#1847).
    if (until && picked.length === pool.length) {
      const end = picked.findIndex((_, i) => until(picked.slice(0, i + 1)));
      if (end !== -1) picked = picked.slice(0, end + 1);
    }
    if (this.effects)
      this.record({ op: 'select', count, pool: pool.slice(), ks: picked.slice(), ...(order ? { order: true as const } : {}) }, why);
    return picked;
  }

  /** A roll of the random function outside `select` (#1588): the recorder notes it, since its result decides the effect. */
  roll(): number {
    if (this.effects) this.record({ op: 'roll' });
    return this.rand();
  }

  /**
   * A test of the selected `ks` (#1628): the recorder notes which of them meet `text`, so the Resolve can
   * name the check. `subject`: a test of them together, such as "the selected personnel".
   *
   * It returns the outcome the play goes on with, and every model branches on it, not on its own `met`
   * (#2059): while the first dilemma is faced, `checks` may give the outcome a Resolve already applied,
   * so a skill gained since leaves an applied check as it was, and counts only for a later one.
   */
  check(ks: number[], met: boolean[], text: string, subject?: string): boolean[] {
    const pinned = this.checks && this.faced.length === 1 ? this.checks(ks.slice()) : undefined;
    const outcome = pinned && pinned.length === ks.length ? pinned : met;
    if (this.effects) this.record({ op: 'check', ks: ks.slice(), met: outcome.slice(), text, ...(subject ? { subject } : {}) });
    return outcome;
  }

  /** A `check` of `ks` together (#1628), whose one result `met` is each one's: it returns the outcome the play goes on with. */
  checkTogether(ks: number[], met: boolean, text: string, subject: string): boolean {
    const outcome = this.check(
      ks,
      ks.map(() => met),
      text,
      subject,
    );
    return ks.length ? outcome.every(Boolean) : met;
  }

  /** A choice the player makes in the play's place (#1588): the recorder notes it, since the table cannot make it. */
  playerChoice() {
    if (this.effects) this.record({ op: 'playerChooses' });
  }

  /** Record an effect under the dilemma being faced, when the recorder is on. */
  private record(effect: Untitled<PlayEffect>, why?: string) {
    this.effects?.({
      title: this.current,
      ...(why ? { why } : {}),
      ...(this.overcoming ? { afterOvercome: true as const } : {}),
      ...(this.hooking ? { hook: true as const } : {}),
      ...effect,
    } as PlayEffect);
  }

  private remove(
    ks: number[],
    what: keyof Omit<PileResult, 'fail' | 'labels' | 'backToPile' | 'notUnder' | 'fetchedNothing'>,
    op: PersonnelOp,
    verb: string,
    why?: string,
    quiet = false,
    modifier = false,
  ): boolean {
    const done: number[] = [];
    // A prevented personnel (#2076) stays as it is, in the first dilemma's own play only.
    const untouched: number[] = [];
    // A personnel that cannot be stopped (#2167) stays as it is in every play, the forks too: "When a card is selected
    // to perform an action and that card cannot perform that action, that action is ignored" (Execute Orders ›
    // Facing Dilemmas, p. 11).
    const immune: number[] = [];
    // Read before the first of `ks` leaves (#2824): one action takes them at once, so each is present with the others.
    const protectedKs = new Set(op === 'stop' || op === 'kill' ? ks.filter((k) => this.immuneTo(op, k)) : []);
    const prevented = this.prevented && !why && this.faced.length === 1 ? this.prevented : undefined;
    for (const k of ks) {
      if (!this.alive[k]) continue;
      if (protectedKs.has(k)) {
        immune.push(k);
        this.chosenBefore?.delete(k);
        continue;
      }
      if (prevented?.(op, k)) {
        untouched.push(k);
        continue;
      }
      this.alive[k] = 0;
      if (what !== 'stopped') this.present[k] = 0;
      this.live--;
      this.result[what]++;
      this.dirty = true;
      done.push(k);
      if (op === 'takeCommand') this.commandTaken.push(k);
      if (op === 'kill') this.facedKilled.push(k);
      else if (op === 'stop') this.facedStopped.push(k);
    }
    // A prevented action keeps its record, so the Resolve's list of actions keeps its place (#2076).
    if ((done.length || untouched.length || immune.length) && this.effects) {
      this.record(
        {
          op,
          ks: done,
          ...(untouched.length ? { prevented: untouched } : {}),
          ...(immune.length ? { cannotBeStopped: immune } : {}),
          ...(modifier ? { modifier: true as const } : {}),
        },
        why,
      );
    }
    if (done.length && !quiet) this.trace?.(`  ${why ? `${why}: ` : ''}${verb} ${done.map((k) => this.name(k)).join(', ')}`);
    if (immune.length && !quiet)
      this.trace?.(`  ${immune.map((k) => this.name(k)).join(', ')} cannot be ${op === 'kill' ? 'killed' : 'stopped'}`);
    // "If the first effect is not performed completely, you must perform the second" (p. 12): an ignored stop, as a
    // prevented one, is not performed.
    return !untouched.length && !immune.length;
  }

  /**
   * The personnel of `ks` (the unstopped ones by default) that a player or the bot can choose to be stopped (#2167):
   * "When a card has a player choose a card to perform an action, if that card cannot perform that action, that card
   * cannot be chosen" (Execute Orders › Facing Dilemmas, p. 11). A personnel the player chose before a response made him
   * or her unable to be stopped (#2869, George Primmin naming himself) stays chosen: that stop is ignored, and so not
   * performed, "you have not completely performed the first effect" (p. 12).
   */
  stoppable(ks: number[] = this.unstopped()): number[] {
    const before = this.faced.length === 1 ? this.chosenBefore : undefined;
    return ks.filter((k) => this.alive[k] && (!this.immuneTo('stop', k) || before?.has(k)));
  }

  /**
   * Whether the personnel `k` cannot be stopped, or killed, by the dilemma faced: always (#2167, #2869), or while one of its
   * protections holds (#2824) for that dilemma and beside the unstopped personnel ("a stopped personnel is not present",
   * `docs/ubiquitous-language.md`).
   */
  private immuneTo(op: 'stop' | 'kill', k: number): boolean {
    const p = this.group[k];
    if (op === 'stop' ? p.cannotBeStopped : p.cannotBeKilled) return true;
    if (!this.immunities || this.abilitiesOff) return false;
    return this.immunities[k].some(({ immunity: { when, ...forbids }, present }) => {
      if (!forbids[op]) return false;
      const consume = !!this.attempt.table.consumeTitles?.includes(this.current);
      if (!facedPasses(when, { title: this.current, cost: this.facedCost, consume }, p.named)) return false;
      if (when.requiresNoSkill && requiredSkillsOf(modelOf(this.current)!, this.attempt).size) return false;
      return !present || present.some((c) => partnersPresent(c, this.alive));
    });
  }

  /**
   * Stop `ks`. `why`, when given, leads the trace line: "selects …, highest Cunning 6: stops …". `quiet`
   * leaves the line out, for a caller that traces its own.
   */
  stop(ks: number[], why?: string, quiet = false): boolean {
    return this.remove(ks, 'stopped', 'stop', 'stops', why, quiet);
  }
  stopAll() {
    this.stop(this.unstopped());
  }
  kill(ks: number[]): boolean {
    return this.remove(ks, 'killed', 'kill', 'kills');
  }
  /** Remove `ks` from the game (#1579): it counts as a kill in `PileResult`, and records `remove`. */
  removeFromGame(ks: number[]) {
    this.remove(ks, 'killed', 'remove', 'removes from the game');
  }
  brig(ks: number[]): boolean {
    return this.remove(ks, 'brig', 'brig', "places in the bot's brig");
  }
  /**
   * Take command of `ks` (#2450): they leave the attempt for the bot's commanded cards, and the player stays their owner
   * (Play and Draw Cards › Important Game Terms, p. 9). One action, as a brig is (Execute Orders › Facing Dilemmas,
   * p. 11).
   */
  takeCommand(ks: number[]): boolean {
    return this.remove(ks, 'commanded', 'takeCommand', 'takes command of');
  }
  holdInCore(ks: number[]) {
    this.remove(ks, 'heldInCore', 'holdInCore', 'holds in the core');
  }
  move(ks: number[]) {
    this.remove(ks, 'moved', 'move', 'moves off the attempt');
  }
  returnToHand(ks: number[], why?: string, quiet = false) {
    this.remove(ks, 'returned', 'returnToHand', 'returns to the hand', why, quiet);
  }
  /** The captives of the bot's brig still out of the attempt (#3189), as indexes of the group, in brig order. */
  captives(): number[] {
    const out: number[] = [];
    const from = this.attempt.personnel.length;
    const to = from + (this.attempt.botBrig?.length ?? 0);
    if (this.outside) for (let k = from; k < to; k++) if (this.outside[k]) out.push(k);
    return out;
  }

  /**
   * Alice in Wonderland (#3310): "You may exchange them with an equal number of your personnel aboard your ship at this
   * mission whose total cost is less than or equal to the total cost of the selected personnel." The player may exchange
   * the unstopped ones of `selected` for as many personnel aboard one ship (`PileAttempt.aboardShips`) whose total cost
   * is no higher: those leave the attempt and go aboard, unstopped, and these join it, "The new personnel joins the
   * mission attempt in progress" (Rulebook v4, Glossary › exchange). Only the player's own choice (`chooses`, while the
   * first dilemma is faced) exchanges: with none, as in the search and the label, the play declines. With a legal
   * exchange possible, it records an optional `playerChooses` over the personnel who can be part of one, and `refused`
   * when the chosen ones make none. Returns whether it exchanged.
   */
  exchange(selected: number[]): boolean {
    const out = selected.filter((k) => this.alive[k]);
    const n = out.length;
    const ships = this.attempt.aboardShips ?? [];
    if (!n || !ships.length || !this.outside) return false;
    const cost = (k: number) => this.group[k].cost;
    const total = out.reduce((sum, k) => sum + cost(k), 0);
    // Each personnel still aboard who is part of a legal exchange: with the n - 1 cheapest others aboard its ship.
    const aboard = ships.map((_, ship) =>
      this.group.flatMap((_, k) => (this.outside![k] && aboardShipOf(this.attempt, k) === ship ? [k] : [])),
    );
    const pool = aboard.flatMap((ks) =>
      ks.length < n
        ? []
        : ks.filter((k) => {
            const others = ks
              .filter((j) => j !== k)
              .map(cost)
              .sort((a, b) => a - b);
            return others.slice(0, n - 1).reduce((sum, c) => sum + c, cost(k)) <= total;
          }),
    );
    if (!pool.length) return false;
    const chosen: number[] = [];
    if (this.chooses && this.faced.length === 1)
      for (const k of this.chooses(n, pool.slice(), true)) if (pool.includes(k) && !chosen.includes(k)) chosen.push(k);
    const shipOf = (k: number) => aboardShipOf(this.attempt, k);
    const refused = !chosen.length
      ? undefined
      : chosen.length !== n
        ? `select ${n} personnel to exchange`
        : chosen.some((k) => shipOf(k) !== shipOf(chosen[0]))
          ? 'the personnel to exchange must be aboard one ship'
          : chosen.reduce((sum, k) => sum + cost(k), 0) > total
            ? `the total cost of the personnel to exchange must be ${total} or less`
            : undefined;
    if (this.effects)
      this.record({ op: 'playerChooses', count: n, pool, ks: chosen.slice(), optional: true, ...(refused ? { refused } : {}) });
    if (!chosen.length || refused) return false;
    const ship = shipOf(chosen[0]);
    for (const k of out) {
      this.alive[k] = 0;
      this.present[k] = 0;
      this.outside[k] = 1;
      this.live--;
    }
    for (const k of chosen) {
      this.outside[k] = 0;
      this.alive[k] = 1;
      this.present[k] = 1;
      this.live++;
    }
    this.dirty = true;
    if (this.effects) {
      this.record({ op: 'aboard', ks: out, ship });
      this.record({ op: 'joinFromShip', ks: chosen.slice(), ship });
    }
    this.trace?.(
      `  exchanges ${out.map((k) => this.name(k)).join(', ')} for ${chosen.map((k) => this.name(k)).join(', ')} aboard ${ships[ship].name}`,
    );
    return true;
  }

  /**
   * Free the captive `k` into the attempt (#3189, Inequitable Exchange's "he or she joins this mission attempt"): from
   * this action on it is an unstopped personnel of the group, whom every later check and dilemma of the play reads.
   */
  join(k: number) {
    if (!this.outside?.[k]) return;
    this.outside[k] = 0;
    this.alive[k] = 1;
    this.present[k] = 1;
    this.live++;
    this.dirty = true;
    if (this.effects) this.record({ op: 'join', ks: [k] });
    this.trace?.(`  frees ${this.name(k)} from the bot's brig into the attempt`);
  }

  /** Put `ks` on top of their owner's draw deck (#1846, Jailbreak): it counts as a kill in `PileResult`. */
  topOfDeck(ks: number[]) {
    this.remove(ks, 'killed', 'topOfDeck', "places on top of its owner's draw deck");
  }
  /**
   * The ship leaves with every personnel aboard, stopped or not: at a space mission, the whole attempting
   * group. `what` is the count it fills: `'moved'` for a ship sent to another mission (Artificial Wormhole).
   */
  loseShip(what: 'shipLost' | 'moved' = 'shipLost') {
    const aboard: number[] = [];
    for (let k = 0; k < this.group.length; k++) {
      if (!this.present[k]) continue;
      aboard.push(k);
      this.present[k] = 0;
      if (this.alive[k]) {
        this.alive[k] = 0;
        this.live--;
        this.dirty = true;
      }
    }
    this.result[what] += aboard.length;
    if (aboard.length && this.effects) this.record({ op: 'loseShip', ks: aboard, count: what });
    if (aboard.length)
      this.trace?.(
        `  the ship ${what === 'moved' ? 'moves to another mission' : 'leaves'} with ${aboard.map((k) => this.name(k)).join(', ')}`,
      );
  }

  /** The dilemma being faced returns to the bot's dilemma pile, so it does not go beneath the mission (#1518). */
  returnsToPile() {
    this.result.backToPile = (this.result.backToPile ?? 0) + 1;
    this.record({ op: 'returnsToPile' });
    this.trace?.(`  ${this.current} returns to the dilemma pile`);
  }

  /**
   * The dilemma being faced goes to `where` and not beneath the mission, because its effect fired (#1534): to the
   * placement `to` (#2191), or the core when absent.
   */
  notPlacedUnder(where: string, to?: DilemmaPlacement) {
    this.result.notUnder = (this.result.notUnder ?? 0) + 1;
    this.record({ op: 'notPlacedUnder', where, ...(to ? { to } : {}) });
    this.trace?.(`  ${this.current} goes ${where}, not beneath the mission`);
    // On the attempting ship, the group aboard faces the next dilemmas with it (#2187): its hooks act from then on.
    const model = to === 'placedOnShip' && this.attempt.ship ? modelOf(this.current) : undefined;
    if (model?.placed) this.place(model);
  }

  /** The rest of the stack is not faced, and returns to the dilemma pile (Lack of Preparation). */
  endStack() {
    this.stackEnded = true;
    this.record({ op: 'endStack' });
    this.trace?.('  the rest of the stack returns to the dilemma pile');
  }

  /**
   * A copy of this play that a dilemma can play ahead, to see what it would do: its personnel, flags and
   * result are its own, and it draws from the same random function. It writes no trace and records no effect.
   */
  fork(): PlayState {
    const f = new PlayState(FORK_CONTEXT, 0, this);
    const own = f as unknown as Record<string, unknown>;
    own.alive = this.alive.slice();
    own.present = this.present.slice();
    if (this.outside) own.outside = this.outside.slice();
    own.result = { ...this.result, labels: this.result.labels.slice() };
    own.blockedSkills = new Set(this.blockedSkills);
    own.faced = this.faced.slice();
    own.facedKilled = this.facedKilled.slice();
    own.facedStopped = this.facedStopped.slice();
    own.commandTaken = this.commandTaken.slice();
    own.onTop = [];
    own.queue = this.queue.slice();
    own.trace = undefined;
    own.effects = undefined;
    own.picks = undefined;
    own.chooses = undefined;
    own.checks = undefined;
    own.prevented = undefined;
    own.chosenBefore = undefined;
    own.reportModifiers = undefined;
    own.selectionChanges = null;
    if (this.attrLoss) f.attrLoss = this.attrLoss.slice();
    // `settle` writes the profiles of the personnel with partner gains, so the copy needs its own.
    if (this.partnered) {
      own.group = this.group.map((p) => ({ ...p, attrs: [...p.attrs] as [number, number, number], skills: p.skills.slice() }));
      own.requirementProfiles = this.requirementProfiles.map((r) => ({
        attrs: [...r.attrs] as [number, number, number],
        skills: r.skills.slice(),
      }));
    }
    return f;
  }

  /** The cost the bot may still spend before the next reveal (#1555): Infinity when the attempt has no spend. */
  get costLeft(): number {
    return this.budget - this.spent;
  }

  /**
   * Reveal `model` against the cost (#1555): the running cost takes it, a fetched title adds its extra
   * budget, and the result says whether the cost went over the budget, so the dilemma is overcome.
   */
  private reveal(model: DilemmaModel, fetched: boolean): boolean {
    if (this.overBudget) return true;
    const step = revealCostOf(this.attempt, model, this.discount);
    if (fetched) this.budget += model.extraBudget ?? 0;
    this.spent += step.cost;
    this.facedCost = step.cost;
    this.discount = step.discount;
    if (this.spent > this.budget) this.overBudget = true;
    return this.overBudget;
  }

  /** A fetching dilemma that is not faced fetches nothing too (#1555): the bot played it for nothing. */
  private unfaced(model: DilemmaModel) {
    if (model.family === 'adds-dilemma') this.result.fetchedNothing = (this.result.fetchedNothing ?? 0) + 1;
  }

  /**
   * `model` is overcome (#2087, Glossary › attempting missions, 4.a, p. 16): the placed dilemmas act, in the order
   * they were placed, with what it killed and stopped. A dilemma overcome with no face (over the cost, or with no
   * one left, p. 12) killed and stopped no one.
   */
  private overcome(model: DilemmaModel, killed: number[] = [], stopped: number[] = []) {
    this.overcoming = true;
    for (const [placed, copies] of this.placed) placed.placed?.['dilemma.overcome']?.(this, { dilemma: model, killed, stopped }, copies);
    this.overcoming = false;
    this.overcomeCount++;
    this.dirty = true;
  }

  /**
   * Face the rest of the stack, `queue`, one dilemma at a time (#1555): a fork runs it to the end to play a
   * fetch ahead. When every personnel is stopped, or a dilemma ends the stack, the rest is not faced; a
   * dilemma revealed over the cost the bot may spend, and every one after it, is overcome.
   */
  faceRest() {
    while (this.queue.length) {
      const model = this.queue.shift()!;
      this.facingFirstTitle = false;
      const first = !this.pastFirst;
      this.pastFirst = true;
      const fetched = this.fetchedFront > 0;
      if (fetched) this.fetchedFront--;
      if (this.stackEnded) {
        this.trace?.(`${model.title}: not faced, it returns to the dilemma pile`);
        this.unfaced(model);
        continue;
      }
      if (this.reveal(model, fetched)) {
        this.trace?.(`${model.title}: overcome, over the cost the bot may spend`);
        if (first) this.effects?.({ title: model.title, op: 'overcome' });
        this.unfaced(model);
        this.overcome(model);
        continue;
      }
      this.current = model.title;
      this.faced.push(model.title);
      this.facingFirstTitle = first;
      // A title a card named at the mission returns to the dilemma pile when revealed, with no effect (#1789,
      // `returnedHere`): its cost is spent.
      if (this.attempt.table.returnedHere?.includes(model.title)) {
        this.trace?.(`${model.title}: named at the mission, it returns to the dilemma pile`);
        this.returnsToPile();
        continue;
      }
      if (this.live === 0) {
        this.trace?.(`${model.title}: not faced, every personnel is stopped`);
        this.unfaced(model);
        this.overcome(model);
        continue;
      }
      this.trace?.(`${model.title}:`);
      // The placed dilemmas act before it is faced (#2102), in the order they were placed: step 3.g, after the cost
      // check. The table applied them already for the first dilemma of its play when `hooksDone` is set (#2185).
      if (!(first && this.attempt.hooksDone)) {
        this.hooking = true;
        for (const [placed, copies] of this.placed) placed.placed?.['dilemma.aboutToFace']?.(this, model, copies);
        this.hooking = false;
      }
      if (this.live === 0) {
        this.overcome(model);
        continue;
      }
      // A dilemma placed on the mission once faced counts there from its own play on.
      if (model.placement === 'placedOn') this.place(model);
      this.settleBeforeDilemma();
      this.facedKilled = [];
      this.facedStopped = [];
      const notUnder = (this.result.notUnder ?? 0) + (this.result.backToPile ?? 0);
      // The faced dilemma's changed requirements (#2400) are those of the first dilemma of the play alone.
      this.facingFirst = first && this.faceChanges !== null;
      this.branchChecked = false;
      // A gain "while facing a dilemma that requires …" (#2973) holds for this dilemma's own play alone.
      this.facingBonus = this.dilemmaGains && this.facingBonusOf(model);
      model.play(this);
      this.facingBonus = null;
      this.facingFirst = false;
      // Beneath the mission once its play is done, unless it went elsewhere or ended the stack (#2087).
      if (model.goesUnder && !this.stackEnded && (this.result.notUnder ?? 0) + (this.result.backToPile ?? 0) === notUnder) {
        this.overcome(model, this.facedKilled.slice(), this.facedStopped.slice());
      }
      // What the first dilemma left lasts for the rest of the attempt (#1597).
      if (first) this.reportModifiers?.(this.modifiersNow());
      // A dilemma placed on top of the stack is faced next (#1518).
      if (this.onTop.length) {
        this.fetchedFront += this.onTop.length;
        this.queue.unshift(...this.onTop.splice(0));
      }
    }
  }

  /**
   * Put on top of the rest of the stack the one of `candidates` that does the attempt most harm (#1518,
   * #1555). Each is played ahead from here, with the rest of the stack after it and the cost rule
   * applied, against a play of the rest with no fetch. A candidate helps when its play fails where the
   * play without does not, or does more lasting damage, or stops more personnel; the best of those, a
   * failed attempt first, then the most lasting damage, then the most stopped, goes on top. Returns its
   * title, or null when there is no candidate or none helps: the fetch fetches nothing.
   */
  addBestOnTop(candidates: DilemmaModel[]): string | null {
    const outcome = (f: PlayState) => ({
      fail: f.live === 0 || !f.meetsWithout(),
      damage: lastingDamage(f.result),
      stopped: f.result.stopped,
    });
    let best: DilemmaModel | null = null;
    let bestOutcome: ReturnType<typeof outcome> | null = null;
    if (candidates.length) {
      const without = this.fork();
      without.faceRest();
      const base = outcome(without);
      for (const model of candidates) {
        // A candidate over the cost left is overcome at its reveal, with the rest of the stack: it never helps.
        if (revealCostOf(this.attempt, model, this.discount).cost - (model.extraBudget ?? 0) > this.costLeft) continue;
        const f = this.fork();
        f.queue.unshift(model);
        f.fetchedFront++;
        f.faceRest();
        const o = outcome(f);
        const helps = (o.fail && !base.fail) || o.damage > base.damage || o.stopped > base.stopped;
        if (!helps) continue;
        const better =
          !bestOutcome || Number(o.fail) - Number(bestOutcome.fail) || o.damage - bestOutcome.damage || o.stopped - bestOutcome.stopped;
        if (better === true || better > 0) [best, bestOutcome] = [model, o];
      }
    }
    if (!best) {
      this.result.fetchedNothing = (this.result.fetchedNothing ?? 0) + 1;
      this.record({ op: 'addBestOnTop', added: null });
      this.trace?.('  fetches nothing');
      return null;
    }
    this.onTop.push(best);
    this.record({ op: 'addBestOnTop', added: best.title });
    this.trace?.(`  puts ${best.title} on top of the stack`);
    return best.title;
  }

  label(text: string) {
    this.result.labels.push({ title: this.current, label: text });
    this.record({ op: 'label', label: text });
    this.trace?.(`  label: ${text}`);
  }

  /**
   * The player's choice of `count` personnel from `candidates` for a bad result: the ones whose loss
   * keeps the mission requirements met, then any. While the first dilemma of the stack is faced,
   * `chooses`, when set, makes the choice in its place (#1593). The recorder notes the call, its pool
   * and the personnel it returned.
   */
  playerChooses(candidates: number[], count = 1): number[] {
    return this.chooseFor(
      candidates.filter((k) => this.alive[k]),
      count,
    );
  }

  /** The player's choice of `count` personnel from `pool`: `chooses` while the first dilemma is faced, else the model's. */
  private chooseFor(pool: number[], count: number): number[] {
    const chosen = this.chooses && this.faced.length === 1 ? this.chosenBy(this.chooses, count, pool) : this.modelChooses(count, pool);
    if (this.effects) this.record({ op: 'playerChooses', count, pool, ks: chosen.slice() });
    return chosen;
  }

  /**
   * The personnel the player excludes from `pool` (#2690): `chooses` while the first dilemma is faced, else the model's,
   * the most valuable. It records as a `playerChooses` of one marked `exclude`.
   */
  private excludeFor(pool: number[]): number[] {
    const out = this.chooses
      ? this.chosenBy(this.chooses, 1, pool)
      : pool.length
        ? [pool.reduce((best, k) => (this.value(k) > this.value(best) ? k : best))]
        : [];
    if (this.effects) this.record({ op: 'playerChooses', count: 1, pool, ks: out.slice(), exclude: true });
    return out;
  }

  /**
   * Does `change` reach a selection made now (#2435)? Only while the first dilemma of the play, the faced one, acts:
   * never in a fork, and never for a later dilemma of the stack.
   */
  private selectionChanged(change: SelectionChange): boolean {
    return this.facingFirstTitle && this.faced.length === 1 && !!this.selectionChanges?.includes(change);
  }

  /** The answer of `chooses` (#1593): its indexes that are live candidates, each once, up to `count`. */
  private chosenBy(chooses: (count: number, pool: number[]) => number[], count: number, pool: number[]): number[] {
    const chosen: number[] = [];
    for (const k of chooses(count, pool.slice())) if (pool.includes(k) && !chosen.includes(k) && chosen.length < count) chosen.push(k);
    return chosen;
  }

  /** The model's pick for the player: the candidates whose loss keeps the requirements met, then the least valuable. */
  private modelChooses(count: number, candidates: number[]): number[] {
    const chosen: number[] = [];
    const pool = candidates.slice();
    while (chosen.length < count && pool.length) {
      let pick = pool.findIndex((k) => this.meetsWithout([...chosen, k]));
      if (pick < 0) pick = pool.reduce((best, k, i) => (this.value(k) < this.value(pool[best]) ? i : best), 0);
      chosen.push(pool[pick]);
      pool.splice(pick, 1);
    }
    return chosen;
  }

  /**
   * The bot's choice of `count` personnel from `candidates` for a bad result: one whose loss breaks the
   * mission requirements first, then the most valuable.
   */
  botChooses(candidates: number[], count = 1): number[] {
    const live = candidates.filter((k) => this.alive[k]);
    // A random selection in place of the bot's choice (#2435), which records as one and takes the kept roll.
    if (this.selectionChanged('botChoiceIsRandom')) return this.select(count, live, { botChoice: true });
    const chosen: number[] = [];
    const pool = live.slice();
    while (chosen.length < count && pool.length) {
      let pick = pool.findIndex((k) => !this.meetsWithout([...chosen, k]));
      if (pick < 0) pick = pool.reduce((best, k, i) => (this.value(k) > this.value(pool[best]) ? i : best), 0);
      chosen.push(pool[pick]);
      pool.splice(pick, 1);
    }
    // The pool the choice draws from (#2435), so a response to it can name it.
    if (this.effects) this.record({ op: 'botChooses', count, pool: live, ks: chosen.slice() });
    return chosen;
  }

  /**
   * "Your opponent chooses <count> personnel": `botChooses`, and the label shows the choice (#1574), so
   * the player applies it to the personnel the play acts on. A choice of nobody makes no label. A play
   * that picks a personnel only to name its title (He Wasn't Nice) calls `botChooses` and labels "Named".
   */
  botChoice(candidates: number[], count = 1): number[] {
    const random = this.selectionChanged('botChoiceIsRandom');
    const chosen = this.botChooses(candidates, count);
    // Made random (#2435), the label names the random pick.
    if (random && chosen.length) this.label(`Selected at random: ${chosen.map((k) => this.name(k)).join(', ')}`);
    else this.labelChosen(chosen);
    return chosen;
  }

  /** The label of the personnel the bot chose: "Chose <name>[, <name>]", or none when it chose nobody. */
  labelChosen(chosen: number[]) {
    if (chosen.length) this.label(`Chose ${chosen.map((k) => this.name(k)).join(', ')}`);
  }

  /**
   * The personnel the bot commands but does not own (#2460): those of the table, then those this play took command of,
   * each by its title and its printed skill levels.
   */
  botCommanded(): { title: string; skills: number[] }[] {
    return [
      ...(this.attempt.botCommanded ?? []),
      ...this.commandTaken.map((k) => ({ title: cardTitleOf(this.group[k].name), skills: this.group[k].printed.skills })),
    ];
  }

  /** A rough worth of a personnel to the mission: its skill levels the requirements name, then its attributes. */
  value(k: number): number {
    const p = this.group[k];
    let v = 0;
    for (const b of this.requirements)
      for (let i = 0; i < b.skills.length; i++) if (b.skills[i]) v += 10 * Math.min(p.skills[i], b.skills[i]);
    return v + p.attrs[0] + p.attrs[1] + p.attrs[2];
  }

  /** The skills the unstopped personnel lack, as indexes, optionally from `among`. */
  lackedSkills(among: number[] = BOT_SKILLS.map((_, i) => i)): number[] {
    const ks = this.unstopped();
    return among.filter((i) => !ks.some((k) => this.skill(k, i) > 0));
  }
}

/**
 * The branches of a dilemma's requirements with the changes of #2400 and #2609, in order: in each branch that requires
 * `skill`, every level of it is replaced with `level` of `with` ("replace all levels of any one skill in that dilemma's
 * requirements with 2 Programming"); in each branch with a total on one of `attributes`, that total must be exceeded by
 * the total of `with` instead, and where two land on one attribute, or it has one of its own, the highest ("meet Cunning
 * and Strength requirements of that dilemma using Integrity instead"). A branch that requires neither stays as it is.
 */
export function changedRequirements(branches: RequirementBranch[], changes: ReadonlyArray<RequirementChange>): RequirementBranch[] {
  return branches.map((b) => {
    let skills = b.skills;
    let attrs = b.attrs;
    for (const c of changes) {
      // Each attribute requirement changed by a number (#2919, Sinaren's "reduce each attribute requirement … by 2"),
      // never less than 0.
      if ('reduceAttributes' in c) {
        if (!attrs.some((n) => n >= 0)) continue;
        attrs = attrs.map((n) => (n >= 0 ? Math.max(0, n + c.reduceAttributes) : n)) as [number, number, number];
        continue;
      }
      if ('attributes' in c) {
        if (!c.attributes.some((a) => attrs[a] >= 0)) continue;
        attrs = [...attrs] as [number, number, number];
        let total = attrs[c.with];
        for (const a of c.attributes) {
          total = Math.max(total, attrs[a]);
          attrs[a] = -1;
        }
        attrs[c.with] = total;
        continue;
      }
      // One level of a skill (#2977), from a branch that names it.
      if ('subtractSkill' in c) {
        if (!skills[c.subtractSkill]) continue;
        skills = skills.slice();
        skills[c.subtractSkill] -= 1;
        continue;
      }
      if (!skills[c.skill]) continue;
      skills = skills.slice();
      skills[c.skill] = 0;
      skills[c.with] += c.level;
    }
    return skills === b.skills && attrs === b.attrs ? b : { ...b, skills, attrs };
  });
}

/** Do the summed skills and attributes meet one branch? */
const meets = (branches: RequirementBranch[], skills: number[], attrs: number[]) => metBranch(branches, skills, attrs) !== undefined;

export const skillName = (i: number) => BOT_SKILLS[i].charAt(0).toUpperCase() + BOT_SKILLS[i].slice(1);

/**
 * Play `stack` once against the attempt. When every personnel is stopped, or a dilemma ends the stack, the
 * rest of the stack is not faced. With the attempt's `spend`, a dilemma revealed over the cost the bot may
 * spend, and every one after it, is overcome (#1555). Then the unstopped personnel must meet the requirements, as Insurrection left them.
 * `options.effects`, when given, records each effect of the play in order (#1579); `options.picks` decides
 * the random selections of the first dilemma (#1588), and `options.chooses` the player's choices (#1593).
 */
export function playPileStack(
  attempt: PileAttempt,
  stack: ReadonlyArray<DilemmaModel>,
  rand: Rand,
  trace?: (line: string) => void,
  notInStack = 0,
  options: Pick<
    PlayContext,
    | 'effects'
    | 'picks'
    | 'chooses'
    | 'checks'
    | 'prevented'
    | 'chosenBefore'
    | 'modifiers'
    | 'skillRead'
    | 'requirementsChecked'
    | 'requirementsUnread'
  > = {},
): PileResult {
  const state = new PlayState(
    {
      attempt,
      rand,
      trace,
      effects: options.effects,
      picks: options.picks,
      chooses: options.chooses,
      checks: options.checks,
      prevented: options.prevented,
      chosenBefore: options.chosenBefore,
      modifiers: options.modifiers,
      skillRead: options.skillRead,
      requirementsChecked: options.requirementsChecked,
      requirementsUnread: options.requirementsUnread,
    },
    notInStack,
  );
  state.queue = stack.slice();
  if (attempt.spend !== undefined) state.budget = stack.reduce((t, m) => t + (m.extraBudget ?? 0), attempt.spend);
  state.faceRest();
  state.result.fail = !state.meetsWithout();
  trace?.(state.result.fail ? 'The attempt fails.' : 'The unstopped personnel meet the mission requirements.');
  return state.result;
}

/** The skills each model requires, per attempt (#2973): read once, as a search plays one attempt many times. */
const REQUIRED_SKILLS = new WeakMap<PileAttempt, Map<DilemmaModel, ReadonlySet<number>>>();

/**
 * The skills `model` requires against the group of `attempt` (#2973), as `BOT_SKILLS` indexes: those its play, alone,
 * reads in a check of its own, a skill of a personnel or a branch of a requirement, as `modelRequiresSkill` reads them
 * (#1761): "A dilemma's requirements are any skills, attributes, or characteristics that appear in **boldface** in its game
 * text" (Glossary › dilemmas, p. 17), and the models check those. The play is a seeded
 * one, with no gain against a dilemma that requires a skill, so it reads the same skills each time.
 */
export function requiredSkillsOf(model: DilemmaModel, attempt: PileAttempt): ReadonlySet<number> {
  let byModel = REQUIRED_SKILLS.get(attempt);
  if (!byModel) REQUIRED_SKILLS.set(attempt, (byModel = new Map()));
  let required = byModel.get(model);
  if (!required) {
    const read = new Set<number>();
    const personnel = attempt.personnel.map((p) =>
      p.dilemmaGains || p.immunities ? { ...p, dilemmaGains: undefined, immunities: undefined } : p,
    );
    playPileStack({ ...attempt, personnel, spend: undefined }, [model], seededRandom(1), undefined, 0, { skillRead: (i) => read.add(i) });
    byModel.set(model, (required = read));
  }
  return required;
}
