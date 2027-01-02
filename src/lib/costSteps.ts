// The cost steps (#2296, part of #2266): a cost is a list of steps paid before the effect, in their order, all or
// nothing. Each step is a verb of the shared vocabulary, a term of the rulebook, with a selector: discard, destroy,
// stop, kill, remove from the game, reveal, place, return and the counter change "lose points" (`score` with negative
// points). The selectors are the effect verbs' (`effectSteps.ts`) where those fit, and the variants only a cost takes:
// N cards of the hand that pass a test, a choice among such options, one of your personnel, a card present, a card of
// the discard pile, and the two random picks.
//
// A cost step is its own union, not an `Instruction`: an effect step with the same verb takes other selectors (an
// effect's discard of the top of the deck may count the downloaded card's cost), and an effect's interpreter cannot
// run a cost's pick. So no cost step is accepted as an effect.
//
// The costs of today, an order's (`OrderModel.cost`), an attempt ability's (`AttemptAbility.cost`) and a trigger's
// (`TriggerRow.useCost`, #2341):
// - `discard` of `fromHand`: N cards of the hand that pass a test, "Discard a [Car] ship from hand", Relam's "discard
//   an event from hand" (#2082). With a `stop` of `thisCard` before it, Benjamin Sisko Corporeal Intercessor's "stop
//   him and discard a Prophet card from hand" (#2186).
// - `discard` of `fromHandChoice`: one of several `fromHand` options, each with its own count, test and text, "Discard
//   three non-personnel cards (or two [TN] cards) from hand" (#2016). The player chooses the option, then the cards; an
//   option the hand cannot pay is not offered, and a pick must be all of the chosen option's. An option with
//   `drawDeckTop` (#2504) is the top `count` cards of the draw deck instead, with no pick and the same all-or-nothing
//   rule as a `drawDeckTop` discard, The Die Is Cast's "discard the top two cards of your deck (or an event from hand)".
// - `discard` of `drawDeckTop`: the top N cards of the draw deck, top first, with no pick, "discard four cards from
//   the top of your deck" (#2012). It cannot be paid with fewer than N cards: "You cannot play these cards unless you
//   pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8). After a `discard` of `thisCard`, Surprise
//   Snag's "you must discard the top three cards of your deck" (#2152).
// - `discard` of `thisCard`: the card itself to the discard pile, "discard this card from hand" (#2148). A trigger's
//   record names it discarded or destroyed by where it was and its type, not by the verb (`triggerCostRecordOf`).
// - `discard` of `randomFromHand`: one card of the hand at random, never the source (#2083, Escape). The page rolls it
//   before the dispatch (`withShuffleOrders`) and the use carries it, so an undo, a redo and a reload discard the same.
// - `destroy` of `thisCard`: the card itself to the discard pile, "Destroy this equipment" (#2013).
// - `stop` of `yourPersonnel`: one of the player's unstopped personnel that passes a test, "Stop one of your [Fer]
//   personnel"; with `present`, only one in the card's own group, "Stop one of your personnel present" (#1960). A
//   trigger of a ship's move reads the moved ship's crew as the group, Donatu Corridor Cargo Haul's "stop one of your
//   Acquisition personnel aboard" (#2153).
// - `stop` of `thisCard`: "stop this personnel" (#2026, Krim Thoughtful Tactician), refused when the card is stopped.
// - `kill` of `thisCard`: the card itself killed, to the discard pile (#1835).
// - `kill` of `randomAboutToFace`: one of the unstopped personnel facing the dilemma, at random, killed (#2397, Bridge
//   Officer's Test's "the opponent on your left chooses a personnel present. Kill that personnel"): the effect kill's
//   selector of Empok Nor (#2185), over the same group. The opponent of the solo table is the bot, which chooses at
//   random, as its dilemmas select; the page rolls it as `randomFromHand` is.
// - `remove` of `thisCard`: the card itself removed from the game (#2197, Fel Hands-on), to the discard pile and set
//   apart there, "do not place it in any discard pile" (Glossary › remove from the game, p. 19). Of `fromDiscardPile`,
//   a card of the discard pile that passes a test, the player's pick, set apart where it is (#2398, Covenant's "remove
//   a [Baj] personnel in your discard pile from the game"). Of `beneathMission` (#3024), the player's own cards beneath
//   the player's mission of a title that pass a test, the player's pick, to the discard pile and set apart there.
// - `reveal` of `thisCard`: the card shown from the hand, where it stays (#2175, U.S.S. Oberth's "reveal this card
//   from hand"). It changes no table, and the record names it. Of `hand` (#2555, Signs of Sentience's "Reveal your
//   hand"): no table changes either, and the record counts the cards of the hand that pass its test (`revealedCount`).
// - `place` of `thisCard`, `fromHand` (never the source), `present` (a card of a type in the source's own group) or
//   `fromDiscardPile` or `commandedNotOwned` (#2449), or `pickedFromSource` beneath a mission of a title (#2620), to
//   `drawDeckBottom`, `drawDeckTop` (#2620) or `onThis` (the ability's own card). Cards from the hand go to the bottom
//   one after another in the order picked, the last picked at the very bottom (#2022); or (#2868) `beneathMission` of a
//   card title, Ferengi Computer's "place this equipment beneath your {Ferenginar}". Of `onYourEvents` (#2865), a card
//   placed on one of the player's events, to `discardPile`, Doctor Chaotica's. A card placed on this card
//   from outside play is not in play (#1943). `randomInvolved` (#2196, Archer IV) is one personnel involved in the
//   failing attempt at random, rolled as `randomFromHand` is.
// - `return` of `thisCard`: the card itself to its owner's hand, "return this personnel to his owner's hand" (#2021).
//   The payment records the ship the card was aboard, for a place of `costShip` after it ("that ship", #2347).
// - `score` with negative points: "Lose 5 points" (#2020). It cannot be paid at a score of 0: "If the cost is losing
//   points, you must have points to lose to pay this cost and play the card." (Play and Draw Cards › Paying Costs, p.
//   8). A score from 1 to N−1 pays it and falls to 0. A trigger's (#2186, Jean-Luc Picard Bearer of Ill Tidings) is
//   still offered and paid at 0, losing 0, as before the steps.
// - `lose` of a skill (#2984): "have him lose 2 Treachery", `level` levels of the skill off the card itself until the end
//   of the turn (`TimedChange.reducedSkills`), a reduction by a specific amount (Glossary › modifications, 3, p. 18).
//   It needs that many levels on the table: a cost is paid whole or not at all (Play and Draw Cards › Paying Costs, p. 8).
// - `lose` of `allSkills` (#3273): "make him lose all his skills (except Honor)", every skill of the card itself save
//   those of `except` until the end of the turn (`TimedChange.losesSkills` with `keptSkills`, `allSkillsLoss`). A card
//   with no skill but the kept ones would lose nothing, so it cannot pay it: the payment refuses a step that changes
//   nothing.
// "No cost" is the empty list.
//
// Each step is paid on the table the steps before it left (#2012), so a later step never takes a card an earlier one
// moved, and each step that takes a pick keeps its own pick. The payment (`costStepsPaid`, `game/costs.ts`) refuses
// the whole cost when a step cannot be paid or changes nothing, save a reveal and a trigger's lost points. Each caller
// folds what the steps did into the record the costs had before the steps, so an old save reads the same: an order's
// and an attempt ability's `OrderCostRecord`, a one-step cost flat and a list under `parts` (`costPaid`), and a
// trigger's flat `TriggerCostRecord` (`triggerCostRecordOf`, `game/uses.ts`).
//
// It imports no React and no reducer.

