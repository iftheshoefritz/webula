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
//   Since #2398 the value may be a copy of another personnel's skills, attributes or keywords (`CopyOf`, read by
//   `gainOptionsOf` of the page), and a gain lasts `until` the end of the dilemma, the attempt or the turn.
//   Since #2399 it may be a `GainValue`: every skill the target has, a change of numbers, or "choose one" of several.
//   Since #2563 a `GainValue` may be one named skill with no pick (`namedSkill`, Vulcan Mindmeld's "gain Telepathy"), and
//   a copy may read the personnel placed on the ability's own card (`onThisCard`), read after the cost, so a card the
//   cost placed counts, and take one skill of each of them (`{ each: 'skill' }`), the player's pick per personnel.
// - `lose` (#2399): the verb lose, all the skills of a chosen personnel until an end (`TimedChange.losesSkills`).
//   Since #2610 it may lose one value the player names, a skill or a keyword (`LoseOf`), from the chosen personnel or
//   each `involved` one (`TimedChange.lostSkills`, `lostKeywords`); the pick goes with the gains' (`valuePickStepsOf`).
// - `modify` of `chosenPersonnelShip` (#2563, Helping Hand): the ship the chosen personnel is aboard, the attempting
//   ship at a space mission; at a planet mission the away team is aboard no ship, so a row with it is not offered there.
// - `modify` with `by: 'discardedCost'` (#2085): each number of `changes` is multiplied by the printed cost of the
//   cards the use's cost put in the discard pile, from the hand or (#2599) from in play, read before the payment, so Mardel Overseer's "discard a personnel from hand to add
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
//   happen". "Exchange" (Glossary, p. 17) is another rule: the next step.
// - `exchange` (#2921): the verb of the effect steps, Akorem Laan Misguided Mystic's "exchange one of your [Baj]
//   personnel present with your [Baj] personnel at another mission". One offer per unstopped personnel of the group of
//   the step's affiliation, while the player commands one at another mission; the use takes the player's pick there.
//   The two swap places, unstopped as they were, and the incoming one joins the attempt: "When one card is exchanged
//   for another, any effects that were about to happen to the original card are transferred to the replacement"
//   (Glossary › exchange, p. 17), so the revealed dilemma's snapshot names it, as for a `replace`. Rom Professional
//   Soldier's "exchange two cards in hand with an interrupt beneath your {Ferenginar}" counts its sides (`count`): one
//   offer, to the card itself, while the hand holds that many and a card beneath the mission passes the test; the use
//   takes the player's picks on both sides, and the hand's cards go beneath that mission, the other into the hand.
// - `replace` of a requirement (#2400): "replace all levels of any one skill in that dilemma's requirements with 2
//   Programming", the verb replace on the faced dilemma's requirements (`ReplaceRequirementStep`), not on a card.
// - `changeSelection` (#2528, part 1 of #2523): a change of who makes the selections of the faced dilemma
//   (`SelectionChange`), Overrun's "make each random selection made by that dilemma your choice". The use sets a
//   `TimedChange` keyed to that dilemma with `selection`, with no `untilDilemma`, so it lasts to the end of the attempt;
//   the bot's play of that dilemma reads it (`PileAttempt.faceSelectionChanges`). A `core` row with it offers once, on
//   the faced dilemma, and goes to no personnel. Rousing Reminiscence (#2524) has the other mode, `botChoiceIsRandom`:
//   offered while the dilemma has an opponent's choice still to make, with a personnel facing it (`facedBy`) and the
//   personnel its cost reveals among that choice's pool (`reveal`), until that dilemma ends. Shrouded in Light (#2611)
//   has a third, `excludeChosen`: a `hand` row whose chosen personnel leaves the pool of that dilemma's random
//   selections, until it ends (`TimedChange.excluded`); a pick of the kept roll that did not name him stays. Lying in
//   Wait (#2690) has a fourth, `excludeThenBotChooses`: a `hand` row, one offer on the faced dilemma while its play has a
//   random selection still to make, which makes the next one an exclusion by the player, then the bot's choice.
//   Since #2919 an exclusion may last `until: 'turn'` (Dereth Determined Honatta): it is set on the table's `turnTimed`,
//   and leaves the personnel out of the random selections of each dilemma faced this turn, not only the faced one.
// - `modify` of a requirement (#2919, `ModifyRequirementStep`): "reduce each attribute requirement of that dilemma by 2"
//   (Sinaren), a change of the faced dilemma's attribute requirements until that dilemma ends, which the bot's play of
//   that dilemma reads (`PileAttempt.faceRequirementChanges`), as it reads a requirement replace.
//   Its skill form (#2977, `ModifyRequirementSkillStep`): "subtract one level of that skill from that dilemma's
//   requirements" (Azeni Meressa Resistance Spy), on a skill the requirements name at `atLeast` levels or more.
// - `forbid` (#3018): the verb stop forbidden of the effect steps, on the personnel the cost chose (`CostChooseOf`),
//   "prevent one of your personnel present from being stopped by dilemmas until the end of this turn";
// - `unstop` (#3018): the verb unstop on the personnel the cost chose (`CostChooseOf`), who then attempt;
// - `score` (#2919): the verb score of the effect steps (`ScoreInstruction`) after the change, "then lose 5 points for each
//   mission you have completed" (Dereth Determined Honatta, Sinaren), counted by `scoreStepPoints` as an order's.
// - `killAtEndOfTurn`: a delayed trigger, "he is killed at the end of this turn". The use's log entry sets it up;
//   the card's delayed trigger row, next to the ability in its definition (`killedAtEndOfTurn` of
//   `src/lib/triggers/titles/delayed.ts`), offers the kill at the end of the turn, from that entry (`afterAbility`),
//   once.
// - `examine` (#2194, #2307): the verb examine of the effect steps, with their selector (`ExamineOf`). Julian Bashir
//   Displaced Doctor's "you may examine the top card of the dilemma stack. If you do, cards you own cannot use their
//   abilities when that dilemma is about to be revealed" is the `dilemmaStack` selector with `top`. Offered only at
//   step 3.b of a bot attempt (`aboutToRevealEventOf`), while the top card is face down and unrevealed. The use changes
//   nothing on the table: its log entry records the card's id (`dilemmaId`, with `examinedTop`), never its name, and
//   the page shows the card to the player alone (Glossary › examine, p. 17: "that card is shown only to that player").
//   Triquadric Algorithms' "examine the bottom dilemma in your opponent's dilemma stack" (#2618) is the selector with
//   `bottom`: offered while a dilemma is faced and the bottom card of the stack is a face-down one other than it; its
//   entry records the card's id as `examinedId`, with `examinedBottom`, so `dilemmaId` stays the faced dilemma's.
// - `cannotUseAbilities` (#2312): "cards you own cannot use their abilities" for a scope, a step of its own the
//   definition composes after the examine. Its scope `examinedAboutToBeRevealed`: when the dilemma the use examined is
//   about to be revealed, the 3.b offers of the cards the player owns are not offered for that dilemma
//   (`aboutToRevealTriggersOf`), read from the use's log entry and the row's steps.
//
// A row may need its card to be present with others (#2194, #2312, `presentWith`): "if he is present with three of your
// personnel who each have a cost of 2", `count` unstopped personnel of the attempting group other than the card itself
// that pass a card test (`DownloadTest`, OR-ed across the list by `downloadTakes`). Its costs are printed costs: a cost
// modifier changes the cost of a play, not a card in play. A hand or core row's card is not in the group, so its count
// takes in every personnel there, the target too (Overrun's "ten or more of your [Bor] personnel"). A requirement of the
// chosen target's own company is `targetPresentWith` (#2598): "your personnel present with three [Voy] Treachery
// personnel", "if he or she is present with a Changeling and a Jem'Hadar", each entry counted among the others of the
// group than the target, all of them to hold.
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
// A `hand` row "When your personnel is facing a dilemma, …" (#2398) has the `facingDilemma` window instead: it is offered
// at the moments of the facing, a "When" of `dilemma.action`.
//
// Since #2788 a `self` row's change may go to a chosen personnel of the group instead, the card's ability to another
// personnel present: D'Vela's "While a personnel present is facing a dilemma, … have that personnel gain …", Naomi
// Wildman Obliging Assistant's "your [Voy] personnel present". One offer per unstopped personnel of the group that passes
// the row's `who`, the card itself among them unless `who` leaves it out: "If a card is aboard a ship, it is present with
// any other personnel and equipment aboard the same ship" (Other Important Rules › Present, p. 13). A `group` row's card
// is a ship or an equipment of the attempting group, never a personnel: the attempting ship itself, "a personnel aboard
// this ship" (Columbia The Second Warp Five Ship), or an equipment of the away team or the crew, "your [SF] Leadership
// personnel present" (Vulcan Tricorder), "one personnel or equipment card refers to other personnel and equipment cards"
// (p. 13). Its change goes to a chosen personnel of the group, one offer per one that passes `who`. Since #2969 a `self`
// row's change may go to each personnel of the group that passes `who` (`involved`), the card itself among them if it
// passes: "each of your Treachery personnel present" (Revised Neelix Hedgehog Ops Officer). One offer, to the card.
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
import { SKILLS } from '../missionRequirements';
import type {
  ChooseValueOf,
  DownloadTest,
  ExamineOf,
  HandBeneathExchangeInstruction,
  PlaceTo,
  PresentExchangeInstruction,
  RevealedThisWayOf,
  ForbidStopInstruction,
  ScoreInstruction,
} from '../effectSteps';
import type { SelectionChange } from '../dilemmaBot/pile/model';
import type { AmountQuantity, PersonnelQuantity, SkillsKept } from '../modifiers/model';
import type { Condition, MissionQuery } from '../tableView';
import type { UseLimit } from '../useLimit';

