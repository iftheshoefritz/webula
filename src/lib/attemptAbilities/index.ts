// The abilities a card uses while it attempts a mission (#1835): "While this personnel is attempting a mission, you
// may make the ship he is aboard Weapons +5 until the end of this mission attempt. If you do this, he is killed at
// the end of this turn. You may do this only once each turn." One row per ability, by whole title (`cardTitleOf`),
// plain data: its text, a condition on the attempted mission, a use limit, and its steps. The rows are in the card
// definitions (`src/lib/cards/`, #1999), built with `usedInAttempt` of `cards/actionAbilities.ts`.
//
// The steps of today:
// - `modify`: a change of numbers for the rest of the attempt, to the card itself (`self`), to the ship it is aboard
//   (`itsShip`), or to one personnel of the attempting group the player chooses (`chosenPersonnel`, one offer per
//   unstopped personnel). The use keeps it on `Attempt.timed`, so the attribute readers add it and `endAttempt` ends
//   it; a change of a `facingDilemma` row ends earlier, with its dilemma (`TimedChange.untilDilemma`).
// - `gain` (#1958, #2331): the verb gain, a set of a characteristic until an end. The card itself (`self`) or a chosen
//   personnel of the group (`chosenPersonnel`) gains one level of the value of its "choose a value" selector (`of`,
//   `ChooseValueOf`): `skillItHas`, a skill it already has, the player's pick among `gainSkillOptionsOf`. The use sets
//   it on `Attempt.timed` as a `TimedChange` with `skills` (`setUntil` of `game/stop.ts`), so it ends as a `modify`
//   change ends. Rulebook v4, Play and Draw Cards › Skills, p. 9: "New skills that are gained are not "listed skills".
//   If a personnel gains a skill he or she already has, it increases his or her level of that skill." The use's log
//   entry keeps the name `skill` of the kind it replaced, and gives the event `skillGained`.
// - `modify` with `by: 'discardedCost'` (#2085): each number of `changes` is multiplied by the printed cost of the
//   cards the use's cost discarded, read before the payment, so Mardel Overseer's "discard a personnel from hand to add
//   his or her cost to this personnel's attributes" is `PERSONNEL_PLUS(1)` by that cost. The use stores the resolved
//   numbers on its `TimedChange` and its log entry.
// - `replace` (#2085): "replace your Drone present with a Drone from your discard pile". One offer per unstopped
//   personnel of the attempting group with the keyword (read on the table, with its keyword changes), while the
//   discard pile holds a personnel with it (its printed keyword: a card in the discard pile is in no play). The use
//   takes the player's pick from the discard pile: the replacement takes the replaced card's place, unstopped, and the
//   replaced card goes to the discard pile. Rulebook v4, Glossary › replace, p. 19: "When one card replaces another,
//   any effects that were about to happen to the original card are transferred to the replacement. ... A dilemma
//   selects your Drone present (and will later kill that Drone), then you decide to use the Borg Queen to replace that
//   Drone. The new replacement Drone joins the mission attempt in progress, and is still killed as the original Drone
//   would have been." So every pending reference of the revealed dilemma's snapshot to the replaced card names the
//   replacement. A change already on `Attempt.timed` stays with the replaced card: it took effect, it was not "about to
//   happen". "Exchange" (Glossary, p. 18) is another rule, and no row models it.
// - `killAtEndOfTurn`: a delayed trigger, "he is killed at the end of this turn". The use's log entry sets it up;
//   the card's delayed trigger row, next to the ability in its definition (`killedAtEndOfTurn` of
//   `src/lib/triggers/titles/delayed.ts`), offers the kill at the end of the turn, from that entry (`afterAbility`),
//   once.
// - `examine` (#2194, #2307): the verb examine of the effect steps, with their selector (`ExamineOf`). Julian Bashir
//   Displaced Doctor's "you may examine the top card of the dilemma stack. If you do, cards you own cannot use their
//   abilities when that dilemma is about to be revealed" is the `dilemmaStack` selector with `top`, the one selector an
//   attempt ability offers today. Offered only at step 3.b of a bot attempt (`aboutToRevealEventOf`), while the top
//   card is face down and unrevealed. The use changes nothing on the table: its log entry records the card's id
//   (`dilemmaId`, with `examinedTop`), never its name, and the page shows the card to the player alone (Glossary ›
//   examine, p. 17: "that card is shown only to that player").
// - `cannotUseAbilities` (#2312): "cards you own cannot use their abilities" for a scope, a step of its own the
//   definition composes after the examine. Its scope `examinedAboutToBeRevealed`: when the dilemma the use examined is
//   about to be revealed, the 3.b offers of the cards the player owns are not offered for that dilemma
//   (`aboutToRevealTriggersOf`), read from the use's log entry and the row's steps.
//
// A row may need its card to be present with others (#2194, #2312, `presentWith`): "if he is present with three of your
// personnel who each have a cost of 2", `count` unstopped personnel of the attempting group other than the card itself
// that pass a card test (`DownloadTest`, OR-ed across the list by `downloadTakes`). Its costs are printed costs: a cost
// modifier changes the cost of a play, not a card in play.
//
// The source: by default (`self`) the card is an unstopped personnel of the attempting group (the away team at a
// planet mission, the crew of the attempting ship at a space mission); a `core` row's card is in the core, and its
// change goes to a chosen personnel of the group, "your personnel" facing the dilemma (#1956). A `hand` row (#2401) is
// an interrupt in the hand, "When your personnel is attempting a mission, …": "Interrupts will indicate when they can be
// used by using the word "when" (meaning the interrupt can only be played when the indicated trigger occurs)" (Play and
// Draw Cards, p. 8), and the trigger here is a state, so it is offered for the whole attempt, as a `self` row is. Its
// use plays the interrupt to the discard pile: "An interrupt is a card representing an important occurrence, which you
// destroy (place in your discard pile) after you play it. Interrupts have no cost." (Types of Cards › Interrupt, p. 5).
// Its change goes to a chosen personnel of the group, or to each one it names (`involved`), never to the card itself.
//
// The window (#1956), as the Glossary times both in step 3h of "attempting missions" (p. 17): `attempting`, the whole
// attempt, the default; or `facingDilemma`, "While your personnel is facing a dilemma, you may …", from the reveal of
// the top card of the stack in `'face'` until that dilemma leaves the top of the stack ("is no longer being faced",
// Glossary › "dilemmas", p. 17). A "While" row has no limit: each use is its own, with its own cost. A later "When …
// facing a dilemma" row may need a per-dilemma limit; the use's log entry records the faced dilemma's id for it.
//
// A row may have a `cost` (#1957), a list of cost steps (`src/lib/costSteps.ts`), which the use pays with the same code
// as an order's: "place a [Fed] card from hand on this event to …". Absent: no cost.
//
// The attempted mission passes the condition in either window. It imports no React and no reducer.