import type { CardSource, DestroyOf, DownloadTest, HandPick, PlaceOf, PlaceTo } from './effectSteps';
import type { SkillsKept } from './modifiers/model';
import { unhandledKind } from './unhandledKind';

export type { HandPick };

/**
 * One option of a `fromHandChoice` discard (#2016): `count` cards of the hand that pass `test`, "two [TN] cards", or
 * with `drawDeckTop` (#2504) the top `count` cards of the draw deck, "the top two cards of your deck", with no pick.
 */
export interface DiscardOption {
  count: number;
  test?: DownloadTest[];
  text: string;
  drawDeckTop?: true;
}

/**
 * What a cost discards: cards of the hand, one option of several, the top of the draw deck, the card itself, a card of
 * the hand at random, or a card of the player's own beneath the player's mission of a card title (#2624, Opportunity
 * Seized's "discard a card from beneath your {Ferenginar}"), the player's pick, never a dilemma of the bot's.
 */
export type CostDiscardOf =
  | HandPick
  | { kind: 'fromHandChoice'; options: DiscardOption[] }
  | { kind: 'drawDeckTop'; count: number }
  | { kind: 'thisCard' }
  | { kind: 'randomFromHand' }
  // With `test` (#3042, Nog Drill Instructor's "Discard an equipment from beneath your {Ferenginar}"), only a card that
  // passes it.
  | { kind: 'beneathMission'; title: string; text: string; test?: DownloadTest[] };

