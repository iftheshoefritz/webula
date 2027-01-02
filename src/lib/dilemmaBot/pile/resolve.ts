import { Rand, seededRandom } from '../simulator';
import { DilemmaModel, DilemmaPlacement, PersonnelOp, PileAttempt, PileModifiers, PlayContext, PlayEffect, PlayModifiers } from './model';
import { LABEL_SEED, LabelRow, modelsOf, withRevealedCost } from './label';
import { aboardShipOf, groupOf, playPileStack, skillName } from './play';
import { modelOf } from './registry';
import { attemptModifiersOf, attemptRowsOf } from '../../modifiers/attempt';

// The Resolve of a dilemma the player faces in a bot game (#1588): the effects of the revealed top card
// on the personnel of the reveal snapshot, reconciled with what the player already did by hand. Like
// `label.ts`, this file imports nothing from the practice table: the page hands it the attempt, the card
// ids of its personnel, and where each card is now.

/**
 * The ops a Resolve applies to a card. A `move` has no destination on the table yet (#1578). A `join` frees a captive of
 * the bot's brig into the attempting group (#3189). An exchange (#3310) is an `aboard`, out of the attempt and aboard a
 * ship at the mission, and a `joinFromShip`, from that ship's crew into the attempt.
 */
export type PileResolveOp = Exclude<PersonnelOp, 'move'> | 'join' | 'aboard' | 'joinFromShip';

const RESOLVE_OPS: ReadonlyArray<PileResolveOp> = [
  'stop',
  'kill',
  'remove',
  'brig',
  'takeCommand',
  'holdInCore',
  'returnToHand',
  'topOfDeck',
  'join',
  'aboard',
  'joinFromShip',
];

/** Where a card of the snapshot is now: still in the attempting row, in a zone of the table, or nowhere. */
export type PileResolveWhere = { at: 'row'; stopped: boolean } | { at: 'zone'; zone: string; removedFromGame?: boolean } | { at: 'gone' };

export interface PileResolveInput {
  /** The card id of each entry of `attempt.personnel`, from `pileAttemptOf`. */
  personnelIds: ReadonlyArray<string | undefined>;
  /** Every personnel id of the snapshot, the stopped ones too, in row order. */
  snapshotIds: ReadonlyArray<string>;
  where: (id: string) => PileResolveWhere;
  /** The cards revealed in this attempt before the top card, as `pileLabelOf` reads them. */
  revealed?: ReadonlyArray<LabelRow>;
  /** The rest of the facing stack, in order. */
  rest?: ReadonlyArray<LabelRow>;
  /**
   * The personnel the player selected in the attempting row (#1593), as card ids: their choice. With the personnel
   * aboard a ship of `attempt.aboardShips` (#3310), for an exchange.
   */
  selected?: ReadonlyArray<string>;
  /** The card id of each ship of `attempt.aboardShips` (#3310), from `pileAttemptOf`. Absent: none. */
  shipIds?: ReadonlyArray<string | undefined>;
  /**
   * `selected` is the choice a press recorded on the snapshot (#2077, `RevealSnapshot.chosen`), not the page's
   * selection: each call takes it before the personnel handled by hand (#2161), since the Resolve's own actions,
   * such as the "if you cannot" branch's random kill, move personnel out of the row too.
   */
  chosen?: boolean;
  /**
   * The roll the reveal made and kept (#1594, #1628), from `pileRevealPicksOf`: the card ids of each
   * random select of the dilemma's own play, in call order. The preview and the press both play with it.
   */
  revealPicks?: ReadonlyArray<ReadonlyArray<string>>;
  /**
   * The actions a Resolve already applied (#2059), from the reveal snapshot's progress: the play feeds
   * back their recorded checks, and the list keeps them as they were applied. Absent: nothing applied.
   */
  applied?: ReadonlyArray<PileAction>;
  /**
   * The actions a response prevented (#2076), from the reveal snapshot's progress: the re-play leaves their personnel
   * untouched (`PlayContext.prevented`), and the action keeps its place in the list, with no personnel left to apply
   * it to. Absent: none prevented.
   */
  prevented?: ReadonlyArray<PreventedAction>;
  /**
   * Rolls a random select past the kept roll (#2077), which only an "if you cannot" branch reaches after a prevent: the
   * reveal never rolled it, because the play did not reach it then. The Resolve returns the kept roll with the new picks
   * after it (`branchPicks`). The page sets it only to take that roll before a dispatch, never at render.
   */
  rand?: Rand;
}

/**
 * An action of a dilemma that a response prevented before it applied (#2076): its index in the dilemma's list, its
 * op, and the card ids it leaves untouched. "In the case of dilemmas, "prevent" response actions can be taken before
 * or after any action of the dilemma" (Rulebook v4, Glossary › actions › Response actions, p. 15). `instead` is the
 * action the prevent did to those personnel in its place (#2083), Escape's "Those personnel are stopped instead.": the
 * use applies it at once, as the card's effect and not the dilemma's, so the re-play leaves them untouched as for any
 * prevent. `placeOnThis` (#2505), Medical Teams' "place him or her on this event instead": the use places them on the
 * prevent's own card. `killRandomPresent` (#2617), Twist of Fate's: the use kills another personnel present in their
 * place. `remove` (#2868), Future Enterprise Displaced Starship's: the use removes them from the game. `topOfDeck`
 * (#2961), Roga Danar Decorated Subhadar's: the use places them on top of the draw deck. A save from before #2083 has
 * none.
 */
export interface PreventedAction {
  index: number;
  op: PileResolveOp;
  ids: string[];
  instead?: 'stop' | 'placeOnThis' | 'killRandomPresent' | 'remove' | 'topOfDeck';
}

/**
 * The kinds of action of a dilemma (#2059), in the words of the rulebook: "A dilemma that does this will
 * kill, stop, or place those personnel in a brig as one action, unless they are listed as separate
 * actions" (Execute Orders › Facing Dilemmas, p. 11). So one record of a stop, a kill or a brig is one
 * action, however many personnel it lists.
 * - `select`: a random selection, the roll the reveal kept;
 * - `check`: a test of personnel, and who met it. A check only tests: what follows it is its own action;
 * - `stop`, `kill`, `brig`: personnel, as one action;
 * - `place`: personnel removed from the game, held in the core, returned to the hand, put on top of
 *   the draw deck or taken command of by the bot (#2450) (`op`); a dilemma fetched on top of the stack (`fetched`); the dilemma itself to a place
 *   that is not beneath the mission (`to`);
 * - `join`: a captive of the bot's brig into the attempting group (#3189), Inequitable Exchange's "he or she joins this
 *   mission attempt";
 * - `exchange`: an exchange with personnel aboard a ship at the mission (#3310, Alice in Wonderland), as two actions: the
 *   personnel of the attempt aboard the ship (`aboard`), then those of its crew into the attempt (`joinFromShip`);
 * - `return`: the dilemma to the dilemma pile, with the rest of the stack when it ends it (`endsStack`);
 * - `overcome`: the dilemma beneath the mission (Glossary › attempting missions, 4.a, p. 16), always last.
 * The modifiers are not actions: "Continuous effects are simply in effect and are not actions" (3.i), so
 * they apply at the start of the dilemma and have no place in the list.
 */
export type PileActionKind = 'select' | 'check' | 'stop' | 'kill' | 'brig' | 'join' | 'exchange' | 'place' | 'return' | 'overcome';

export const PILE_ACTION_KINDS: ReadonlyArray<PileActionKind> = [
  'select',
  'check',
  'stop',
  'kill',
  'brig',
  'join',
  'exchange',
  'place',
  'return',
  'overcome',
];