import { cardTitleOf } from '../cardTitle';
import type { Cost } from '../costSteps';
import { indexOf } from '../cards';
import type { ChooseValueOf, DownloadTest, ExamineOf } from '../effectSteps';
import type { AmountQuantity } from '../modifiers/model';
import type { MissionQuery } from '../tableView';
import type { UseLimit } from '../useLimit';

/** A change of numbers for the rest of the attempt, to the card itself, the ship it is aboard, or a chosen personnel. */
export interface ModifyStep {
  kind: 'modify';
  /**
   * The card itself, the ship it is aboard, a chosen personnel, or (#2401) `involved`: each unstopped personnel of the
   * attempting group that passes the ability's `who`, "each of your [AU][Pa] personnel".
   */
  target: 'self' | 'itsShip' | 'chosenPersonnel' | 'involved';
  changes: Partial<Record<AmountQuantity, number>>;
  /**
   * Each number of `changes` times the printed cost of the cards the use's cost discarded (#2085); or (#2401) times the
   * cards of the core that pass `perCoreCard`, at most `max`: "+1 for each Assault or Maneuver event in your core
   * (limit +5)". Absent: as written.
   */
  by?: 'discardedCost' | PerCoreCard;
}

/** "For each Assault or Maneuver event in your core (limit +5)" (#2401): the cards of the core that pass `test`, at most `max`. */
export interface PerCoreCard {
  perCoreCard: DownloadTest[];
  max?: number;
}