/**
 * Whom a cost stops: the ability's own card, or one of the player's personnel that passes `test`; with `present`, of the
 * source's own group (for a trigger of a ship's move the moved ship's crew, and for a trigger of a dilemma's pending
 * return the personnel facing it, `triggerCostGroupOf`); with `count` (#2621), that many, one by default; with
 * `presentWithSubject` (#2621, Precautionary Measures' "stop one of your [E] personnel present to prevent that"), only
 * one in the same away team or crew as the personnel the use is for, the subject of a prevent (`targetId` of
 * `costCandidates`), never that personnel itself, and never one who cannot be stopped while facing a dilemma
 * (`stoppableFacingDilemma`); with `attributeAbove` (#2621, Essential Regrets' "your personnel with Integrity>6"), only
 * one whose current attribute (`attributeOf`, the attempt's gains counted) is above the value; with `aboardShip` (#2557, Preeminent Precision's "your [SF] Engineer aboard your ship"), only one
 * aboard a ship, which the payment records (`aboard`) for "that ship"; with `recordCost` (#2558, Moment of Triumph's "an
 * event with a cost less than that personnel's"), the payment records the printed cost of the personnel it stopped
 * (`OrderCostRecord.stoppedCost`), which a later step reads; with `skillRequiredHere` (#3053, Edward Jellico Brusque
 * Martinet's "your personnel present with a skill required by this mission"), only one with a skill the mission he is at
 * requires (`hasSkillRequiredByItsMission`).
 */
export type CostStopOf =
  | { kind: 'thisCard' }
  // The ability's own card and each unstopped personnel of its away team or crew, with no pick (#2982, Kes Getting
  // Back's "stop her and each personnel present"): "If a card is on a planet, it is present with any other personnel and
  // equipment on the same planet. If a card is aboard a ship, it is present with any other personnel and equipment
  // aboard the same ship." (Other Important Rules › Present, p. 13). Refused while the card itself is stopped.
  | { kind: 'thisAndPresent' }
  | {
      kind: 'yourPersonnel';
      test: DownloadTest[];
      text: string;
      count?: number;
      present?: true;
      presentWithSubject?: true;
      attributeAbove?: { quantity: 'integrity' | 'cunning' | 'strength'; value: number };
      aboardShip?: true;
      recordCost?: true;
      skillRequiredHere?: true;
    };

/**
 * Whether a cost reads its candidates from the personnel the use is for (#2621, `presentWithSubject`; of a destroy, #2868;
 * of a hand discard of another species, #2864, Dr. Crell Moset's "a [Voy] personnel of a different species").
 */
export const costAnchoredOnSubject = (cost: Cost): boolean =>
  cost.some(
    (st) =>
      ((st.kind === 'stop' || st.kind === 'kill') && st.of.kind === 'yourPersonnel' && !!st.of.presentWithSubject) ||
      (st.kind === 'discard' && st.of.kind === 'fromHand' && !!st.of.notSpeciesOfTarget) ||
      (st.kind === 'destroy' && st.of.kind === 'commanded' && destroyScopesOf(st.of).some((o) => o.presentWithSubject)),
  );