/** One action of a dilemma (#2059), with the card ids it involves; for a check, `met` holds the ones who met it. */
export interface PileAction {
  kind: PileActionKind;
  ids: string[];
  /** The op of a personnel action: its kind's own op, or the op of a `place`. */
  op?: PileResolveOp;
  met?: string[];
  text?: string;
  subject?: string;
  /** Where a `place` of the dilemma itself puts it. */
  to?: Exclude<PileDestination, 'under' | 'pileBottom'>;
  /** The title of the dilemma a `place` fetches on top of the stack. */
  fetched?: string;
  endsStack?: true;
  /** The card ids of a personnel action that a response prevented (#2076), left out of `ids`. */
  prevented?: string[];
  /** The card ids of a stop or a kill (#2869) that it ignored (#2167), since they cannot be stopped or killed, left out of `ids`. */
  cannotBeStopped?: string[];
  /** The card id of the ship of an `exchange` (#3310). */
  ship?: string;
}

/**
 * The steps of a rolled Resolve (#1628), as card ids: the personnel of each random select, in call order,
 * and each check on them, with the ones that met it and the text of the test. `subject`: a check of the
 * requirements on them together.
 */
export interface PileSteps {
  selects: string[][];
  checks: { ids: string[]; met: string[]; text: string; subject?: string }[];
}

export type PileResolve =
  | { resolvable: false; reason: string }
  | {
      resolvable: true;
      /** The text, from the snapshot, the table and the roll the reveal kept. */
      preview: string;
      /**
       * The dilemma's actions, in order (#2059): the applied ones of `input.applied` as they were
       * applied, then the rest of the play. `changes`, `done`, `byTable` and `steps` come from it. Absent
       * on a pending Resolve.
       */
      actions?: PileAction[];
      /** Per op, the card ids still in the row to apply it to, in play order. */
      changes: { op: PileResolveOp; ids: string[]; ship?: string }[];
      /** Per op, how many of its personnel the player already handled. Only ops with one or more. */
      done: { op: PileResolveOp; done: number; of: number }[];
      /** The snapshot personnel out of the row whom no change targets and no op counts as done. */
      byTable: string[];
      /** The selection and the checks of a play with a kept roll (#1628). */
      steps?: PileSteps;
      /** With `input.rand` (#2077): the kept roll and the selects past it, rolled, in call order. Absent when none was rolled. */
      branchPicks?: string[][];
      /**
       * The player's choice is not made yet (#1593): a call lacks personnel, or a selected personnel is
       * one no call takes. The preview reads the task, `changes` is empty, and `candidates` are the card
       * ids the selection may draw from.
       */
      pending?: { candidates: string[] };
      /**
       * A choice the player may make or decline (#3310, Alice in Wonderland's exchange), not made: the Resolve applies the
       * decline, and `candidates` are the card ids the selection may draw from.
       */
      optional?: { candidates: string[] };
      /**
       * What the dilemma changed in how the personnel are read for the rest of the attempt (#1597): the
       * whole modifiers after its play, by card id, the earlier ones too. Absent when it changed nothing.
       */
      modifiers?: PileModifiers;
      /** The clause that names what `modifiers` adds (#1598), "abilities off for the rest of the attempt", for the log. */
      modifiersClause?: string;
      /**
       * The bot's label of the play after the player's exclusion (#2690, Lying in Wait), "Chose …" from the rest: the
       * label of the reveal guessed the exclusion. Absent on a pending Resolve and on a play with no exclusion.
       */
      label?: string;
      /** Where the dilemma goes once resolved (#1599). Absent on a pending Resolve: nothing moves until the choice is made. */
      destination?: PileDestination;
      /** The dilemma a fetch puts on top of the stack (#1600), by title, and where it takes it from. */
      fetched?: { title: string; from: 'botPile' | 'underMissions' };
      /** The dilemma ends the stack (#1600): it and the rest of the stack return to the dilemma pile. */
      endsStack?: true;
      /**
       * The mission's change of the cost took the total past the spend at the reveal (#1760): the dilemma
       * and the rest of the stack are overcome, and go beneath the mission with no effect. `reason` is
       * "Stakoron II raised the cost past the spend".
       */
      overcome?: { reason: string };
    };

/** Where a resolved dilemma goes (#1599): beneath the attempted mission, or a `DilemmaPlacement`. */
export type PileDestination = 'under' | DilemmaPlacement;

/**
 * The destination of the top title from its play's kept records (#1599): `returnsToPile` sends it to the
 * bottom of the dilemma pile, `notPlacedUnder` to the placement it names (#2191), the core when it names none, and a
 * model with `goesUnder: false` to its `placement`. Anything else goes beneath the mission.
 */
export function destinationOf(model: DilemmaModel, kept: ReadonlyArray<PlayEffect>): PileDestination {
  if (kept.some((e) => e.op === 'returnsToPile' || e.op === 'endStack')) return 'pileBottom';
  const placed = kept.find((e): e is Extract<PlayEffect, { op: 'notPlacedUnder' }> => e.op === 'notPlacedUnder');
  if (placed) return placed.to ?? 'core';
  if (!model.goesUnder) return model.placement ?? 'under';
  return 'under';
}

/** The preview's words for a destination that is not beneath the mission (#1599). */
export const DESTINATION_TEXT: Record<Exclude<PileDestination, 'under'>, string> = {
  core: 'goes to your core',
  placedOn: 'is placed on the mission',
  pileBottom: 'returns to the dilemma pile',
  pileTop: 'goes on top of the dilemma pile',
  placedOnShip: 'is placed on your ship',
  placedOnHeadquarters: 'is placed on your headquarters mission',
};

/** What the play does to the stack (#1600): the title a fetch puts on top, and whether it ends the stack. */
function stackChangeOf(model: DilemmaModel, kept: ReadonlyArray<PlayEffect>) {
  const added = kept.find((e): e is Extract<PlayEffect, { op: 'addBestOnTop' }> => e.op === 'addBestOnTop' && !!e.added)?.added;
  return {
    ...(added && model.fetchesFrom ? { fetched: { title: added, from: model.fetchesFrom } } : {}),
    ...(kept.some((e) => e.op === 'endStack') ? { endsStack: true as const } : {}),
  };
}

/** The preview with the destination (#1599) and the change of the stack (#1600), when not the default. */
function withDestination(preview: string, destination: PileDestination, change: ReturnType<typeof stackChangeOf> = {}): string {
  const tail: string[] = [];
  if (change.fetched) tail.push(`adds ${change.fetched.title} on top of the stack`);
  if (change.endsStack) tail.push('returns to the dilemma pile with the rest of the stack');
  else if (destination !== 'under') tail.push(DESTINATION_TEXT[destination]);
  return [preview, ...tail].join('; ');
}

/** The modifiers by card id (#1597), from the play's by personnel index. A personnel with no card id is left out. */
export function pileModifiersOf(m: PlayModifiers, personnelIds: ReadonlyArray<string | undefined>): PileModifiers {
  const { attrLoss, ...rest } = m;
  const out: PileModifiers = { ...rest };
  const losses = (attrLoss ?? []).flatMap(({ k, loss }) => (personnelIds[k] ? [[personnelIds[k]!, loss] as const] : []));
  if (losses.length) out.attrLoss = Object.fromEntries(losses);
  return out;
}

/** The modifiers by personnel index (#1597), from the table's by card id. A card no longer in the group is left out. */
export function playModifiersOf(m: PileModifiers, personnelIds: ReadonlyArray<string | undefined>): PlayModifiers {
  const { attrLoss, ...rest } = m;
  const out: PlayModifiers = { ...rest };
  const losses = Object.entries(attrLoss ?? {}).flatMap(([id, loss]) => {
    const k = personnelIds.indexOf(id);
    return k === -1 || !(loss > 0) ? [] : [{ k, loss }];
  });
  if (losses.length) out.attrLoss = losses.sort((a, b) => a.k - b.k);
  return out;
}