/** "Replace your Drone present with a Drone from your discard pile" (#2085): a personnel with `keyword`, both. */
export interface ReplaceStep {
  kind: 'replace';
  keyword: string;
}

/**
 * The verb gain (#2331, Play and Draw Cards › Skills, p. 9): "make that personnel gain a skill he or she already has",
 * one more level of the value `of` picks for the target.
 */
export interface GainStep {
  kind: 'gain';
  target: 'self' | 'chosenPersonnel';
  /**
   * The value gained, a selector of the shared "choose a value": a skill the target has (`skillItHas`), or (#2401) a
   * skill of another of the player's personnel that passes a test (`skillOfPersonnel`).
   */
  of: Extract<ChooseValueOf, { kind: 'skillItHas' | 'skillOfPersonnel' }>;
}

/** "He is killed at the end of this turn": a delayed trigger the use sets up. */
export interface KillAtEndOfTurnStep {
  kind: 'killAtEndOfTurn';
}

/** "Examine the top card of the dilemma stack" (#2194, #2307): the verb examine on its selector. */
export interface AttemptExamineStep {
  kind: 'examine';
  of: ExamineOf;
}

/**
 * "Cards you own cannot use their abilities" (#2312) for a scope: `examinedAboutToBeRevealed`, when the dilemma the
 * use's examine examined is about to be revealed.
 */
export interface CannotUseAbilitiesStep {
  kind: 'cannotUseAbilities';
  scope: 'examinedAboutToBeRevealed';
}

export type AttemptAbilityStep = ModifyStep | GainStep | KillAtEndOfTurnStep | ReplaceStep | AttemptExamineStep | CannotUseAbilitiesStep;

/**
 * "Present with three of your personnel who each have a cost of 2" (#2194, #2312): `count` others of the attempting
 * group that pass `test`, by their printed cards.
 */
export interface PresentWith {
  count: number;
  test: DownloadTest[];
}

export interface AttemptAbility {
  /** The title of the card, `cardTitleOf` of its name, the key of the registry. */
  title: string;
  /** Which ability of the card this is, from 0. */
  index: number;
  /** The clause, for the log and the button's title. */
  text: string;
  /** The button's words: "Weapons +5". */
  label: string;
  /** The attempted mission must pass this query ("a [GQ] mission"); absent: any mission. */
  mission?: MissionQuery;
  /** The other unstopped personnel of the attempting group it must be present with (#2194); absent: none. */
  presentWith?: PresentWith;
  /** When the ability may be used (#1956); absent: `attempting`. */
  window?: AttemptAbilityWindow;
  /** Where its card must be (#1956); absent: `self`, the card is an attempting personnel. */
  source?: AttemptAbilitySource;
  /**
   * The personnel of the attempting group the ability names (#2401), by their printed cards: "your Gul or Legate",
   * "your [Kli] personnel". A `chosenPersonnel` target is one of them, an `involved` target each of them. Absent: any.
   */
  who?: DownloadTest[];
  limit?: UseLimit;
  /** What the use costs (#1957), as an order's cost; absent: nothing. */
  cost?: Cost;
  steps: AttemptAbilityStep[];
}

export type AttemptAbilityWindow = 'attempting' | 'facingDilemma';
export type AttemptAbilitySource = 'self' | 'core' | 'hand';

export const windowOf = (a: AttemptAbility): AttemptAbilityWindow => a.window ?? 'attempting';
export const sourceOf = (a: AttemptAbility): AttemptAbilitySource => a.source ?? 'self';

/**
 * Whether a row's source and its change agree (#1956): a `core` row's card attempts nothing, so its change goes to a
 * chosen personnel; a `self` row's change goes to the card or its ship, never to a chosen one. A `replace` step
 * (#2085) chooses its card by its keyword, so it has no target here.
 */