/**
 * What a cost places: the ability's own card, cards of the hand, a card of a type present, a card of the discard pile,
 * a card the player commands but does not own, or a personnel involved in the failing attempt at random.
 */
export type CostPlaceOf =
  | Extract<PlaceOf, { kind: 'thisCard' }>
  | HandPick
  // With `test` (#3052), only a card that passes it too, Seven of Nine Part of the Greater Whole's "your Drone present";
  // with `recordCost`, the payment records the printed cost of the card it placed (`OrderCostRecord.placedCost`), which a
  // later step reads ("that Drone's cost"), as a stop's and a kill's `recordCost` do.
  | { kind: 'present'; types: string[]; text: string; test?: DownloadTest[]; recordCost?: true }
  | { kind: 'fromDiscardPile'; test: DownloadTest[]; text: string }
  // A card the player commands but does not own that passes `test` (#2449), of the card selector `commandedNotOwned`:
  // "a personnel you command but do not own" (Play and Draw Cards › Important Game Terms, p. 9). A stopped card counts:
  // "When your card is stopped, you do not "lose command" of that card" (Glossary › stopped, p. 19, #2448).
  | { kind: 'commandedNotOwned'; test: DownloadTest[]; text: string }
  // One of the player's own cards beneath the player's mission of a card title (#2620, `beneathMissionCards`), the
  // player's pick: Rule of Acquisition #239's "place a card from beneath your {Ferenginar} on top of your deck".
  | { kind: 'pickedFromSource'; source: Extract<CardSource, { kind: 'beneathMission' }>; text: string }
  // A card placed on one of the player's events in the core that pass `test` (#2865), the player's pick: Doctor Chaotica
  // Ruler of the Cosmos's "place a card from one of your Holoprogram events in its owner's discard pile".
  | { kind: 'onYourEvents'; test: DownloadTest[]; text: string }
  | { kind: 'randomInvolved' };

/**
 * Where a cost places: the bottom of the draw deck, its top (#2620), on the ability's own card, or (#2868) beneath the
 * player's mission of a card title, Ferengi Computer's "place this equipment beneath your {Ferenginar}", which cannot be
 * paid when the player commands no such mission (`costPayable`); or (#2865) the discard pile, "in its owner's discard
 * pile", a place and not a discard (Glossary › play and place, p. 18).
 */
export type CostPlaceTo = Extract<
  PlaceTo,
  { kind: 'drawDeckBottom' | 'drawDeckTop' | 'onThis' | 'discardPile' } | { kind: 'beneathMission'; title: string }
>;

/**
 * What a cost returns to its owner's hand: the ability's own card, or (#2975) one of the player's unstopped personnel
 * that passes `test`, never the ability's own card, the player's pick; with `present`, of the source's own group, Umat'Adan
 * Eager Fifth's "return your non-Alpha Jem'Hadar present to its owner's hand"; with `thisShip` (#3052), of the crew of the
 * ability's own ship, Locutus' Borg Cube's "return your {Drone} aboard it to his or her owner's hand".
 */
export type CostReturnOf =
  { kind: 'thisCard' } | { kind: 'yourPersonnel'; test: DownloadTest[]; text: string; present?: true; thisShip?: true };

/**
 * Whom a cost kills: the ability's own card, one of the personnel facing the dilemma at random, or one of the player's
 * personnel that passes a test.
 */
