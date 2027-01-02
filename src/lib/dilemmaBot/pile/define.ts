import { BOT_SKILLS } from '../requirements';
import { Play, sk } from './families';
import { BotSideCategory, DilemmaModel, PileAttempt, RequirementRaise, requirementRaiseOf } from './model';
import { Attr, ATTR_NAMES, PlayState } from './play';

// What every file of `titles/` builds its models with (#1320): the `dilemma` builder, the three kinds,
// and the helpers more than one title shares. A new pile's titles go in a new file of `titles/`, which
// `registry.ts` imports.

type Kind = DilemmaModel['kind'];
export const P: Kind = 'planet';
export const S: Kind = 'space';
export const D: Kind = 'dual';

export interface Extras {
  cost?: (a: PileAttempt) => number;
  leads?: boolean;
  /** More than one copy can be in one stack (Infestation). */
  repeatable?: boolean;
  goesUnder?: boolean;
  /** Where it goes, with `goesUnder: false` (#1599). */
  placement?: DilemmaModel['placement'];
  /** Where a fetch takes its dilemma (#1600). */
  fetchesFrom?: DilemmaModel['fetchesFrom'];
  /** `'ignore'`: the bot takes the title out of its pile when the game starts (#1320). Absent: `'play'`. */
  status?: DilemmaModel['status'];
  category?: BotSideCategory;
  assumption?: string;
  gap?: string;
  discountsNext?: DilemmaModel['discountsNext'];
  extraBudget?: number;
  /** Why the table gives no Resolve of it (#2102). */
  noChoice?: string;
  /** What it does while placed on the attempted mission (#2102). */
  placed?: DilemmaModel['placed'];
  /** Each personnel uses no more than one skill while it lies on the mission (#2263). */
  oneSkillEach?: DilemmaModel['oneSkillEach'];
  /** What it adds to the mission's attribute requirements while it lies there (#3190). */
  raisesRequirements?: DilemmaModel['raisesRequirements'];
  /** What the player may do when it is revealed (#3309). */
  revealOffer?: DilemmaModel['revealOffer'];
  /** What it adds to the cost of a prevent of a stop while it lies in the player's core (#3289). */
  preventStopCost?: DilemmaModel['preventStopCost'];
}

/** The `noChoice` of a title whose player's choice follows a roll the table does not check yet (#1593). The player
 * reads it, so it says "random selection", the rulebook's term, and not the code's "roll" (#3116).
 */
export const ROLL_THEN_CHOOSE = 'the choice follows a random selection';

/** A list of models and the builder that adds to it: `dilemma(title, kind, printedCost, family, play, extras)`. */
/**
 * The model of a title, for a play that picks another dilemma (Vault of Tomorrow, Talosian Trial, #1518).
 * The files of `titles/` cannot import the registry, which imports them, so `registry.ts` sets it.
 */
let lookup: (title: string) => DilemmaModel | undefined = () => undefined;
export const modelOf = (title: string) => lookup(title);
export const setModelLookup = (f: (title: string) => DilemmaModel | undefined) => {
  lookup = f;
};

/** The candidates of each list of titles and each `fits`: a search reveals Vault of Tomorrow thousands of times on one attempt (#1555). */
const ADDABLE = new WeakMap<ReadonlyArray<string>, WeakMap<(m: DilemmaModel) => boolean, DilemmaModel[]>>();

/**
 * The models a play may put on top of the stack: modelled, played, acting during the attempt, and adding
 * no dilemma itself. Cached per list and `fits`, so a caller passes the same `fits` function each time.
 */
export function addableModels(titles: ReadonlyArray<string>, fits: (m: DilemmaModel) => boolean): DilemmaModel[] {
  let byFits = ADDABLE.get(titles);
  if (!byFits) ADDABLE.set(titles, (byFits = new WeakMap()));
  let models = byFits.get(fits);
  if (!models) {
    models = Array.from(new Set(titles))
      .map(modelOf)
      .filter((m): m is DilemmaModel => !!m && m.status === 'play' && m.family !== 'no-effect' && m.family !== 'adds-dilemma' && fits(m));
    byFits.set(fits, models);
  }
  return models;
}