export function attemptAbilityRowValid(a: AttemptAbility): boolean {
  const targets = a.steps.flatMap((s) => (s.kind === 'modify' || s.kind === 'gain' ? [s.target] : []));
  if (sourceOf(a) === 'hand') return targets.length > 0 && targets.every((t) => t === 'chosenPersonnel' || t === 'involved');
  return sourceOf(a) === 'core' ? targets.every((t) => t === 'chosenPersonnel') : !targets.includes('chosenPersonnel') && !targets.includes('involved');
}

/**
 * Every attempt ability: the rows are in the card definitions (`src/lib/cards/`, #1999), next to their card's delayed
 * kill. Read by title in `index` order, which `defineCard` numbers: order across titles does not matter.
 */
export const ATTEMPT_ABILITIES: readonly AttemptAbility[] = indexOf('attemptAbility');

const BY_TITLE = new Map<string, AttemptAbility[]>();
for (const a of ATTEMPT_ABILITIES) {
  const key = a.title.toLowerCase();
  BY_TITLE.set(key, [...(BY_TITLE.get(key) ?? []), a]);
}

/** The attempt abilities of a card, by its name or title, in the order of its text. */
export const attemptAbilitiesOfTitle = (name: string): AttemptAbility[] => BY_TITLE.get(cardTitleOf(name).toLowerCase()) ?? [];

/** The titles of the registry, in the case of the card data, each once: the model backlog's. */
export const ATTEMPT_ABILITY_TITLES: readonly string[] = [...new Set(ATTEMPT_ABILITIES.map((a) => a.title))];

/** Whether an ability makes a personnel gain a skill (#1958, #2331, #2401): one the player picks. */
export const gainsSkill = (a: AttemptAbility): boolean => a.steps.some((s) => s.kind === 'gain');

/** The `gain` step of an ability, if any. */
export const gainStepOf = (a: AttemptAbility): GainStep | undefined => a.steps.find((s): s is GainStep => s.kind === 'gain');

/** The `replace` step of an ability (#2085), if any. */
export const replaceStepOf = (a: AttemptAbility): ReplaceStep | undefined => a.steps.find((s): s is ReplaceStep => s.kind === 'replace');

/** The `examine` step of an ability (#2194, #2307), if any. */
export const examineStepOf = (a: AttemptAbility): AttemptExamineStep | undefined => a.steps.find((s): s is AttemptExamineStep => s.kind === 'examine');

/** Whether an ability examines the top card of the dilemma stack (#2194), the one examine an attempt ability offers. */
export const examinesTopDilemma = (a: AttemptAbility): boolean => {
  const of = examineStepOf(a)?.of;
  return of?.kind === 'dilemmaStack' && of.top === true;
};

/** Whether an ability bans the abilities of the player's cards while its examined dilemma is about to be revealed (#2312). */
export const bansAboutToReveal = (a: AttemptAbility): boolean =>
  a.steps.some((s) => s.kind === 'cannotUseAbilities' && s.scope === 'examinedAboutToBeRevealed');

/** Whether an ability sets up the kill at the end of the turn. */
export const killsAtEndOfTurn = (a: AttemptAbility): boolean => a.steps.some((s) => s.kind === 'killAtEndOfTurn');

const QUANTITY_WORDS: Record<AmountQuantity, string> = {
  integrity: 'Integrity',
  cunning: 'Cunning',
  strength: 'Strength',
  range: 'Range',
  weapons: 'Weapons',
  shields: 'Shields',
};

/** The words of a change: "Weapons +5", "attributes +2" for the three personnel attributes alike. */
export function changesText(changes: Partial<Record<AmountQuantity, number>>): string {
  const entries = Object.entries(changes) as [AmountQuantity, number][];
  const sign = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
  const n = changes.integrity;
  if (entries.length === 3 && n !== undefined && changes.cunning === n && changes.strength === n) return `attributes ${sign(n)}`;
  return entries.map(([q, d]) => `${QUANTITY_WORDS[q]} ${sign(d)}`).join(', ');
}