export type CostKillOf =
  | { kind: 'thisCard' }
  | { kind: 'randomAboutToFace' }
  /**
   * "your captive" (#2557, Face Off): a personnel in the player's brig, the player's pick. Other Important Rules › Brig
   * and Captives (p. 13): "When a card uses the phrase "your captive" … this refers to an opponent's personnel in your
   * brig".
   */
  | { kind: 'captive' }
  /**
   * "kill your non-[Voy] personnel aboard your {U.S.S. Equinox}" (#2618, Left with No Choice): one personnel that passes
   * `test` in the crew of a ship of the card title `shipTitled` the player commands, the player's pick; a stopped one
   * too, since the kill names no unstopped one. With `ship` (#2737, The Killers Are Here's "your [TOS] Assassin aboard
   * your [TOS] ship"), a ship that passes that test instead. With `engages` (#2737), only one whose ship may still begin
   * an engagement after his kill: staffed without him, at a mission that is not a headquarters mission ("The engagement
   * involves one of your ships (which must be staffed)", "You cannot begin an engagement at a headquarters mission.",
   * Other Important Rules › Engagements, p. 14). The payment records his ship (`aboard`), "that ship". With `thisShip`,
   * `count` and `notOwned` (#2841), that many personnel the player commands but does not own aboard the ability's own
   * ship, Assimilated Transport's "Kill six personnel you command but do not own aboard this ship".
   */
  | {
      kind: 'yourPersonnelAboard';
      shipTitled?: string;
      ship?: DownloadTest[];
      test: DownloadTest[];
      text: string;
      engages?: true;
      thisShip?: true;
      count?: number;
      notOwned?: true;
    }
  /**
   * One of the player's personnel that passes `test` (#2617), the player's pick: with `presentWithSubject`, only one in
   * the same away team or crew as the personnel the use is for, unstopped and never that personnel itself, as the stop's
   * `presentWithSubject` reads it, The Order of Things' "kill your unique Jem'Hadar present with him or her"; with
   * `onPlanet`, only one in an away team at a planet mission, not aboard a ship, Immoral Choice's "kill one of your [NA]
   * Honor personnel on a planet". "If a card is on a planet, it is present with any other personnel and equipment on the
   * same planet." (Other Important Rules › Present, p. 13) With neither, any of the player's personnel in play.
   * With `presentWith` (#2646), only an unstopped one whose away team or crew holds another unstopped personnel of the
   * player that passes that test, Vorta Discipline's "Kill your Jem'Hadar present with a Treachery Vorta"; a stopped
   * personnel is present with no one (Glossary › stopped, p. 19). With `recordCost` (#2646), the payment records the
   * printed cost of the personnel killed (`OrderCostRecord.killedCost`), which a later step reads ("that Jem'Hadar's
   * cost"). With `present` (#3023), only one of the source's own group (`opts.group`), the source itself too, John
   * Frederick Paxton Man of His Word's "kill your [SF] Dissident personnel present".
   */
  | {
      kind: 'yourPersonnel';
      test: DownloadTest[];
      text: string;
      present?: true;
      presentWithSubject?: true;
      onPlanet?: true;
      presentWith?: DownloadTest[];
      recordCost?: true;
      /** How many (absent, one): Elim Garak Cold-Blooded Mastermind's "kill two of your non-[Car] personnel present" (#3069). */
      count?: number;
    };

/**
 * What a cost removes from the game: the ability's own card, or `count` cards of the discard pile that pass `test`, the
 * player's pick (absent, one): Dark Secrets' "remove two cards in your discard pile from the game" (#2599); or (#3024)
 * `count` of the player's own cards that pass `test` beneath the player's mission of the card title `title`
 * (`beneathMissionCards`, never a dilemma of the bot's), the player's pick: Reyga Young Scientist's "remove two Rule cards
 * from beneath your {Ferenginar} from the game".
 */
export type CostRemoveOf =
  | { kind: 'thisCard' }
  | { kind: 'fromDiscardPile'; test: DownloadTest[]; text: string; count?: number }
  | { kind: 'beneathMission'; title: string; test: DownloadTest[]; text: string; count?: number };