export function dilemmaList() {
  const models: DilemmaModel[] = [];
  const dilemma = (title: string, kind: Kind, printedCost: number, family: string, play: Play, extras: Extras = {}) => {
    models.push({
      title,
      kind,
      printedCost,
      family,
      play,
      status: 'play',
      ...extras,
      goesUnder: extras.goesUnder ?? true,
    });
  };
  return { models, dilemma };
}

/**
 * Whether the player has more points than the bot (#1541): the bot does not know its own score, so the
 * player is ahead once they have 1 point or more, and not ahead at 0.
 */
export const playerAhead = (a: PileAttempt) => (a.table.score ?? 0) > 0;
/** The rule of `playerAhead`, as the guide states it. */
export const PLAYER_AHEAD_RULE = 'you have more points than the bot once you have 1 point or more; at 0 points you are not ahead';

export const lowCost = (a: PileAttempt) => a.personnel.filter((p) => p.cost <= 2).length;
/** The assumption of category 1 (#1320): the bot's core holds 6 events, none of them Decay or Paranoia events. */
export const CORE_EVENTS = 6;
/** The four skills Counterinsurgency Program and Garak Has Some Issues do not let the bot name. */
export const UNNAMEABLE = ['acquisition', 'intelligence', 'law', 'telepathy'].map(sk);
export const NAMEABLE = BOT_SKILLS.map((_, i) => i).filter((i) => !UNNAMEABLE.includes(i));

/**
 * The play of a dilemma that raises the attribute requirements of the mission it lies on (#3190): from its own play on,
 * for the rest of the attempt in which it is faced. A copy that lay on the mission as the attempt began is in the
 * table's requirements already (`missionRowOnTable`), so the faced one adds nothing then: the raise counts once.
 */
export function raiseRequirements(raise: RequirementRaise): Play {
  return (s) => {
    const points = s.attempt.mission.points;
    if (points < raise.minPoints) return;
    if ((s.attempt.table.onMission ?? []).some((t) => modelOf(t)?.raisesRequirements === raise)) return;
    const icons = s.attempt.mission.affiliationIcons ?? 0;
    if (raise.perIcon && !icons) return;
    s.requirements = s.requirements.map((b) => ({
      ...b,
      attrs: b.attrs.map((t) => t + requirementRaiseOf([raise], points, t, icons)) as [number, number, number],
    }));
    const amount = raise.amount * (raise.perIcon ? icons : 1);
    s.trace?.(`  each attribute requirement${Number.isFinite(raise.below) ? ` below ${raise.below}` : ''} is ${amount} more`);
  };
}

/** Category 4a: the fewest discards, up to the cap, that make the group fail `attribute>30+5×discards`. */
export const discardCap = (a: PileAttempt) => (a.table.completedMissions >= 1 ? 6 : 3);
export function discardToRaise(attr: Attr): Play {
  return (s) => {
    const total = s.requirementTotal(attr);
    const cap = discardCap(s.attempt);
    let discards = 0;
    while (discards < cap && total > 30 + 5 * discards) discards++;
    if (total > 30 + 5 * discards) discards = 0; // no discard within the cap makes the group fail
    if (discards) s.label(`Discarded ${discards} card${discards === 1 ? '' : 's'}`);
    if (total <= 30 + 5 * discards) s.stopAll();
    else s.trace?.(`  ${ATTR_NAMES[attr]} ${total}>${30 + 5 * discards}: no effect`);
  };
}

/** The skill of `among` the most unstopped personnel have: what the bot names when a named skill stops its holders. */
export function mostHeldSkill(s: PlayState, among: number[]): number {
  const ks = s.unstopped();
  let best = among[0];
  let bestCount = -1;
  for (const i of among) {
    const count = ks.filter((k) => s.skill(k, i) > 0).length;
    if (count > bestCount) [best, bestCount] = [i, count];
  }
  return best;
}

export const speciesKey = (s: PlayState, k: number) => s.group[k].species.join('/');

/** The names of `ks`, for a trace line. */
export const names = (s: PlayState, ks: number[]) => ks.map((k) => s.name(k)).join(', ');