/** A change of numbers for the rest of the attempt, to the card itself, the ship it is aboard, or a chosen personnel. */
export interface ModifyStep {
  kind: 'modify';
  /**
   * The card itself, the ship it is aboard, a chosen personnel, or (#2401) `involved`: each unstopped personnel of the
   * attempting group that passes the ability's `who`, "each of your [AU][Pa] personnel".
   */
  target: 'self' | 'itsShip' | 'chosenPersonnel' | 'involved' | 'chosenPersonnelShip';
  /**
   * An `involved` change that leaves the ability's own card out (#2970): "each of your other [Baj] personnel present". The
   * change names its personnel before the cost is paid, so a card its cost stops is still among them without it.
   */
  another?: true;
  changes: Partial<Record<AmountQuantity, number>>;
  /**
   * Each number of `changes` times the printed cost of the cards the use's cost discarded (#2085); or (#2401) times the
   * cards of the core that pass `perCoreCard`, at most `max`: "+1 for each Assault or Maneuver event in your core
   * (limit +5)"; or (#2399) a count of the table, `ModifyCount`. Absent: as written.
   */
  by?: 'discardedCost' | PerCoreCard | ModifyCount;
  /**
   * How long it lasts (#2399), as a gain's `until`: Common Enemy's "until the end of this mission attempt" from a
   * `facingDilemma` row. Absent: the end of the row's window, the faced dilemma for a `facingDilemma` row.
   */
  until?: GainUntil;
}

/**
 * A count of the table a change is multiplied by (#2399), read when the ability is used, so the change keeps that
 * number for its whole span:
 * - `differentAffiliations`: the different affiliations among the personnel of the attempting group, the target's
 *   "personnel present" (Other Important Rules › Present, p. 13), at most `max`: Common Enemy's "attributes +1 for each
 *   affiliation counted … (limit +8)", Manuele Atoa's "for each different affiliation among your personnel present";
 * - `shipAttribute`: an attribute of the ship the group is aboard, as the table reads it: Relative Dimensions' "add that
 *   ship's Shields to his or her attributes", I.K.S. Lukara's "add this ship's Weapons";
 * - `facedDilemma` (#2599): the printed cost of the faced dilemma, He Speaks in Shale's "add that dilemma's cost to each
 *   of that personnel's attributes".
 * - `cardsOnPaid` (#2799): the cards that were on the cards the use's cost took, counted at the payment, before the move
 *   takes them along, at most `max`: Vorik Unflappable's "destroy your Decay event to make him attributes +1 for each
 *   card that was on that event (limit +4)".
 */