/**
 * Which cards a `commanded` destroy cost takes (#2403): those the player commands that pass `test`. With `present`, only
 * a card of the source's group (`triggerCostGroupOf`), for a trigger of a dilemma's pending action the away team or crew
 * facing it (#2617, Brutal Experiments' "destroy a non-Hand Weapon equipment present"). With `presentWithSubject`
 * (#2868), only a card in the same away team or crew as the personnel the use is for, the subject of a prevent
 * (`targetId` of `costCandidates`), Earring of Li Nalas's "your Hand Weapon he or she is equipped with": "If a card is
 * aboard a ship, it is present with any other personnel and equipment aboard the same ship." (Other Important Rules ›
 * Present, p. 13) With `costAtLeastFacedDilemma` (#3023), only a card whose printed cost is at least the printed cost of
 * the dilemma being faced, none with no dilemma faced, Naomi Wildman Astrometrics Officer's "your Temporal event that has
 * a cost greater than or equal to the cost of that dilemma".
 */
export interface CommandedDestroyScope {
  test: DownloadTest[];
  present?: true;
  presentWithSubject?: true;
  costAtLeastFacedDilemma?: true;
}

/**
 * What a cost destroys besides a selector of the verb destroy (`DestroyOf`): one card the player commands of the scope
 * (#2403), of the card selector `commanded` (`commandedCardsOf`). Grav-Plating Trap's "Destroy one of your
 * non-Hand Weapon equipment to destroy an event."; Four of Twelve Standardization Drone's "Destroy one of your equipment
 * present" needs it too. With `or` (#2868), one card of the scope or of any of those scopes, the player's pick, Earring of
 * Li Nalas's "destroy your Assault event or your Hand Weapon he or she is equipped with".
 */
export type CostDestroyOf = CommandedDestroyScope & {
  kind: 'commanded';
  text: string;
  or?: CommandedDestroyScope[];
};

/** The scopes of a `commanded` destroy cost (#2868): its own, then those of its `or`. */
export const destroyScopesOf = (of: CostDestroyOf): CommandedDestroyScope[] => [of, ...(of.or ?? [])];

/**
 * What a cost reveals: the ability's own card, from the hand; or the whole hand (#2555, Signs of Sentience's "Reveal your
 * hand"), whose cards that pass `counting` the record counts; `countText` names one of them for the log, "Android"; or
 * (#2665) cards of the hand the player picks (`HandPick`), Discreet Inquiry's "reveal a personnel from hand", Broca
 * Grovelling Lackey's "reveal an event from hand". A revealed card stays in the hand: "To reveal a card, show it to all
 * players. … Unless otherwise specified, after you reveal a card, it returns to the location it was revealed from."
 * (Glossary › reveal, p. 19). The record names it, and the payment exposes its id as the cost's card.
 */
export type CostRevealOf = { kind: 'thisCard' } | HandPick | { kind: 'hand'; counting: DownloadTest[]; countText: string };

/**
 * What a cost chooses (#3018): `count` of the player's personnel of the away team or crew of the ability's card, other than
 * that card, that pass `test`, the player's pick: the stopped ones with `stopped`, else the unstopped ones. A choice
 * before "to" is part of the cost: Rudolph Ransom Devious Captain's "lose 5 points and choose two of your stopped [Voy]
 * Treachery personnel present and stop this personnel to unstop those two". It changes no card; the payment exposes the
 * ids as the cost's cards, which the effect takes. The text names stopped personnel, so it may affect them (Glossary ›
 * stopped, p. 20). Tasha Yar Tactical Officer's "one of your personnel present" is picked with her cost too, so she has
 * one offer and not one per personnel.
 */
export interface CostChooseOf {
  kind: 'present';
  stopped?: true;
  count: number;
  test: DownloadTest[];
  text: string;
}