/** A canonical text of a value, its object keys sorted, so two equal modifiers compare equal. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    return `{${entries
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** The play's modifiers by card id when they differ from the ones it started from, or undefined (#1597). */
function changedModifiers(
  attempt: PileAttempt,
  after: PlayModifiers | undefined,
  personnelIds: ReadonlyArray<string | undefined>,
): PileModifiers | undefined {
  if (!after) return undefined;
  const now = pileModifiersOf(after, personnelIds);
  const before = pileModifiersOf(attempt.modifiers ?? {}, personnelIds);
  return canonical(now) === canonical(before) ? undefined : now;
}

/** What `after` adds to `before` (#1598): the flags it turns on, the skills it blocks, the change of the bonus, each new loss. */
export function addedModifiers(before: PileModifiers, after: PileModifiers): PileModifiers {
  const out: PileModifiers = {};
  if (after.abilitiesOff && !before.abilitiesOff) out.abilitiesOff = true;
  const blocked = (after.blockedSkills ?? []).filter((i) => !(before.blockedSkills ?? []).includes(i));
  if (blocked.length) out.blockedSkills = blocked;
  if (after.firstSkillOff && !before.firstSkillOff) out.firstSkillOff = true;
  const bonus = (after.attrBonus ?? 0) - (before.attrBonus ?? 0);
  if (bonus) out.attrBonus = bonus;
  const losses = Object.entries(after.attrLoss ?? {}).flatMap(([id, loss]) => {
    const added = loss - (before.attrLoss?.[id] ?? 0);
    return added > 0 ? [[id, added] as const] : [];
  });
  if (losses.length) out.attrLoss = Object.fromEntries(losses);
  if (after.stopsSkillUsers && !before.stopsSkillUsers) out.stopsSkillUsers = after.stopsSkillUsers;
  if (after.requirements && canonical(after.requirements) !== canonical(before.requirements ?? null)) out.requirements = after.requirements;
  return out;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const signed = (n: number) => (n > 0 ? `+${n}` : `\u2212${-n}`);

/**
 * The parts of the text of the modifiers (#1598), in a fixed order: "Abilities off", "First skill off",
 * "Navigation, Physics blocked", "+1 attributes", "\u22122 attributes: Data, Worf", the title that stops the
 * personnel who use skills ("Overwhelmed"), "Requirements changed". `nameOf` names a personnel by card id.
 * None for no modifiers.
 */
export function modifierParts(m: PileModifiers, nameOf: (id: string) => string): string[] {
  const parts: string[] = [];
  if (m.abilitiesOff) parts.push('Abilities off');
  if (m.firstSkillOff) parts.push('First skill off');
  if (m.blockedSkills?.length) parts.push(`${m.blockedSkills.map(skillName).join(', ')} blocked`);
  // The numeric parts read the attempt rows (#1889).
  const numeric = attemptModifiersOf(attemptRowsOf(m));
  if (numeric.attrBonus) parts.push(`${signed(numeric.attrBonus)} attributes`);
  const byLoss = new Map<number, string[]>();
  for (const [id, loss] of Object.entries(numeric.attrLoss ?? {})) byLoss.set(loss, [...(byLoss.get(loss) ?? []), nameOf(id)]);
  for (const [loss, names] of Array.from(byLoss).sort((a, b) => a[0] - b[0]))
    parts.push(`${signed(-loss)} attributes: ${names.join(', ')}`);
  if (m.stopsSkillUsers) parts.push(m.stopsSkillUsers);
  if (m.requirements) parts.push('Requirements changed');
  return parts;
}

/** The line of the active modifiers of an attempt (#1598), or '' for none. */
export const modifiersText = (m: PileModifiers | undefined, nameOf: (id: string) => string): string =>
  m ? modifierParts(m, nameOf).join(' \u00b7 ') : '';

/** The parts with no name in them, which a clause writes in lower case, with the title of `stopsSkillUsers`. */
const FIXED_PARTS = new Set(['Abilities off', 'First skill off', 'Requirements changed']);

/**
 * The clause of a Resolve that changes the modifiers (#1598), "first skill off for the rest of the
 * attempt", in lower case but for skill names, or '' when `after` adds nothing to `before`.
 */
export function modifiersClause(before: PileModifiers, after: PileModifiers | undefined, nameOf: (id: string) => string): string {
  if (!after) return '';
  const added = addedModifiers(before, after);
  const parts = modifierParts(added, nameOf);
  if (!parts.length) return '';
  const fixed = (p: string) => FIXED_PARTS.has(p) || p === added.stopsSkillUsers;
  return `${parts.map((p) => (fixed(p) ? p.toLowerCase() : p)).join(', ')} for the rest of the attempt`;
}

const VERBS: Record<PileResolveOp, [string, string]> = {
  stop: ['Stops', ''],
  kill: ['Kills', ''],
  remove: ['Removes', ' from the game'],
  brig: ['Places', " in the bot's brig"],
  takeCommand: ['Takes command of', ''],
  holdInCore: ['Holds', ' in the core'],
  returnToHand: ['Returns', ' to the hand'],
  topOfDeck: ['Places', ' on top of the draw deck'],
  join: ['Frees', " from the bot's brig into the attempt"],
  aboard: ['Places', ' aboard the ship'],
  joinFromShip: ['Brings', ' from the ship into the attempt'],
};

const PAST: Record<PileResolveOp, string> = {
  stop: 'stopped',
  kill: 'killed',
  remove: 'removed from the game',
  brig: "placed in the bot's brig",
  takeCommand: 'taken command of by the bot',
  holdInCore: 'held in the core',
  returnToHand: 'returned to the hand',
  topOfDeck: 'placed on top of the draw deck',
  join: "freed from the bot's brig",
  aboard: 'placed aboard the ship',
  joinFromShip: 'brought into the attempt',
};

type PersonnelEffect = { op: PileResolveOp; ks: number[] };
type SelectEffect = Extract<PlayEffect, { op: 'select' }>;

const isResolveOp = (e: PlayEffect): e is PlayEffect & PersonnelEffect => (RESOLVE_OPS as ReadonlyArray<string>).includes(e.op);

/**
 * Is the card already where `op` puts it? A stop is done for a stopped card, and for one out of the row. A join is done
 * once the captive is in the row (#3189).
 */
function isDone(op: PileResolveOp, where: PileResolveWhere): boolean {
  if (op === 'stop') return where.at !== 'row' || where.stopped;
  if (op === 'join' || op === 'joinFromShip') return where.at === 'row';
  if (op === 'aboard') return where.at === 'zone' && where.zone === 'crew';
  if (where.at !== 'zone') return false;
  if (op === 'kill') return where.zone === 'discard';
  if (op === 'remove') return where.zone === 'discard' && !!where.removedFromGame;
  if (op === 'brig') return where.zone === 'botBrig';
  if (op === 'takeCommand') return where.zone === 'botCommanded';
  if (op === 'holdInCore') return where.zone === 'core';
  if (op === 'topOfDeck') return where.zone === 'drawDeck';
  return where.zone === 'hand';
}

/**
 * The records of one play of `model`, then the `rest`: those of the top title only, up to the first record
 * of a later title. `own` keeps the stops of Chula: The Game before it too; `kept` leaves out every record
 * with a `why`, which is not the dilemma's own effect, but for the stops of a modifier (#1598, `modifier`),
 * such as Overwhelmed's: those a passing check of this dilemma makes are part of its effect.
 */
function recordPlay(
  attempt: PileAttempt,
  model: DilemmaModel,
  rest: DilemmaModel[],
  options: Pick<PlayContext, 'picks' | 'chooses' | 'checks' | 'prevented' | 'chosenBefore' | 'requirementsUnread'> = {},
) {
  const all: PlayEffect[] = [];
  let modifiers: PlayModifiers | undefined;
  const { labels } = playPileStack(attempt, [model, ...rest], seededRandom(LABEL_SEED), undefined, 0, {
    effects: (e) => all.push(e),
    modifiers: (m) => (modifiers = m),
    ...options,
  });
  const end = all.findIndex((e) => e.title !== model.title);
  const own = end === -1 ? all : all.slice(0, end);
  const label = labels.filter((l) => l.title === model.title).map((l) => l.label);
  return { own, kept: own.filter((e) => !e.why || e.modifier), modifiers, label: label.length ? label.join('; ') : null };
}

type ChoiceEffect = Extract<PlayEffect, { op: 'playerChooses' }>;
/** A `playerChooses` call of personnel (#1593), which the player makes with the row selection. */
const isChoice = (e: PlayEffect): e is ChoiceEffect & { count: number; pool: number[]; ks: number[] } =>
  e.op === 'playerChooses' && !!e.pool;

/**
 * The reason of a dilemma whose requirements the player's cards changed (#2400), when its model reads them skill by
 * skill rather than as a check of branches: the bot cannot apply the change, so the player resolves it by hand.
 */
export const REQUIREMENTS_UNREAD = "the bot's model of this dilemma cannot read its changed requirements";

/**
 * The reason of a dilemma whose random selections the player's card made the player's choice (#2435), when one is a
 * random order whose use depends on the order (Chula: The Precipice): no row selection gives an order, so the player
 * resolves it by hand.
 */
export const RANDOM_ORDER_CHOSEN = "the bot's model of this dilemma cannot take a chosen order from the row selection";

/** The reason of a random select with no roll the reveal kept (#1628). */
export const NOT_ROLLED = 'the random selection is not made yet';
/** The reason of a result rolled outside a select (`PlayState.roll`), which the reveal does not keep (Chula: The Precipice). */
export const UNKEPT_ROLL = 'the result depends on a random selection the table does not keep yet';
/**
 * Why the table cannot apply the play's records, or null. `rolled`: the selects are the roll the reveal
 * kept (#1594, #1628); a random select with no kept roll gets no Resolve.
 */
function noResolveReason(kept: PlayEffect[], rolled: boolean): string | null {
  if (kept.some((e) => e.op === 'playerChooses' && !isChoice(e))) return 'the player chooses';
  if (kept.some((e) => e.op === 'move')) return 'the dilemma moves personnel, which the table cannot apply yet';
  if (kept.some((e) => e.op === 'loseShip')) return 'the dilemma takes the ship, which the table cannot apply yet';
  if (kept.some((e) => e.op === 'roll')) return UNKEPT_ROLL;
  if (!rolled && kept.some((e) => e.op === 'select')) return NOT_ROLLED;
  return null;
}

/**
 * The changes, the done counts and the by-the-table ids of the personnel actions, against where each card is now. A
 * press of a part of the list (#2070) reconciles its own actions only, so a later press does not report the actions
 * already applied as done by hand.
 */
export function reconcile(actions: ReadonlyArray<PileAction>, input: Pick<PileResolveInput, 'where' | 'snapshotIds'>) {
  const changes: { op: PileResolveOp; ids: string[]; ship?: string }[] = [];
  const done: { op: PileResolveOp; done: number; of: number }[] = [];
  const targeted = new Set<string>();
  const byTable: string[] = [];
  for (const e of actions) {
    if (!e.op) continue;
    let tally = done.find((d) => d.op === e.op);
    if (!tally) done.push((tally = { op: e.op, done: 0, of: 0 }));
    for (const id of e.ids) {
      targeted.add(id);
      tally.of++;
      const where = input.where(id);
      if (isDone(e.op, where)) tally.done++;
      // A join takes its captive from the bot's brig (#3189), and a join of an exchange its personnel from the ship's crew
      // (#3310); every other op, a card of the row.
      else if (
        e.op === 'join'
          ? where.at === 'zone' && where.zone === 'botBrig'
          : e.op === 'joinFromShip'
            ? where.at === 'zone' && where.zone === 'crew'
            : where.at === 'row'
      ) {
        let change = changes.find((c) => c.op === e.op && c.ship === e.ship);
        if (!change) changes.push((change = { op: e.op, ids: [], ...(e.ship ? { ship: e.ship } : {}) }));
        change.ids.push(id);
      } else byTable.push(id);
    }
  }
  for (const id of input.snapshotIds) if (!targeted.has(id) && input.where(id).at !== 'row') byTable.push(id);
  return { changes, done: done.filter((d) => d.done > 0), byTable };
}

type CheckEffect = Extract<PlayEffect, { op: 'check' }>;

/**
 * "1 of 3 has Integrity, Cunning or Strength > 6", "none of 3 has …", or for `subject` "the selected
 * personnel do not have …" (#1628). It counts and never names (#1632): the row's marks show who.
 */
function checkText(e: CheckEffect): string {
  if (e.subject) return `${e.subject} ${e.met.every(Boolean) && e.met.length ? 'have' : 'do not have'} ${e.text}`;
  const met = e.met.filter(Boolean).length;
  if (!met) return `none of ${e.ks.length} has ${e.text}`;
  return `${met} of ${e.ks.length} ${met === 1 ? 'has' : 'have'} ${e.text}`;
}

/**
 * The preview text: one clause per effect of the dilemma, in play order, then the done counts. `rolled`:
 * the selects are the roll the reveal kept (#1594, #1628), so the text goes step by step: each check and
 * the clauses after it, in counts and with no names, which the row's marks show (#1632). "1 of 3 has
 * Integrity, Cunning or Strength > 6: stops 1". The selection itself shows in no clause.
 */
function previewOf(
  attempt: PileAttempt,
  own: PlayEffect[],
  done: { op: PileResolveOp; done: number; of: number }[],
  rolled: boolean,
): string {
  // The play's group (#3189): the attempting personnel, then the captives of the bot's brig and the personnel aboard.
  const group = groupOf(attempt);
  const nameAll = (ks: number[]) => (rolled ? String(ks.length) : ks.map((k) => group[k].name).join(', '));
  const hit = new Set<number>();
  let joined = 0;
  const clauses: string[] = [];
  let effects = 0;
  // A check waits for the clause of its effect, "Worf has …: stops Worf", or ends in "no effect".
  let check: string | null = null;
  const flush = () => {
    if (check) clauses.push(`${check}: no effect`);
    check = null;
  };
  const push = (clause: string) => {
    effects++;
    clauses.push(check ? `${check}: ${clause}` : clause);
    check = null;
  };
  const verbOf = (verb: string) => (rolled ? verb.toLowerCase() : verb);
  let overcome = false;
  for (const e of own) {
    // A placed dilemma acts once this one is overcome (#2087, Tragic Turn): "…; overcome; kills 1".
    if (e.afterOvercome && !overcome && isResolveOp(e)) {
      flush();
      clauses.push('overcome');
      overcome = true;
    }
    if (e.op === 'check') {
      flush();
      check = checkText(e);
      continue;
    }
    if (e.op === 'loseShip') e.ks.forEach((k) => hit.add(k));
    if (!isResolveOp(e)) continue;
    // An action a response prevented whole (#2076) has no clause.
    if (!e.ks.length) continue;
    const alive = attempt.personnel.length + joined - hit.size;
    if (e.op === 'join' || e.op === 'joinFromShip') joined += e.ks.length;
    if (!e.why) {
      const [verb, tail] = VERBS[e.op];
      if (e.op === 'stop' && e.ks.length > 1 && e.ks.length === alive) push(`${verbOf('Stops')} all`);
      else push(`${verbOf(verb)} ${nameAll(e.ks)}${tail}`);
    } else if (e.modifier) {
      push(`${verbOf('Stops')} ${nameAll(e.ks)} (${e.why})`);
    }
    // A freed captive joins the group (#3189), as does a personnel exchanged in (#3310); every other op takes its
    // personnel out of it.
    if (e.op !== 'join' && e.op !== 'joinFromShip') e.ks.forEach((k) => hit.add(k));
  }
  flush();
  if (!rolled && !clauses.length) return 'No effect';
  if (rolled && !effects && !clauses.some((c) => c.endsWith(': no effect'))) clauses.push('no effect');
  return capitalize([...clauses, ...done.map((d) => `${d.done} of ${d.of} already ${PAST[d.op]}`)].join('; '));
}

/** The steps of a rolled play (#1628): the card ids of each select of the dilemma's own play, and of each check. */
export function stepsOf(actions: ReadonlyArray<PileAction>): PileSteps {
  return {
    selects: actions.flatMap((a) => (a.kind === 'select' ? [a.ids] : [])),
    checks: actions.flatMap((a) =>
      a.kind === 'check' ? [{ ids: a.ids, met: a.met ?? [], text: a.text ?? '', ...(a.subject ? { subject: a.subject } : {}) }] : [],
    ),
  };
}

/**
 * The words of a part of a dilemma's list of actions (#2070), for the preview of a press that applies only that part:
 * in `previewOf`'s words, a check with the clause of the action after it, in counts when `rolled`, and the end of the
 * dilemma in the words of the log's destination clause, "overcome; it goes under Bilana System". A select shows in no
 * clause. `nameOf` names a personnel by card id, and `mission` is the attempted mission's name.
 */
export function pileActionsText(
  actions: ReadonlyArray<PileAction>,
  nameOf: (id: string) => string,
  rolled: boolean,
  mission: string,
): string {
  const clauses: string[] = [];
  let check: string | null = null;
  const push = (clause: string) => {
    clauses.push(check ? `${check}: ${clause}` : clause);
    check = null;
  };
  for (const a of actions) {
    if (a.kind === 'select') continue;
    if (a.kind === 'check') {
      if (check) clauses.push(`${check}: no effect`);
      const met = (a.met ?? []).length;
      check = a.subject
        ? `${a.subject} ${met && met === a.ids.length ? 'have' : 'do not have'} ${a.text ?? ''}`
        : !met
          ? `none of ${a.ids.length} has ${a.text ?? ''}`
          : `${met} of ${a.ids.length} ${met === 1 ? 'has' : 'have'} ${a.text ?? ''}`;
      continue;
    }
    if (a.op) {
      const [verb, tail] = VERBS[a.op];
      // A prevented personnel (#2076): "Data not stopped (prevented)".
      const prevented = a.prevented?.length ? `${a.prevented.map(nameOf).join(', ')} not ${PAST[a.op]} (prevented)` : '';
      // A personnel that cannot be stopped (#2167): "Lore The One cannot be stopped"; or killed (#2869).
      const immune = a.cannotBeStopped?.length
        ? `${a.cannotBeStopped.map(nameOf).join(', ')} cannot be ${a.op === 'kill' ? 'killed' : 'stopped'}`
        : '';
      const untouched = [prevented, immune].filter(Boolean);
      const done =
        a.ids.length || !untouched.length ? `${verb.toLowerCase()} ${rolled ? a.ids.length : a.ids.map(nameOf).join(', ')}${tail}` : '';
      // A stop of one that a response prevented has no `done` (#2397): "Martok not stopped (prevented)", no leading comma.
      push([done, ...untouched].filter(Boolean).join(', '));
    } else if (a.fetched) push(`adds ${a.fetched} on top of the stack`);
    else if (a.kind === 'overcome') push(`overcome; it goes under ${mission}`);
    else if (a.kind === 'return')
      push(a.endsStack ? 'returns to the dilemma pile with the rest of the stack' : 'returns to the dilemma pile');
    else if (a.to) push(DESTINATION_TEXT[a.to]);
  }
  if (check) clauses.push(check);
  return clauses.join('; ') || 'no effect';
}

const PLACE_OPS: Partial<Record<PersonnelOp, true>> = {
  remove: true,
  takeCommand: true,
  holdInCore: true,
  returnToHand: true,
  topOfDeck: true,
};

/**
 * The actions of a play's records (#2059), in play order, then the fetch and the dilemma's own
 * destination: a return to the dilemma pile, a place, or the overcome beneath the mission, last. A
 * `label`, a choice the player made, a roll and the modifiers are no action. `destination`: none for a
 * part of a play, such as the selects of a pending choice. The records of a placed dilemma's `dilemma.overcome` hook
 * (#2087, `afterOvercome`), such as Tragic Turn's kill, follow the overcome.
 */
function actionsOf(
  records: ReadonlyArray<PlayEffect>,
  personnelIds: ReadonlyArray<string | undefined>,
  destination?: PileDestination,
  change: ReturnType<typeof stackChangeOf> = {},
  shipIds: ReadonlyArray<string | undefined> = [],
): PileAction[] {
  const ids = (ks: number[]) => ks.map((k) => personnelIds[k]).filter((id): id is string => !!id);
  const preventedOf = (e: PlayEffect) => ({
    ...('prevented' in e && e.prevented?.length ? { prevented: ids(e.prevented) } : {}),
    ...('cannotBeStopped' in e && e.cannotBeStopped?.length ? { cannotBeStopped: ids(e.cannotBeStopped) } : {}),
  });
  const actions: PileAction[] = [];
  const after: PileAction[] = [];
  for (const e of records) {
    const to = e.afterOvercome ? after : actions;
    if (e.op === 'select') to.push({ kind: 'select', ids: ids(e.ks) });
    else if (e.op === 'check') {
      to.push({
        kind: 'check',
        ids: ids(e.ks),
        met: ids(e.ks.filter((_, i) => e.met[i])),
        text: e.text,
        ...(e.subject ? { subject: e.subject } : {}),
      });
    } else if (e.op === 'stop' || e.op === 'kill' || e.op === 'brig') to.push({ kind: e.op, op: e.op, ids: ids(e.ks), ...preventedOf(e) });
    else if (e.op === 'join') to.push({ kind: 'join', op: 'join', ids: ids(e.ks) });
    else if (e.op === 'aboard' || e.op === 'joinFromShip') {
      const ship = shipIds[e.ship];
      to.push({ kind: 'exchange', op: e.op, ids: ids(e.ks), ...(ship ? { ship } : {}) });
    } else if (PLACE_OPS[e.op] && isResolveOp(e)) to.push({ kind: 'place', op: e.op, ids: ids(e.ks), ...preventedOf(e) });
  }
  if (change.fetched) actions.push({ kind: 'place', ids: [], fetched: change.fetched.title });
  if (destination === 'under') actions.push({ kind: 'overcome', ids: [] });
  else if (destination === 'pileBottom')
    actions.push({ kind: 'return', ids: [], ...(change.endsStack ? { endsStack: true as const } : {}) });
  else if (destination) actions.push({ kind: 'place', ids: [], to: destination });
  return [...actions, ...after];
}

/** Is `a` the end of a dilemma: its fetch, or where it goes? */
const isEndAction = (a: PileAction): boolean =>
  a.kind === 'overcome' || a.kind === 'return' || (a.kind === 'place' && (!!a.to || !!a.fetched));

/**
 * A list of actions in its three parts (#2087): the dilemma's own actions, its end (`isEndAction`), and the actions
 * after its overcome, those of a placed dilemma's `dilemma.overcome` hook.
 */
function partsOf(list: ReadonlyArray<PileAction>) {
  const start = list.findIndex(isEndAction);
  if (start === -1) return { body: list, ends: [], after: [] };
  let end = start;
  while (end < list.length && isEndAction(list[end])) end++;
  return { body: list.slice(0, start), ends: list.slice(start, end), after: list.slice(end) };
}

const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((id) => typeof id === 'string');
const PLACE_TO: ReadonlyArray<unknown> = ['core', 'placedOn', 'pileTop'];

/** Is `value` a `PileAction` (#2059), as a save holds the progress of a Resolve? */
export function isPileAction(value: unknown): value is PileAction {
  if (!value || typeof value !== 'object') return false;
  const a = value as Record<string, unknown>;
  return (
    (PILE_ACTION_KINDS as ReadonlyArray<unknown>).includes(a.kind) &&
    isIds(a.ids) &&
    (a.op === undefined || (RESOLVE_OPS as ReadonlyArray<unknown>).includes(a.op)) &&
    (a.met === undefined || isIds(a.met)) &&
    (a.text === undefined || typeof a.text === 'string') &&
    (a.subject === undefined || typeof a.subject === 'string') &&
    (a.to === undefined || PLACE_TO.includes(a.to)) &&
    (a.fetched === undefined || typeof a.fetched === 'string') &&
    (a.endsStack === undefined || a.endsStack === true) &&
    (a.prevented === undefined || isIds(a.prevented)) &&
    (a.cannotBeStopped === undefined || isIds(a.cannotBeStopped)) &&
    (a.ship === undefined || typeof a.ship === 'string')
  );
}

/** Is `value` a `PreventedAction` (#2076), as a save holds it? */
export function isPreventedAction(value: unknown): value is PreventedAction {
  if (!value || typeof value !== 'object') return false;
  const a = value as Record<string, unknown>;
  return (
    typeof a.index === 'number' &&
    Number.isInteger(a.index) &&
    a.index >= 0 &&
    (RESOLVE_OPS as ReadonlyArray<unknown>).includes(a.op) &&
    isIds(a.ids) &&
    (a.instead === undefined ||
      a.instead === 'stop' ||
      a.instead === 'placeOnThis' ||
      a.instead === 'killRandomPresent' ||
      a.instead === 'remove' ||
      a.instead === 'topOfDeck')
  );
}

/**
 * The recorded outcomes of the applied checks (#2059), fed back in call order, as `picksFrom` feeds the
 * roll: the n-th check of the play takes the n-th applied check, read as who of its `ks` met it. A check
 * past the applied ones reads the table.
 */
function checksFrom(input: PileResolveInput, applied: ReadonlyArray<PileAction>) {
  const recorded = applied.filter((a) => a.kind === 'check');
  let call = 0;
  return (ks: number[]): boolean[] | undefined => {
    const a = recorded[call++];
    return a && ks.map((k) => (a.met ?? []).includes(input.personnelIds[k] ?? ''));
  };
}

/** The op each choice of the play fed (#1593): the first personnel effect after it that hits one of its picks. */
function fedOps(kept: PlayEffect[]): (PileResolveOp | undefined)[] {
  return kept.flatMap((e, i) => {
    const ks = isChoice(e) ? e.ks : null;
    if (!ks) return [];
    // An exclusion (#2690) feeds no action: the personnel it leaves out is the one no action of it touches.
    if (isChoice(e) && e.exclude) return [undefined];
    const fed = kept.slice(i + 1).find((f) => isResolveOp(f) && f.ks.some((k) => ks.includes(k)));
    return [fed && isResolveOp(fed) ? fed.op : undefined];
  });
}

/** Has the player already handled `id` by hand for `op`: out of the row, or where `op` puts it? */
function handled(input: PileResolveInput, id: string | undefined, op: PileResolveOp | undefined): boolean {
  if (!id) return false;
  const where = input.where(id);
  return where.at !== 'row' || (op !== undefined && isDone(op, where));
}

/**
 * The player's choice for one play (#1593): each `playerChooses` call takes the candidates the player
 * already handled by hand for the op it feeds (`ops`, from the model's own play, never shown), then the
 * selected candidates no earlier call took (the selected first when they are the recorded choice, `input.chosen`), up to its count or the size of its pool. A call that gets
 * fewer goes into `short`; `taken` holds every card id a call took.
 */
function choiceOf(input: PileResolveInput, ops: (PileResolveOp | undefined)[], excludes: boolean[] = []) {
  const short: { op: PileResolveOp | undefined; missing: number; pool: string[]; exclude?: true }[] = [];
  const taken = new Set<string>();
  let call = 0;
  const chooses = (count: number, pool: number[], optional?: true): number[] => {
    const exclude = excludes[call];
    const op = ops[call++];
    const need = Math.min(count, pool.length);
    const idOf = (k: number) => input.personnelIds[k];
    // A choice the player may decline (#3310) takes every selected personnel of its pool, however many, and the play
    // judges them; none is the decline, never short.
    if (optional) {
      const ks: number[] = [];
      for (const id of input.selected ?? []) {
        const k = input.personnelIds.indexOf(id);
        if (k !== -1 && pool.includes(k) && !ks.includes(k) && !taken.has(id)) ks.push(k);
      }
      ks.forEach((k) => taken.add(idOf(k) ?? ''));
      return ks;
    }
    const ks: number[] = [];
    const byHand = () => pool.filter((k) => !taken.has(idOf(k) ?? '') && handled(input, idOf(k), op) && !ks.includes(k));
    const bySelection = () => {
      for (const id of input.selected ?? []) {
        const k = input.personnelIds.indexOf(id);
        if (ks.length < need && k !== -1 && pool.includes(k) && !ks.includes(k) && !taken.has(id)) ks.push(k);
      }
    };
    if (input.chosen) bySelection();
    // A personnel handled by hand is no exclusion (#2690): the player makes that one with the row selection only.
    if (!exclude) ks.push(...byHand().slice(0, need - ks.length));
    if (!input.chosen) bySelection();
    ks.forEach((k) => taken.add(idOf(k) ?? ''));
    if (ks.length < need)
      short.push({
        op,
        missing: need - ks.length,
        pool: pool.map(idOf).filter((id): id is string => !!id && !taken.has(id)),
        ...(exclude ? { exclude } : {}),
      });
    return ks;
  };
  return { chooses, short, taken };
}

/**
 * The random picks of a play from card ids (#1594): each select takes its list of `picks`, the ids in its pool, up to its
 * count. With `roll` (#2077), a select past `picks` takes the roll of `roll.rolled` at its place, rolled with `roll.rand`
 * the first time a play reaches it; without it, such a select picks nobody.
 */
function picksFrom(input: PileResolveInput, picks: ReadonlyArray<ReadonlyArray<string>>, roll?: { rand: Rand; rolled: string[][] }) {
  let call = 0;
  return (count: number, pool: number[]): number[] => {
    const at = call++;
    if (roll && at >= picks.length && !roll.rolled[at - picks.length]) {
      const rest = pool.slice();
      const ks: number[] = [];
      while (ks.length < count && rest.length) ks.push(rest.splice(Math.floor(roll.rand() * rest.length), 1)[0]);
      roll.rolled[at - picks.length] = ks.map((k) => input.personnelIds[k] ?? '');
    }
    return ((at < picks.length ? picks[at] : roll?.rolled[at - picks.length]) ?? [])
      .map((id) => input.personnelIds.indexOf(id))
      .filter((k) => pool.includes(k))
      .slice(0, count);
  };
}

/**
 * The roll at the reveal of `row` (#1594, #1628): the card ids each random select of its own play picks,
 * rolled with `rand`, in call order. Undefined when the play makes no such select (a select with a `why`,
 * as Chula: The Game's, is not its own). A selection "until" (`selectUntil`, #3116) keeps the personnel
 * it selected, not the rest of the order, so every reader of the picks reads them as the selected personnel. The page rolls it before the `flip` that takes the reveal
 * snapshot, and the snapshot keeps it.
 */
export function pileRevealPicksOf(
  row: LabelRow,
  attempt: PileAttempt,
  input: Pick<PileResolveInput, 'personnelIds' | 'revealed' | 'rest'> & { rand: Rand; keep?: ReadonlyArray<ReadonlyArray<string>> },
): string[][] | undefined {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  if (!model) return undefined;
  const picked: string[][] = [];
  // `keep` (#2524): the old roll, which each select of the dilemma's own text takes again in order, so only the
  // opponent's choice made random (`botChoice`), and a pick no longer eligible (#2611), roll.
  let kept = 0;
  const picks = (count: number, pool: number[], botChoice?: true): number[] => {
    if (input.keep && !botChoice && kept < input.keep.length) {
      const old = input.keep[kept++];
      const ks = old
        .map((id) => input.personnelIds.indexOf(id))
        .filter((k) => pool.includes(k))
        .slice(0, count);
      // A pick that left the pool (#2611, a personnel Shrouded in Light excluded) is rolled again from the rest of it,
      // and the other picks stay.
      const rest = pool.filter((k) => !ks.includes(k));
      if (ks.length >= Math.min(count, pool.length)) {
        picked.push([...old]);
        return ks;
      }
      while (ks.length < count && rest.length) ks.push(rest.splice(Math.floor(input.rand() * rest.length), 1)[0]);
      picked.push(ks.map((k) => input.personnelIds[k] ?? ''));
      return ks;
    }
    const rest = pool.slice();
    const ks: number[] = [];
    while (ks.length < count && rest.length) ks.push(rest.splice(Math.floor(input.rand() * rest.length), 1)[0]);
    picked.push(ks.map((k) => input.personnelIds[k] ?? ''));
    return ks;
  };
  const { own } = recordPlay(withRevealedCost(attempt, model, input.revealed ?? []), model, modelsOf(input.rest ?? []), { picks });
  if (!picked.length) return undefined;
  // `picks` gave a selection "until" the order of its whole pool, before the selection ended.
  const orders = own.flatMap((e) => (e.op === 'select' && e.order ? [e.ks.map((k) => input.personnelIds[k] ?? '')] : []));
  return picked.map((ids) => orders.find((o) => o.length && o.every((id, i) => ids[i] === id)) ?? ids);
}

/**
 * The opponent's choices of personnel of `row`'s own play still to come (#2524): each `botChooses` call whose actions
 * the Resolve has not applied yet (`input.applied`), with its `count` and its `pool` as card ids. Rousing Reminiscence's
 * "When a dilemma … requires an opponent to choose any number of your personnel" reads it. The play is the Resolve's,
 * with the kept roll, the applied checks and the prevented actions; empty for a title with no model.
 */
export function pileBotChoicesOf(row: LabelRow, attempt: PileAttempt, input: PileResolveInput): { count: number; pool: string[] }[] {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  if (!model) return [];
  const applied = input.applied ?? [];
  const prevented = input.prevented ?? [];
  const { kept } = recordPlay(withRevealedCost(attempt, model, input.revealed ?? []), model, modelsOf(input.rest ?? []), {
    ...(input.revealPicks ? { picks: picksFrom(input, input.revealPicks) } : {}),
    ...(applied.length ? { checks: checksFrom(input, applied) } : {}),
    ...(prevented.length
      ? { prevented: (op: PersonnelOp, k: number) => prevented.some((p) => p.op === op && p.ids.includes(input.personnelIds[k] ?? '')) }
      : {}),
  });
  return kept.flatMap((e, i) =>
    e.op === 'botChooses' && actionsOf(kept.slice(0, i), input.personnelIds).length >= applied.length
      ? [{ count: e.count, pool: e.pool.map((k) => input.personnelIds[k]).filter((id): id is string => !!id) }]
      : [],
  );
}

/**
 * Whether `row`'s own play still makes a random selection of personnel (#2690): a `select` of its own that is not a
 * random order. Lying in Wait's "When a personnel is about to be randomly selected by a dilemma" reads it. The play is
 * the Resolve's, with the kept roll; false for a title with no model.
 */
export function pileRandomSelectsOf(row: LabelRow, attempt: PileAttempt, input: PileResolveInput): boolean {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  if (!model) return false;
  const { kept } = recordPlay(withRevealedCost(attempt, model, input.revealed ?? []), model, modelsOf(input.rest ?? []), {
    ...(input.revealPicks ? { picks: picksFrom(input, input.revealPicks) } : {}),
  });
  return kept.some((e) => e.op === 'select' && !e.order);
}

/**
 * The stops the placed dilemmas' `dilemma.aboutToFace` hooks make before `row` is faced (#2185), rolled with `rand`:
 * each with the placed dilemma that made it (`why`) and the card ids, in play order. Step 3.g, "When . . . about to face
 * . . . dilemma" triggers process, after the cost check of 3.f (Rulebook v4, Glossary › attempting missions, p. 16): a
 * dilemma overcome over the spend, returned to the pile, or with no one left to face it gives none. Empty for a title
 * with no model. The page rolls it before the `flip` that reveals `row`, and the table applies the stops before it
 * takes the reveal snapshot; the label and the Resolve then play with `hooksDone`, so the hooks do not act twice.
 */
export function pileFaceHooksOf(
  row: LabelRow,
  attempt: PileAttempt,
  input: Pick<PileResolveInput, 'personnelIds' | 'revealed' | 'rest'> & { rand: Rand },
): { by: string; ids: string[] }[] {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  if (!model) return [];
  const all: PlayEffect[] = [];
  // The top card alone: the hooks run again before each dilemma of `rest`, and an effect's `title` does not tell those
  // of a later copy of the same title from the top's (#2187, three Chula: Echoes stopped three for one Quantum Filament).
  playPileStack(withRevealedCost(attempt, model, input.revealed ?? []), [model], input.rand, undefined, 0, { effects: (e) => all.push(e) });
  return all.flatMap((e) =>
    e.title === model.title && e.hook && e.op === 'stop' && e.why && e.ks.length
      ? [{ by: e.why, ids: e.ks.map((k) => input.personnelIds[k] ?? '') }]
      : [],
  );
}

/**
 * The Resolve of a dilemma overcome over the spend at its reveal (#1760): no effect, it goes beneath the
 * mission, and the rest of the stack with it. "Overcome with the 2 after it: Stakoron II raised the cost
 * past the spend".
 */
function overcomeResolve(source: string, input: PileResolveInput): PileResolve {
  const reason = `${source} raised the cost past the spend`;
  const after = input.rest?.length ?? 0;
  return {
    resolvable: true,
    preview: `Overcome${after ? ` with the ${after} after it` : ''}: ${reason}`,
    changes: [],
    done: [],
    byTable: [],
    actions: [{ kind: 'overcome', ids: [] }],
    destination: 'under',
    overcome: { reason },
  };
}

/**
 * The Resolve of `row`, the revealed top card, when the group of `attempt` faces it (#1588). `attempt` is
 * the snapshot's group, with the attempt's spend, as `pileLabelOf` takes it; the cost of `revealed` counts
 * as spent, and the play faces the `rest` after it, as the label's does. No Resolve, with a reason, for a
 * title the registry lacks, a choice the table cannot make (`DilemmaModel.noChoice`, `playerChoice`), one
 * that moves personnel or takes the ship, and one with a roll the reveal does not keep (`UNKEPT_ROLL`).
 *
 * Where the player chooses personnel (#1593), the preview and the press play with `input.selected` as
 * the choice (`choiceOf`). Until every call has its personnel, and while a selected personnel is one no
 * call takes, the Resolve is `pending`: the preview reads the task, "Choose 1 personnel to be stopped",
 * and there are no changes. The model's own pick is never shown.
 *
 * The play is the label's seeded play, so the personnel a rule picks are the label's. Every random select
 * of the dilemma's own play takes `input.revealPicks`, the roll the reveal kept (#1594, #1628), and never
 * rolls, so the preview, a reload and the press agree: the preview goes step by step in counts, "1 of 3
 * has Strength > 6: stops 1", or "Choose 1 of the selected to be stopped" while a choice is pending (#1632).
 * A play that selects at random with no kept roll has no Resolve. With the attempted mission's cost change
 * (#1760), a dilemma revealed past the spend is overcome, with the rest of the stack (`overcomeResolve`).
 * The pool of a select is the snapshot's
 * group, so a selected personnel the player stopped by hand since the reveal stays selected, and counts
 * as already stopped.
 */
export function pileResolveOf(row: LabelRow, attempt: PileAttempt, input: PileResolveInput): PileResolve {
  const model = row?.originalName ? modelOf(row.originalName) : undefined;
  if (!model) return { resolvable: false, reason: 'the bot has no model of this dilemma' };
  const played = withRevealedCost(attempt, model, input.revealed ?? []);
  const rest = modelsOf(input.rest ?? []);
  const rolled = !!input.revealPicks || !!input.rand;
  // A fresh reader of the kept roll, and of the applied checks (#2059), for each play. The selects past the kept roll
  // that `input.rand` rolls (#2077) are rolled once, and every play reads the same picks.
  const applied = input.applied ?? [];
  const prevented = input.prevented ?? [];
  const branch: string[][] = [];
  const keptPicks = input.rand ? { rand: input.rand, rolled: branch } : undefined;
  const kept = () => ({
    ...(rolled ? { picks: picksFrom(input, input.revealPicks ?? [], keptPicks) } : {}),
    ...(applied.length ? { checks: checksFrom(input, applied) } : {}),
    ...(prevented.length
      ? { prevented: (op: PersonnelOp, k: number) => prevented.some((p) => p.op === op && p.ids.includes(input.personnelIds[k] ?? '')) }
      : {}),
    ...(input.chosen ? { chosenBefore: (input.selected ?? []).map((id) => input.personnelIds.indexOf(id)).filter((k) => k !== -1) } : {}),
  });
  // A model that reads its requirements skill by skill does not see the player's change of them (#2400).
  let unread = false;
  const modelPlay = recordPlay(played, model, rest, { ...kept(), requirementsUnread: () => (unread = true) });
  if (unread) return { resolvable: false, reason: REQUIREMENTS_UNREAD };
  if (played.faceSelectionChanges?.includes('randomIsPlayerChoice') && modelPlay.kept.some((e) => e.op === 'select' && e.order))
    return { resolvable: false, reason: RANDOM_ORDER_CHOSEN };
  // A mission that raised the cost past the spend (#1760): the dilemma and the rest are overcome.
  if (played.missionCost && modelPlay.own.some((e) => e.op === 'overcome')) return overcomeResolve(played.missionCost.source, input);
  if (model.noChoice) return { resolvable: false, reason: model.noChoice };
  const modelReason = noResolveReason(modelPlay.kept, rolled);
  if (modelReason) return { resolvable: false, reason: modelReason };

  // A play where the player chooses plays again with the player's choice: the model's pick only finds
  // the op each choice feeds, and never shows.
  const choiceOps = modelPlay.kept.some(isChoice) ? fedOps(modelPlay.kept) : null;
  const choice =
    choiceOps &&
    choiceOf(
      input,
      choiceOps,
      modelPlay.kept.filter(isChoice).map((e) => !!e.exclude),
    );
  const preview = choice ? recordPlay(played, model, rest, { chooses: choice.chooses, ...kept() }) : modelPlay;
  const previewReason = noResolveReason(preview.kept, rolled);
  if (previewReason) return { resolvable: false, reason: previewReason };
  // A chosen exchange that is not legal (#3310): the play declined it, and the Resolve waits for a legal one or none.
  const refused = preview.kept.find((e) => isChoice(e) && !!e.refused);
  if (choice) {
    const stray = (input.selected ?? []).filter((id) => !choice.taken.has(id));
    if (choice.short.length || stray.length || refused) {
      // A pool of the rolled selection reads "of the selected", with no names (#1632): the row's marks show who.
      const rolledIds = new Set(rolled ? stepsOf(actionsOf(preview.own, input.personnelIds)).selects.flat() : []);
      const tasks = choice.short.map((c) => {
        // "the player who commands the eligible personnel excludes one from that selection" (#2690, Lying in Wait).
        if (c.exclude) return `Exclude ${c.missing} personnel from the selection`;
        const whom = rolled && c.pool.length && c.pool.every((id) => rolledIds.has(id)) ? 'of the selected' : 'personnel';
        return `Choose ${c.missing} ${whom}${c.op ? ` to be ${PAST[c.op]}` : ''}`;
      });
      if (refused?.op === 'playerChooses' && refused.refused) tasks.push(capitalize(refused.refused));
      if (stray.length)
        tasks.push(`${stray.length === 1 ? 'A selected personnel' : `${stray.length} selected personnel`} cannot be chosen`);
      const refusedPool =
        refused && isChoice(refused) ? refused.pool.map((k) => input.personnelIds[k]).filter((id): id is string => !!id) : [];
      const candidates = Array.from(new Set([...choice.short.flatMap((c) => c.pool), ...refusedPool]));
      return { resolvable: true, preview: tasks.join('; '), changes: [], done: [], byTable: [], pending: { candidates } };
    }
  }
  const previewDestination = destinationOf(model, preview.kept);
  const previewChange = stackChangeOf(model, preview.kept);
  // The applied actions stay as they were applied (#2059): only the actions after them read the play.
  const fromPlay = actionsOf(preview.kept, input.personnelIds, previewDestination, previewChange, input.shipIds);
  // The end of the dilemma (the fetch, the return, the place, the overcome) always follows (#2070): a gain at a moment
  // can make the re-play take fewer actions than the applied ones, and the dilemma still goes where it goes. The
  // actions after the overcome (#2087) follow it.
  const play = partsOf(fromPlay);
  const done = partsOf(applied);
  const actions = [
    ...applied,
    ...play.body.slice(done.body.length),
    ...play.ends.slice(done.ends.length),
    ...play.after.slice(done.after.length),
  ];
  const previewResult = reconcile(actions, input);
  // An optional choice declined (#3310): the preview names the other outcome, "Stops 3 (or select 3 personnel aboard
  // U.S.S. Enterprise to exchange)", and the Resolve reports its candidates.
  const declined = preview.kept.find((e) => isChoice(e) && !!e.optional && !e.ks.length);
  const offered = declined && isChoice(declined) ? declined : null;
  const offerShips = offered ? Array.from(new Set(offered.pool.map((k) => aboardShipOf(played, k)))) : [];
  const offer = offered
    ? ` (or select ${offered.count} personnel aboard ${offerShips.length === 1 ? (played.aboardShips?.[offerShips[0]]?.name ?? 'your ship') : 'one ship'} to exchange)`
    : '';
  const effects = `${previewOf(played, preview.own, previewResult.done, rolled)}${offer}`;
  const previewModifiers = changedModifiers(played, preview.modifiers, input.personnelIds);
  const before = pileModifiersOf(played.modifiers ?? {}, input.personnelIds);
  const group = groupOf(played);
  const nameOf = (id: string) => group[input.personnelIds.indexOf(id)]?.name ?? 'a personnel';
  // A Resolve that changes the modifiers names them (#1598), in place of "No effect".
  const previewClause = modifiersClause(before, previewModifiers, nameOf);
  const withClause = !previewClause ? effects : effects === 'No effect' ? capitalize(previewClause) : `${effects}; ${previewClause}`;
  return {
    resolvable: true,
    preview: withDestination(withClause, previewDestination, previewChange),
    actions,
    destination: previewDestination,
    ...previewChange,
    ...previewResult,
    ...(rolled ? { steps: stepsOf(actions) } : {}),
    ...(offered ? { optional: { candidates: offered.pool.map((k) => input.personnelIds[k]).filter((id): id is string => !!id) } } : {}),
    ...(branch.length ? { branchPicks: [...(input.revealPicks ?? []).map((p) => [...p]), ...branch] } : {}),
    ...(previewModifiers ? { modifiers: previewModifiers } : {}),
    ...(previewClause ? { modifiersClause: previewClause } : {}),
    ...(choice && preview.label && modelPlay.kept.some((e) => isChoice(e) && e.exclude) ? { label: preview.label } : {}),
  };
}