export type ModifyCount =
  | { differentAffiliations: 'present'; max?: number }
  | { shipAttribute: 'range' | 'weapons' | 'shields' }
  | { facedDilemma: 'cost' }
  | { cardsOnPaid: true; max?: number }
  | ModifyWhen;

/**
 * A larger change while a condition holds when the ability is used: `times` times the change, else the change as
 * written. We Are Klingon's "Strength +1 … (or +3 if you command {Kahless})" is `{ strength: 1 }` times 3.
 */
export interface ModifyWhen {
  when: Condition;
  times: number;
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
 * The verb replace on the requirements of the faced dilemma (#2400): "replace all levels of any one skill in that
 * dilemma's requirements with 2 Programming". The player picks the skill among those the dilemma's requirements name
 * (its bold runs, Glossary › dilemmas, p. 17: "A dilemma's requirements are any skills, attributes, or characteristics
 * that appear in **boldface** in its game text"), and every level of it in every branch becomes `level` of `with`,
 * until the end of that dilemma. The use sets a `TimedChange` on the dilemma with `requirement`, which the bot's play
 * of that dilemma reads (`PileAttempt.faceRequirementChanges`). Ascertain, Rule of Acquisition #33; Charles Tucker III
 * Chief Engineer, Dimitri Valtane Science Officer, Perilous Proposal and The Big Picture print it too.
 */
export interface ReplaceRequirementSkillStep {
  kind: 'replace';
  of: Extract<ReplaceOf, { kind: 'dilemmaRequirementSkill' }>;
  /** The skill that takes its place, as `SKILLS` spells it, and its level. */
  with: { skill: string; level: number };
}

/**
 * The attribute form of the requirement replace (#2609): "meet Cunning and Strength requirements of that dilemma using
 * Integrity instead". Each attribute requirement of the faced dilemma on one of `of.attributes` is met by the total of
 * `with.attribute` instead, until the end of that dilemma, with no pick. Rulebook v4, Execute Orders › Checking Mission
 * Requirements, p. 12: "You meet an attribute requirement by totaling all your personnel remaining in the attempt."
 * Team of Ambassadors, Team of Infiltrators and Deleted Subroutines print it.
 */
export interface ReplaceRequirementAttributesStep {
  kind: 'replace';
  of: Extract<ReplaceOf, { kind: 'dilemmaRequirementAttributes' }>;
  /** The attribute whose total meets them. */
  with: { attribute: RequirementAttribute };
}

export type ReplaceRequirementStep = ReplaceRequirementSkillStep | ReplaceRequirementAttributesStep;

/** An attribute of a dilemma's requirements (#2609), in the `Attr` order of the bot's play. */
export type RequirementAttribute = 'Integrity' | 'Cunning' | 'Strength';
export const REQUIREMENT_ATTRIBUTES: readonly RequirementAttribute[] = ['Integrity', 'Cunning', 'Strength'];

/**
 * What a requirement replace replaces: one skill of the faced dilemma's requirements, the player's pick (#2400), or
 * its attribute requirements on the attributes named (#2609).
 */
export type ReplaceOf = { kind: 'dilemmaRequirementSkill' } | { kind: 'dilemmaRequirementAttributes'; attributes: RequirementAttribute[] };

/**
 * The verb gain (#2331, Play and Draw Cards › Skills, p. 9): "make that personnel gain a skill he or she already has",
 * one more level of the value `of` picks for the target. "New skills that are gained are not "listed skills". If a
 * personnel gains a skill he or she already has, it increases his or her level of that skill."
 */
export interface GainStep {
  kind: 'gain';
  /**
   * The card itself, a chosen personnel, or (#2564) `involved`: each unstopped personnel of the attempting group that
   * passes the ability's `who`, every one gaining the one value picked ("make each of your Borg gain a skill …").
   */
  target: 'self' | 'chosenPersonnel' | 'involved';
  /** The value gained (`GainOf`): a value of the shared "choose a value", or a copy of another personnel's (#2398). */
  of: GainOf;
  /**
   * How long it lasts (#2398): `dilemma`, "until the end of that dilemma"; `attempt`, "until the end of this mission
   * attempt"; `turn`, "until the end of the turn". Absent: the end of the row's window, the faced dilemma for a
   * `facingDilemma` row, the attempt otherwise.
   */
  until?: GainUntil;
  /** The gain happens only while this holds when the ability is used (#2398): "if you do not command a completed mission". */
  condition?: Condition;
}

export type GainUntil = 'dilemma' | 'attempt' | 'turn';

/**
 * The value of a gain (#2398): a skill the target has (`skillItHas`), any skill but the excluded (`skill`), or (#2401) one
 * skill of another personnel that passes a test (`skillOfPersonnel`), the shared "choose a value" (`ChooseValueOf`); or
 * `copy`, the skills, attributes or keywords of another personnel, "he or she gains all skills and attributes on a [Kli]
 * personnel in your discard pile". A `skillOfPersonnel` reads its personnel as a copy's `GainSource` of its `where`.
 * A `species` (#2945) is no gain in the rulebook's sense: "become a species of your choice" replaces the target's
 * species until the change ends (`TimedChange.species`), and adds none.
 */
export type GainOf = Extract<ChooseValueOf, { kind: 'skillItHas' | 'skill' | 'skillOfPersonnel' | 'species' }> | CopyOf | GainValue;

/**
 * The values of a gain that are no "choose a value" and no copy (#2399):
 * - `everySkillItHas`: "one level of every skill he or she already has", each skill the target has on the table once,
 *   with no pick (Infinite Combinations, Strength for Our Struggle; Naomi Wildman Obliging Assistant).
 * - `attributes`: a change of numbers as one value of a pick, "he or she is attributes +5", for a `oneOf` (Driven).
 * - `namedSkill` (#2563): one skill the card names, with no pick, "gain Telepathy" (Vulcan Mindmeld); `level` levels of
 *   it (#2598), "he or she gains 2 Geology" (I'm a Doctor, Not a Bricklayer), absent one.
 * - `skillRequiredByCompletedMission` (#2564): a skill named by the requirements of one of the player's completed
 *   missions, the player's pick among them all, "a skill required by your completed mission" (Interlink Module); none
 *   with no completed mission that names a skill.
 * - `skillRequiredByAttemptedMission` (#2985): a skill the requirements of the attempted mission name, as the table reads
 *   them, the player's pick, "a skill required by this mission" (William T. Riker Facing Apotheosis); none when they
 *   name no skill. With `all`, every skill they name with no pick, each alternative of an "or" too, at the level they
 *   name, "gain all skills that this mission has in its requirements" (Richard Galen Legendary Archaeologist): "Whenever
 *   "all skills" are added to or subtracted from a card, all levels of those skills are added or subtracted" (Glossary
 *   › skills, p. 19), so "2 Engineer" gives two levels.
 * - `skillRequiredByFacedDilemma` (#2983): a skill the requirements of the dilemma the target faces name, as earlier
 *   requirement replaces of it left them (`requirementSkillOptionsOf`), the player's pick; none when they name no skill,
 *   so the ability is not offered. "Gain a skill required by that dilemma" (Noah Lessing Driven Officer, Silik
 *   Chameleon, Jadzia Dax Exhilarated Explorer).
 * - `removedDilemma` (#2600): the value of a dilemma an opponent owns that has been removed from the game, the player's
 *   pick among them all: one skill its requirements name (the bold runs of the card data's `Requirements`, as
 *   `requirementSkillOptionsOf` reads them), or its printed cost added to each attribute. In a bot
 *   game the dilemmas are the bot's, and the table keeps those removed from the game in the discard pile, flagged, as
 *   `removeFromGame` and a Resolve's `'remove'` leave them; a game by hand has no opponent's dilemma, so none. Untapped
 *   Influence's "choose a dilemma an opponent owns that has been removed from the game. That personnel may gain a skill
 *   required by that dilemma or add that dilemma's cost to his or her attributes". The option names the dilemma, which
 *   is face up out of the game.
 * - `addAttribute` (#2984): the target's own `attribute` added to its `to`, read on the table when the ability is used,
 *   so the change keeps that number until it ends. Resistance Rifle's "add that personnel's Strength to his or her
 *   Cunning or Integrity" is a `oneOf` of two. "Add" is a modification by a specific amount (Glossary › modifications,
 *   3, p. 18), so the number goes in the change's `changes`.
 * - `oneOf`: "choose one", the values of each of `of` in one pick (Driven: "he or she is attributes +5 …; or he or she
 *   gains a skill of your choice"; Melora Pazlar Independent Personality). Rule of Acquisition #33's "choose one" is
 *   between two verbs, so it is two rows (#2400).
 */
export type GainValue =
  | { kind: 'everySkillItHas' }
  | { kind: 'namedSkill'; skill: string; level?: number }
  | { kind: 'skillRequiredByCompletedMission' }
  | { kind: 'skillRequiredByAttemptedMission'; all?: true }
  | { kind: 'skillRequiredByFacedDilemma' }
  | { kind: 'removedDilemma' }
  | { kind: 'attributes'; changes: Partial<Record<PersonnelQuantity, number>> }
  | { kind: 'addAttribute'; attribute: PersonnelQuantity; to: PersonnelQuantity }
  | { kind: 'oneOf'; of: GainOf[] };

/**
 * A copy of another personnel's characteristics (#2398): the player picks one of the options of any of `from`, so
 * Fitting In's "choose one …: an attribute from a [Fut] personnel present; or a skill from a [Pa] personnel present" is
 * two entries, and The Promise's "all skills and attributes on a [Kli] personnel in your discard pile" one.
 */
export interface CopyOf {
  kind: 'copy';
  from: CopyFrom[];
}

/** One source of a copy: whose characteristics (`of`, a `GainSource`), and what of them (`take`). */
export interface CopyFrom {
  of: GainSource;
  take: CopyTake;
}

/**
 * What a copy takes of its source: `all` of the listed characteristics ("all skills, attributes, and keywords"), each
 * skill at its level, each attribute added to the target's; or `one` skill or attribute the player picks ("an attribute
 * from …", "a skill that one of your personnel has"); or (#2563) `each`, one skill of each source, the player's pick per
 * personnel, "a skill from each personnel on this event": one option per combination, its key the skills joined by "|"
 * in the order of the sources; or (#2984) `replace`, the source's printed attribute in the place of the target's own,
 * Razka Karn Scavenger's "replace his Integrity with the Integrity of a [Baj] personnel in your discard pile".
 * A replace is applied before the modifiers (Glossary › modifications, p. 18: "2) Replace: Any effects that use some form
 * of the verbs "to replace" or "to become" occur."), so the target's other changes stay on top of it: the change is the
 * source's printed attribute minus the target's printed one, a number of the change's `changes`. A later replace by the
 * same card takes the place of its earlier one. Or (#2985) `different`, `count` different skills of one source, the
 * player's pick, "gain two different skills on a personnel present": one option per set of them, its key the skills
 * joined by `EACH_SEPARATOR` in the source's order; a source with fewer skills gives none.
 */
export type CopyTake =
  | { all: ('skills' | 'attributes' | 'keywords')[] }
  | { one: 'skill' | 'attribute' }
  | { each: 'skill' }
  | { replace: PersonnelQuantity }
  | { different: 'skill'; count: number };

/**
 * The personnel a copy reads (#2398), each passing `test` (`DownloadTest`, OR-ed), never the target itself:
 * - `discardPile`: a personnel of the player's discard pile, never one removed from the game, read on its printed card;
 * - `present`: an unstopped personnel of the attempting group, present with the target (Other Important Rules ›
 *   Present, p. 13), as the table reads it;
 * - `atMission` (#2401): an unstopped personnel of any away team or crew at the attempted mission, "your personnel at
 *   that mission", as the table reads it; with `stopped` (#2598), a stopped one there instead and never an unstopped one,
 *   "one of your stopped [Fed] personnel at the same mission" (Mission Briefing), read as the table reads it; with
 *   `aboardShip` (#2914), only one of the crew of a ship there, never of an away team, "a [TOS] personnel aboard that
 *   ship" where "that ship" is "your staffed ship … at this mission" (John Harriman Captain of the Enterprise);
 * - `commanded`: an unstopped personnel the player commands anywhere in play, "one of your personnel", as the table
 *   reads it; with `on` (#2598) `headquartersInOtherQuadrant`, only one of an away team or crew at one of the player's
 *   headquarters missions (`MissionView.type` `h`) whose quadrant is not the attempted mission's, "one of your personnel
 *   on a [HQ] mission in a different quadrant" (Long-Distance Assistance);
 * - `costCard`: the card the use's cost took ("that [Baj] personnel removed from the game"), read on its printed card.
 * - `onThisCard` (#2563): each personnel placed on the ability's own card, "each personnel on this event", read on its
 *   printed card after the cost is paid, so one the cost placed counts.
 * - `captive`: a personnel in the player's brig, "your captive", read on its printed card. A captive is "an opponent's
 *   personnel in your brig" (Other Important Rules › Brig and Captives, p. 13); the table does not know whose card the
 *   brig holds, so any personnel there counts, as for Face Off's `captive` cost.
 * A stopped personnel is never a source: "Stopped personnel … cannot use their skills or attributes" (Glossary ›
 * stopped, p. 19), save the one a card names, `atMission` with `stopped`.
 */
export type GainSource =
  | { kind: 'discardPile'; test: DownloadTest[]; text: string }
  | { kind: 'present'; test: DownloadTest[]; text: string }
  | { kind: 'atMission'; test: DownloadTest[]; text: string; stopped?: true; aboardShip?: true }
  | { kind: 'commanded'; test: DownloadTest[]; text: string; on?: 'headquartersInOtherQuadrant' }
  | { kind: 'costCard'; text: string }
  | { kind: 'onThisCard'; text: string }
  | { kind: 'captive'; text: string };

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

/**
 * The verb lose (#2399): "make that personnel lose all his or her skills until the end of that dilemma" (Stricken Dumb,
 * Hanok Trade Minister). While it lasts the target has no skill, printed or gained, as the table reads it: the
 * `TimedChange` it sets has `losesSkills`. `until` as a gain's; absent, the end of the row's window.
 */
export interface LoseStep {
  kind: 'lose';
  /**
   * The chosen personnel, or (#2610) `involved`: "that personnel and each [Bor] personnel present", each unstopped
   * personnel of the attempting group that passes the row's `who`, read before the use. "That personnel" is one of
   * them, so the offer still chooses the personnel facing the dilemma, and a `skillItHas` value reads its skills.
   * `self` (#2977): the row's own personnel, "make him lose a skill" (Cal Hudson Nostalgic Rebel).
   */
  target: 'chosenPersonnel' | 'involved' | 'self';
  /** `allSkills`, every skill; or (#2610) one value the player names (`LoseOf`). */
  of: 'allSkills' | LoseOf;
  /**
   * With `allSkills` (#3273), the skills the loss keeps, every level of each, Hanok Trade Minister's "lose all their
   * skills (except Acquisition)" (`SkillsKept`, as the cost step `lose` of `allSkills` reads it). Absent: none kept.
   */
  except?: SkillsKept;
  until?: GainUntil;
  /**
   * A named skill loses one level of it (#2977), not every level (`TimedChange.reducedSkills`): "When a skill is lost
   * (subtracted), only one level of that skill is lost. However, when all of a personnel's skills are lost
   * (subtracted), all levels of those skills are lost." (Glossary › skills, p. 19). Absent: every level, the reading
   * of the rows of #2610.
   */
  oneLevel?: true;
}

/**
 * The value the player names for a lose (#2610), with the shared "choose a value" (`ChooseValueOf`): `skill`, any
 * skill of `SKILLS`; `skillItHas`, "a skill that Hologram has" (Deleted Subroutines); `keyword`, any keyword of
 * `KEYWORDS`; `oneOf`, "a skill or keyword" in one pick (Reconfigure), each value's options in turn. The loss is of
 * every level of it, printed and gained: Glossary › modifications (p. 18), "4) Lose: Any effects that completely
 * remove an aspect of a card without regard to amount occur."
 */
export type LoseOf = Extract<ChooseValueOf, { kind: 'skill' | 'skillItHas' }> | { kind: 'keyword' } | { kind: 'oneOf'; of: LoseOf[] };

/** A lose step of one named value (#2610): the player picks it as a gain's value. */
export type NamedLoseStep = LoseStep & { of: LoseOf };

/**
 * A change of who makes the selections of the faced dilemma (#2528, `SelectionChange`): "you may make each random
 * selection made by that dilemma your choice. This effect lasts until the end of the mission attempt." (Overrun). A
 * random selection is the Glossary's (selections, p. 19): "When a card is to be chosen by random selection, shuffle
 * together all eligible cards …". Keyed to the faced dilemma until the end of the attempt.
 */
export interface ChangeSelectionStep {
  kind: 'changeSelection';
  to: SelectionChange;
  /**
   * The personnel that must face the dilemma (#2524): "When a dilemma your Dissident with 2 Leadership is facing", an
   * unstopped personnel of the attempting group with `keyword` and at least `level` of `skill`, both read on the table.
   * Absent: any.
   */
  facedBy?: { keyword: string; skill: string; level: number };
  /**
   * The cost of a change of the opponent's choice (#2524): "reveal three Dissidents among the eligible personnel",
   * `count` personnel with `keyword` among the pool of a choice the dilemma has still to make (`pendingBotChoicesOf`).
   * Absent: none.
   */
  reveal?: { count: number; keyword: string };
  /**
   * `'dilemma'`: the change lasts until the faced dilemma ends (`TimedChange.untilDilemma`). `'turn'` (#2919), an
   * `excludeChosen` change only: until the end of the turn, on the table's `turnTimed`, so it leaves the personnel out of
   * the random selections of every dilemma faced this turn. Absent: the attempt.
   */
  until?: 'dilemma' | 'turn';
  /**
   * An `excludeChosen` change's most personnel left out by one card's uses on the faced dilemma (#2918): "When this
   * personnel is an eligible target for a random selection, you may exclude a [Cmd] personnel present from that
   * selection" leaves out one. Absent: no limit.
   */
  max?: number;
  /** An `excludeChosen` change's chosen personnel is not its card (#2918): "exclude another [Dom] personnel". */
  another?: true;
  /** An `excludeChosen` change's chosen personnel is its card alone (#2976): "you may exclude him from any random selections". */
  self?: true;
  /**
   * An `excludeChosen` change of a whole group in one use (#2981), one offer to its card: each unstopped personnel of the
   * attempting group that the row names (`who`) and that is not left out yet, one timed change each. `card`: the card
   * itself too, whatever `who` reads ("exclude him and each of your [SF] personnel present"). `commanderOfShip`: only one
   * that is the Commander of the attempting ship (`isCommanderOf`), "each corresponding Commander present aboard his or
   * her ship"; an away team is aboard no ship, so it has none. Absent: one chosen personnel each use.
   */
  each?: { card?: true; commanderOfShip?: true };
  /**
   * An `excludeChosen` change that goes on with its card's last use on the faced dilemma (#2918): offered only once that
   * card's uses left out this many personnel whom this row names too. L'Kor Ranking Elder's "exclude a [Rom] personnel
   * (or two Klingons)": the second Klingon, after a use that chose the first, for the one cost.
   */
  after?: number;
}

/**
 * A change of the faced dilemma's attribute requirements by a number (#2919): Sinaren's "reduce each attribute
 * requirement of that dilemma by 2" is `amount: -2` on Integrity, Cunning and Strength. A dilemma's requirements are its
 * bold runs (Glossary › dilemmas, p. 17), and an attribute requirement is met "by totaling all your personnel remaining
 * in the attempt" (Execute Orders › Checking Mission Requirements, p. 12): each one on `of.attributes` needs `amount`
 * more (less, for a negative one), until the end of that dilemma. It is offered while the dilemma's requirements total
 * one of them. The use sets a `TimedChange` on the dilemma with a `reduceAttributes` requirement.
 */
export interface ModifyRequirementStep {
  kind: 'modify';
  of: Extract<ReplaceOf, { kind: 'dilemmaRequirementAttributes' }>;
  amount: number;
}

/**
 * The skill form of the change of the faced dilemma's requirements by a number (#2977): "subtract one level of that
 * skill from that dilemma's requirements" is `amount: -1`. The player picks a skill the requirements name at `atLeast`
 * levels or more, as the earlier changes of this dilemma left them (`requirementSkillLevelsOf`), "a dilemma that requires
 * two or more levels of a skill", and one level of it goes from every branch that names it, until the end of that
 * dilemma: "When a skill is lost (subtracted), only one level of that skill is lost." (Glossary › skills, p. 19). The
 * use sets a `TimedChange` on the dilemma with a `subtract` requirement, which the bot's play of that dilemma reads
 * (`PileAttempt.faceRequirementChanges`).
 */
export interface ModifyRequirementSkillStep {
  kind: 'modify';
  of: Extract<ReplaceOf, { kind: 'dilemmaRequirementSkill' }>;
  amount: -1;
  atLeast: number;
}

/**
 * The verb place of the effect steps (#2665, `PlaceOf`, `PlaceTo`) after the ability's change: the cards the cost's
 * reveal picked from the hand (`revealedThisWay`), on top of the draw deck, the first picked on top. Discreet Inquiry's
 * "Place the revealed personnel on top of your deck." It counts with the effect steps' place (`oneCardKinds.test.ts`).
 */
export interface AttemptPlaceStep {
  kind: 'place';
  of: RevealedThisWayOf;
  to: Extract<PlaceTo, { kind: 'drawDeckTop' }>;
}

/**
 * The verb exchange of an attempt ability (#2921). Of a personnel present (Akorem Laan Misguided Mystic): the original is
 * the use's chosen personnel of the attempting group, the replacement the player's pick of one they command at another
 * mission (`exchangePresentWithAnotherMission`). Of cards of the hand (Rom Professional Soldier): the player's pick of
 * `count` of them, with their pick of a card beneath their mission of a title (`exchangeHandForBeneath`); its target is
 * the card itself.
 */
export type AttemptExchangeStep = PresentExchangeInstruction | HandBeneathExchangeInstruction;

/**
 * The verb score of the effect steps (#2919, `ScoreInstruction`) after the ability's change: "then lose 5 points for each mission
 * you have completed" (Dereth Determined Honatta), `points: -5` with `perCompletedMission`. It counts with the effect
 * steps' score (`oneCardKinds.test.ts`).
 */
export type AttemptScoreStep = Pick<ScoreInstruction, 'kind' | 'points' | 'perCompletedMission' | 'ifCommandsMission'>;

/**
 * The verb stop of the effect steps, forbidden for a time (#3018, `ForbidStopInstruction`), for the personnel the cost chose
 * (`CostChooseOf`): Tasha Yar Tactical Officer's "prevent one of your personnel present from being stopped by dilemmas
 * until the end of this turn".
 */
export type AttemptForbidStep = Pick<ForbidStopInstruction, 'kind' | 'verb' | 'by' | 'until'> & { of: 'costCards' };

/**
 * The verb unstop of the effect steps (#3018, `UnstopInstruction`) on the personnel the cost chose (`CostChooseOf`): Rudolph
 * Ransom Devious Captain's "unstop those two personnel. Those personnel join this mission attempt." They are of the
 * attempting away team or crew, so an unstopped one attempts, and it faces the dilemma already revealed.
 */
export interface AttemptUnstopStep {
  kind: 'unstop';
  of: 'costCards';
}

/** The steps of an attempt ability: its own kinds (`AttemptAbilityOwnStep`), and the verbs of the effect steps. */
export type AttemptAbilityStep =
  AttemptAbilityOwnStep | AttemptPlaceStep | AttemptExchangeStep | AttemptScoreStep | AttemptForbidStep | AttemptUnstopStep;

/** The kinds of step that only an attempt ability has. */
export type AttemptAbilityOwnStep =
  | ModifyStep
  | ModifyRequirementStep
  | ModifyRequirementSkillStep
  | ChangeSelectionStep
  | GainStep
  | LoseStep
  | KillAtEndOfTurnStep
  | ReplaceStep
  | ReplaceRequirementStep
  | AttemptExamineStep
  | CannotUseAbilitiesStep;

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
  /**
   * The faced dilemma must pass this test. `type` (#2976): of this type, "While this personnel is facing a space
   * dilemma" (Khod Conniving Captain); a dual dilemma counts for both: "*Dual* dilemmas may be used at planet missions or
   * space missions." (Types of Cards › Dilemma, p. 6). `requiresSkill` (#2981): `false`, "facing a dilemma that does not
   * require a skill" (Jonathan Archer Damaged Captain), read as a "does not require a skill" event reads it
   * (`dilemmaRequiresSkill`: the bot's model where one exists, its requirements otherwise). `last` (#2841): no dilemma is
   * left in the stack below it, "facing the last dilemma on your opponent's dilemma stack" (Lyndsay Ballard Back From the
   * Dead). Absent: any dilemma.
   */
  facedDilemma?: { type?: 'planet' | 'space'; requiresSkill?: boolean; last?: true };
  /** The other unstopped personnel of the attempting group it must be present with (#2194); absent: none. */
  presentWith?: PresentWith;
  /**
   * The unstopped personnel of the attempting group other than the chosen target that the target must be present with
   * (#2598), each entry to hold, read on their printed cards when the ability is offered; absent: none.
   */
  targetPresentWith?: PresentWith[];
  /** When the ability may be used (#1956); absent: `attempting`. */
  window?: AttemptAbilityWindow;
  /**
   * Where its card must be (#1956); absent: `self`, the card is an attempting personnel. `group` (#2788): the card is
   * the attempting ship, or an equipment of the attempting group.
   */
  source?: AttemptAbilitySource;
  /**
   * The personnel of the attempting group the ability names (#2401), by their printed cards: "your Gul or Legate",
   * "your [Kli] personnel". A `chosenPersonnel` target is one of them, an `involved` target each of them. Absent: any.
   */
  who?: DownloadTest[];
  limit?: UseLimit;
  /** What the use costs (#1957), as an order's cost; absent: nothing. */
  cost?: Cost;
  /**
   * The ability is offered only while it holds (#2611), read from the view at the attempted mission: an interrupt's
   * play requirement, "To play this interrupt, you must command {Founders' Homeworld}." Absent: always.
   */
  condition?: Condition;
  steps: AttemptAbilityStep[];
}

export type AttemptAbilityWindow = 'attempting' | 'facingDilemma';
export type AttemptAbilitySource = 'self' | 'core' | 'hand' | 'group';

export const windowOf = (a: AttemptAbility): AttemptAbilityWindow => a.window ?? 'attempting';
export const sourceOf = (a: AttemptAbility): AttemptAbilitySource => a.source ?? 'self';

/**
 * Whether a row's source and its change agree (#1956): a `core` row's card attempts nothing, so its change goes to a
 * chosen personnel; a `self` row's change goes to the card or its ship, or (#2788) to a chosen personnel present; a
 * `group` row's (#2788) to a chosen personnel. A `replace` step (#2085) chooses its card by its keyword, so it has no
 * target here.
 */
export function attemptAbilityRowValid(a: AttemptAbility): boolean {
  const targets = a.steps.flatMap((s) =>
    (s.kind === 'modify' && 'target' in s) || s.kind === 'gain' || s.kind === 'lose' ? [s.target] : [],
  );
  // An exchange of a personnel present (#2921) chooses its card by the step's filter: a personnel's own row, no other change.
  if (exchangeStepOf(a)) return sourceOf(a) === 'self' && targets.length === 0;
  // A change of the faced dilemma's requirements (#2400) goes to no personnel: the row's `who` names the personnel facing it.
  // A personnel left out of the faced dilemma's random selections (#2611) is a chosen one too. A change of the faced
  // dilemma's next random selection (#2690) goes to that dilemma. An examine of the bottom dilemma (#2618) goes to no
  // personnel either.
  if (sourceOf(a) === 'hand')
    return (
      (targets.length > 0 || !!requirementReplaceOf(a) || !!selectionChangeStepOf(a) || examinesBottomDilemma(a)) &&
      targets.every((t) => t === 'chosenPersonnel' || t === 'involved')
    );
  // A ship or an equipment of the group (#2788) changes a chosen personnel of it.
  if (sourceOf(a) === 'group') return targets.length > 0 && targets.every((t) => t === 'chosenPersonnel');
  return sourceOf(a) === 'core'
    ? targets.every((t) => t === 'chosenPersonnel' || t === 'involved' || t === 'chosenPersonnelShip')
    : // A personnel's change goes to itself, its ship, (#2788) a chosen personnel present, or (#2969) each personnel present
      // its `who` names, Orta Resistance Leader's "each Bajoran Resistance personnel present"; never to the card and another.
      !(['chosenPersonnel', 'involved'] as const).some((only) => targets.includes(only) && targets.some((t) => t !== only));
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

/** Whether an ability takes a pick of a value (#1958, #2331, #2398, #2401): each gain step, and (#2610) each named lose. */
export const gainsSkill = (a: AttemptAbility): boolean => valuePickStepsOf(a).length > 0;

/** The `gain` steps of an ability (#2331, #2398), in order. */
export const gainStepsOf = (a: AttemptAbility): GainStep[] => a.steps.filter((s): s is GainStep => s.kind === 'gain');

/**
 * The steps of an ability that take a pick of the player's value (#2610): each gain, and each lose of a named value,
 * in order. The page offers their values one after the other, and the use's `gains` holds one key per step.
 */
export type ValuePickStep = GainStep | NamedLoseStep;

/**
 * Whether an ability makes every personnel it names lose one value that is read from none of them (#2610, Reconfigure's
 * "name a skill or keyword"): the use is the same whichever of them faces the dilemma, so it is one offer, not one each.
 */
export const losesNamedFromAll = (a: AttemptAbility): boolean =>
  a.steps.some((s) => s.kind === 'lose' && s.target === 'involved' && s.of !== 'allSkills' && s.of.kind !== 'skillItHas');

/** The pick steps of an ability (#2610), in order. */
export const valuePickStepsOf = (a: AttemptAbility): ValuePickStep[] =>
  a.steps.filter((s): s is ValuePickStep => s.kind === 'gain' || (s.kind === 'lose' && s.of !== 'allSkills'));

/** How long a gain step lasts (#2398): its own `until`, else the end of its row's window. */
export const gainUntilOf = (a: AttemptAbility, step: ValuePickStep): GainUntil =>
  step.until ?? (windowOf(a) === 'facingDilemma' ? 'dilemma' : 'attempt');

/**
 * The skills of a printed skills cell (#2398), each spelled as `SKILLS` spells it, once per level: "2 Honor Officer" is
 * Honor, Honor, Officer, the shape of `TimedChange.skills`.
 */
export function skillLevelsOf(cell: string | number | undefined): string[] {
  const out: string[] = [];
  const pattern = /(\d+\s+)?([A-Za-z]+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(String(cell ?? ''))) !== null) {
    const skill = SKILLS.find((k) => k.toLowerCase() === match![2].toLowerCase());
    if (skill) for (let i = 0; i < (match[1] ? parseInt(match[1], 10) : 1); i++) out.push(skill);
  }
  return out;
}

/** The `lose` step of an ability (#2399), if any. */
/** The place step of an ability (#2665), if any. */
export const placeStepOf = (a: AttemptAbility): AttemptPlaceStep | undefined =>
  a.steps.find((s): s is AttemptPlaceStep => s.kind === 'place');

export const loseStepOf = (a: AttemptAbility): LoseStep | undefined => a.steps.find((s): s is LoseStep => s.kind === 'lose');

/** How long a modify or lose step lasts (#2399): its own `until`, else the end of its row's window. */
export const stepUntilOf = (a: AttemptAbility, step: ModifyStep | LoseStep): GainUntil =>
  step.until ?? (windowOf(a) === 'facingDilemma' ? 'dilemma' : 'attempt');

/** The `exchange` step of an ability (#2921), if any. */
export const exchangeStepOf = (a: AttemptAbility): AttemptExchangeStep | undefined =>
  a.steps.find((s): s is AttemptExchangeStep => s.kind === 'exchange');

/** The exchange of a personnel present of an ability (#2921), if any. */
export const presentExchangeOf = (a: AttemptAbility): PresentExchangeInstruction | undefined => {
  const step = exchangeStepOf(a);
  return step?.original.place.kind === 'commandedPersonnel' ? (step as PresentExchangeInstruction) : undefined;
};

/** The exchange of cards of the hand of an ability (#2921), if any. */
export const handExchangeOf = (a: AttemptAbility): HandBeneathExchangeInstruction | undefined => {
  const step = exchangeStepOf(a);
  return step?.original.place.kind === 'hand' ? (step as HandBeneathExchangeInstruction) : undefined;
};

/** The `replace` step of an ability that replaces a personnel (#2085), if any. */
export const replaceStepOf = (a: AttemptAbility): ReplaceStep | undefined =>
  a.steps.find((s): s is ReplaceStep => s.kind === 'replace' && 'keyword' in s);

/** The `replace` step of an ability that replaces in the faced dilemma's requirements (#2400, #2609), if any. */
export const requirementReplaceOf = (a: AttemptAbility): ReplaceRequirementStep | undefined =>
  a.steps.find((s): s is ReplaceRequirementStep => s.kind === 'replace' && 'of' in s);

/** The `replace` step of an ability that replaces a skill of the faced dilemma's requirements (#2400), if any. */
export const requirementSkillReplaceOf = (a: AttemptAbility): ReplaceRequirementSkillStep | undefined => {
  const step = requirementReplaceOf(a);
  return step?.of.kind === 'dilemmaRequirementSkill' ? (step as ReplaceRequirementSkillStep) : undefined;
};

/** The `replace` step of an ability that meets attribute requirements with another attribute (#2609), if any. */
export const requirementAttributesReplaceOf = (a: AttemptAbility): ReplaceRequirementAttributesStep | undefined => {
  const step = requirementReplaceOf(a);
  return step?.of.kind === 'dilemmaRequirementAttributes' ? (step as ReplaceRequirementAttributesStep) : undefined;
};

/** The step of an ability that changes the faced dilemma's attribute requirements by a number (#2919), if any. */
export const requirementModifyOf = (a: AttemptAbility): ModifyRequirementStep | undefined =>
  a.steps.find((s): s is ModifyRequirementStep => s.kind === 'modify' && 'of' in s && s.of.kind === 'dilemmaRequirementAttributes');

/** The step of an ability that subtracts a level of a skill of the faced dilemma's requirements (#2977), if any. */
export const requirementSubtractOf = (a: AttemptAbility): ModifyRequirementSkillStep | undefined =>
  a.steps.find((s): s is ModifyRequirementSkillStep => s.kind === 'modify' && 'of' in s && s.of.kind === 'dilemmaRequirementSkill');

/** The score step of an ability (#2919), if any. */
/** Whether an ability keeps the personnel its cost chose from the stops of dilemmas (#3018). */
export const forbidsStopOfCostCards = (a: AttemptAbility): boolean => a.steps.some((s) => s.kind === 'forbid');

/** Whether an ability unstops the personnel its cost chose (#3018). */
export const unstopsCostCards = (a: AttemptAbility): boolean => a.steps.some((s) => s.kind === 'unstop');

export const scoreStepOf = (a: AttemptAbility): AttemptScoreStep | undefined =>
  a.steps.find((s): s is AttemptScoreStep => s.kind === 'score');

/** The step of an ability that changes who makes the faced dilemma's selections (#2528), if any. */
export const selectionChangeStepOf = (a: AttemptAbility): ChangeSelectionStep | undefined =>
  a.steps.find((s): s is ChangeSelectionStep => s.kind === 'changeSelection');

/** Whether an ability leaves its chosen personnel out of the faced dilemma's random selections (#2611, Shrouded in Light). */
export const excludesChosen = (a: AttemptAbility): boolean => selectionChangeStepOf(a)?.to === 'excludeChosen';

/** The `examine` step of an ability (#2194, #2307), if any. */
export const examineStepOf = (a: AttemptAbility): AttemptExamineStep | undefined =>
  a.steps.find((s): s is AttemptExamineStep => s.kind === 'examine');

/** Whether an ability examines the top card of the dilemma stack (#2194), the one examine an attempt ability offers. */
export const examinesTopDilemma = (a: AttemptAbility): boolean => {
  const of = examineStepOf(a)?.of;
  return of?.kind === 'dilemmaStack' && of.top === true;
};

/** Whether an ability examines the bottom card of the dilemma stack (#2618, Triquadric Algorithms), while a dilemma is faced. */
export const examinesBottomDilemma = (a: AttemptAbility): boolean => {
  const of = examineStepOf(a)?.of;
  return of?.kind === 'dilemmaStack' && of.bottom === true;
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