export type CostStep =
  | { kind: 'discard'; of: CostDiscardOf }
  | { kind: 'destroy'; of: DestroyOf | CostDestroyOf }
  | { kind: 'stop'; of: CostStopOf }
  | { kind: 'place'; of: CostPlaceOf; to: CostPlaceTo }
  | { kind: 'return'; of: CostReturnOf }
  | { kind: 'kill'; of: CostKillOf }
  | { kind: 'remove'; of: CostRemoveOf }
  | { kind: 'reveal'; of: CostRevealOf }
  | { kind: 'choose'; of: CostChooseOf }
  /** A counter change of the score: a cost only loses points, `points` below 0. */
  | { kind: 'score'; points: number }
  /**
   * The verb lose on the ability's own card (#2984): `level` levels of `skill`, as `SKILLS` spells it, until the end of the
   * turn, Chang Gorkon's Chief of Staff's "have him lose 2 Treachery".
   */
  | { kind: 'lose'; skill: string; level: number }
  /**
   * The verb lose of all skills on the ability's own card (#3273), save every level of each of `except` (`SkillsKept`),
   * until the end of the turn, Forra Gegen Unorthodox Theorist's "make him lose all his skills (except Honor)".
   */
  | { kind: 'lose'; allSkills: true; except?: SkillsKept };

/** A cost: its steps, paid in their order; none for no cost. */
export type Cost = CostStep[];

/** Whether the step takes a card at random, which the page rolls before the dispatch (`withShuffleOrders`). */
export const stepIsRandom = (step: CostStep): boolean =>
  (step.kind === 'discard' && step.of.kind === 'randomFromHand') ||
  (step.kind === 'place' && step.of.kind === 'randomInvolved') ||
  (step.kind === 'kill' && step.of.kind === 'randomAboutToFace');

/** Whether the step asks the player for cards: a discard from hand, a personnel to stop, a card to place. */
export const stepNeedsPick = (step: CostStep): boolean => {
  switch (step.kind) {
    case 'reveal':
      return step.of.kind === 'fromHand';
    case 'choose':
      return true;
    case 'discard':
    case 'place':
      return step.of.kind !== 'thisCard' && step.of.kind !== 'drawDeckTop' && !stepIsRandom(step);
    case 'remove':
      return step.of.kind !== 'thisCard';
    case 'destroy':
      return step.of.kind === 'commanded';
    case 'kill':
      return step.of.kind === 'captive' || step.of.kind === 'yourPersonnelAboard' || step.of.kind === 'yourPersonnel';
    case 'stop':
      return step.of.kind === 'yourPersonnel';
    case 'return':
      return step.of.kind === 'yourPersonnel';
    // No pick: a counter change and a loss of skill levels on the ability's own card.
    case 'score':
    case 'lose':
      return false;
    default:
      unhandledKind(step);
      return false;
  }
};

/** The steps of a cost that ask the player for cards, in the order they are paid. */
export const pickStepsOf = (cost: Cost): CostStep[] => cost.filter(stepNeedsPick);

/** Whether the cost asks the player for cards: whether any of its steps does. */
export const costNeedsPick = (cost: Cost): boolean => pickStepsOf(cost).length > 0;

/** The options of a step (#2016): a `fromHandChoice` discard's, none for any other step. */
export const costOptionsOf = (step: CostStep): DiscardOption[] =>
  step.kind === 'discard' && step.of.kind === 'fromHandChoice' ? step.of.options : [];

/** How many cards the step's pick takes; for a step with options, the option `option`'s count, 0 with none chosen. */
export function costPickCount(step: CostStep, option?: number): number {
  if (!stepNeedsPick(step)) return 0;
  switch (step.kind) {
    case 'discard':
      if (step.of.kind === 'fromHand') return step.of.count;
      if (step.of.kind === 'fromHandChoice') return (option === undefined ? undefined : step.of.options[option])?.count ?? 0;
      return 1;
    case 'place':
    case 'reveal':
      return step.of.kind === 'fromHand' ? step.of.count : 1;
    case 'stop':
      return step.of.kind === 'yourPersonnel' ? (step.of.count ?? 1) : 1;
    case 'remove':
      return step.of.kind !== 'thisCard' ? (step.of.count ?? 1) : 1;
    case 'choose':
      return step.of.count;
    case 'kill':
      return step.of.kind === 'yourPersonnelAboard' || step.of.kind === 'yourPersonnel' ? (step.of.count ?? 1) : 1;
    // One card. A `score` and a `lose` take no pick, so the guard above returns 0 for them first.
    case 'destroy':
    case 'return':
    case 'score':
    case 'lose':
      return 1;
    default:
      unhandledKind(step);
      return 1;
  }
}

// `count` cards in the words of `text`: "2 × a card", or the text itself when it says the number, "three Androids" (#2865).
const countedText = (count: number, text: string): string =>
  count === 1 || /^(two|three|four|five|six)\b/.test(text) ? text : `${count} × ${text}`;

/**
 * The words of the pick of a cost step (#1866): the task and the button. A step with options (#2016) names the chosen
 * option, or every option while none is chosen.
 */
export function costStepWords(step: CostStep, option?: number): { task: string; action: string } {
  switch (step.kind) {
    case 'discard':
      if (step.of.kind === 'fromHand') {
        const { count, text } = step.of;
        return { task: `Discard ${countedText(count, text)} from your hand`, action: 'Discard' };
      }
      if (step.of.kind === 'fromHandChoice') {
        const chosen = option === undefined ? undefined : step.of.options[option];
        const named = (o: DiscardOption) => (o.drawDeckTop ? o.text : `${o.text} from your hand`);
        return { task: `Discard ${chosen ? named(chosen) : step.of.options.map(named).join(' or ')}`, action: 'Discard' };
      }
      if (step.of.kind === 'beneathMission') return { task: `Discard ${step.of.text}`, action: 'Discard' };
      break;
    case 'reveal':
      if (step.of.kind === 'fromHand') {
        const { count, text } = step.of;
        return { task: `Reveal ${countedText(count, text)} from your hand`, action: 'Reveal' };
      }
      break;
    case 'choose':
      return { task: `Choose ${countedText(step.of.count, step.of.text)}`, action: 'Choose' };
    case 'stop':
      if (step.of.kind === 'yourPersonnel') return { task: `Stop ${step.of.text}`, action: 'Stop' };
      break;
    case 'return':
      if (step.of.kind === 'yourPersonnel') return { task: `Return ${step.of.text} to its owner's hand`, action: 'Return' };
      break;
    case 'kill':
      if (step.of.kind === 'captive') return { task: 'Kill your captive', action: 'Kill' };
      if (step.of.kind === 'yourPersonnelAboard' || step.of.kind === 'yourPersonnel')
        return { task: `Kill ${step.of.text}`, action: 'Kill' };
      break;
    case 'place':
      if (step.of.kind !== 'thisCard' && step.of.kind !== 'randomInvolved') {
        if (step.to.kind === 'onThis') return { task: `Place ${step.of.text} on this card`, action: 'Place' };
        if (step.to.kind === 'drawDeckTop') return { task: `Place ${step.of.text} on top of your draw deck`, action: 'Place on top' };
        if (step.to.kind === 'beneathMission') return { task: `Place ${step.of.text} beneath your ${step.to.title}`, action: 'Place' };
        if (step.to.kind === 'discardPile') return { task: `Place ${step.of.text} in its owner's discard pile`, action: 'Place' };
        const from = step.of.kind === 'fromHand' ? ' from your hand' : '';
        return { task: `Place ${step.of.text}${from} on the bottom of your draw deck`, action: 'Place on bottom' };
      }
      break;
    case 'remove':
      if (step.of.kind === 'fromDiscardPile')
        return {
          task: `Remove ${countedText(step.of.count ?? 1, step.of.text)} in your discard pile from the game`,
          action: 'Remove',
        };
      if (step.of.kind === 'beneathMission')
        return {
          task: `Remove ${countedText(step.of.count ?? 1, step.of.text)} from beneath your ${step.of.title} from the game`,
          action: 'Remove',
        };
      break;
    case 'destroy':
      if (step.of.kind === 'commanded') return { task: `Destroy ${step.of.text}`, action: 'Destroy' };
      return { task: 'Destroy this card', action: 'Destroy' };
    // No pick, so no words: a counter change and a loss of skill levels on the ability's own card.
    case 'score':
    case 'lose':
      break;
    default:
      unhandledKind(step);
  }
  return { task: '', action: 'Use' };
}
