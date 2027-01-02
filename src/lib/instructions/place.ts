// The data half of the instruction kind `place` (#3231, #3167): its types, its builders and its spec. The game half is
// the folder `src/app/decks/practice/game/instructions/place/`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a place from there as before. The selectors and destinations that other kinds read are here too, as
// types: a download's destinations share `PlaceTo`, and a cost's place shares `HandPick`.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { CardSelector, CardSource, DownloadTest } from '../effectSteps';
import { coverUsers, type FromHand } from './shared';
import type { InstructionSpec } from './index';

/**
 * The cards a place takes (#2316, `PlaceInstruction`), read when the stage runs:
 * - `thisCard`: the trigger's own card, while it is in the core (Oo-mox's "place this event"); to `drawDeck` (#2697), the
 *   interrupt the order played, out of the resolving zone or from the discard pile, which the `shuffle` after it
 *   shuffles: Historical Monitor's "shuffle this interrupt into your deck";
 * - `overcomeDilemma`: the dilemma the trigger's `stopped`, `killed` or `brigged` event names, while it is beneath a
 *   mission: "Each dilemma beneath a mission is an overcome dilemma" (Glossary › dilemma). A dilemma anywhere else is not
 *   one and stays (Shran In Archer's Debt's "take your overcome dilemma"). For a place beneath a mission (#2491), the
 *   dilemma the trigger's `aboutToReturn` event names, while it is the face-up top card of the dilemma stack: the place
 *   overcomes it, "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary › dilemmas,
 *   p. 17), Playing by the Rules' "place that dilemma beneath their non-headquarters mission instead";
 * - `drawDeckTop` (#2317): the top `count` cards of the draw deck, top first. No pick; a short draw deck places what it
 *   holds ("place the top card of your deck on this event", Rule of Acquisition #102, Learning Curve);
 * - `unchosenDilemmas` (#2317): the player picks 0 to `upTo` (`'any'`: all) of the unchosen dilemmas of the trigger's
 *   `dilemmasChosen` event that are still on the dilemma pile, where 2.d put them, the selector `unchosenDilemmas` of the
 *   verb examine. The ids come from the event, never the bottom of the pile, so a second response that took one leaves
 *   the rest as they were. With `dilemmaTypes`, only a dilemma of one of those types, a dual dilemma being both. "you
 *   may place one unused planet dilemma or space dilemma on this event instead of beneath your dilemma pile" (#2177,
 *   Storage Compartment), "you may place any unchosen dilemmas face down on this event" (Heightened Perception). A
 *   placed card is always face up on this table (#809), so "face down" is not modelled: in a solo game the player chose
 *   the dilemmas and knows them;
 * - `fromSource`: the cards of `source` that come first, one for each card of the selector `onePer` (#2318, Akritirian
 *   Detention Facility's "for each personnel that used a skill to complete this mission, take one of your personnel
 *   from your opponent's brig"), or with `perPick` one for each card the discard of the stage's lead took (#2548, Rescue
 *   Captives' "Discard any number of cards from hand to take an equal number of your personnel from your opponents'
 *   brigs"). An empty source places none;
 * - `revealedThisWay` (#2548): the cards the reveal of the stage's lead revealed, "the cards revealed this way", with
 *   `couldBeFacedThere` only the dilemmas that could be faced at the mission they go beneath: at a planet mission a
 *   planet or dual dilemma, at a space mission a space or dual dilemma ("*Dual* dilemmas may be used at planet
 *   missions or space missions", Types of Cards › Dilemma, p. 6). Field Studies' "Place face up beneath that mission
 *   any dilemmas that could be faced there."; Lauren Seductress and Malcolm Reed Weapons Expert place a revealed dilemma
 *   beneath a mission too. The rest stay where they were;
 * - `costShip` (#2347): the ship the order's card was aboard when its `returnThisToHand` cost was paid (#2021, "return
 *   him to his owner's hand to place that ship at your mission"), with its crew and the cards on it. None when the card
 *   was aboard no ship;
 * - `fromHand` (#2354): the cards of the hand the player picks, `count` of them or the whole hand when it holds fewer,
 *   in the order picked (Optimism's "Place a card from hand on the bottom of your deck"). A cost's place of the hand
 *   (`CostPlaceOf`) shares it.
 * - `pickedFromSource` (#2359): the player picks 0 to `upTo` cards of `source`, then of `orFrom` after them: "take up to
 *   four cards from your discard pile and shuffle them into your deck" (#2015, Three of Nine Tactician Drone), "take a
 *   card from your discard pile and place it on top of your deck" (#2190, Duranja).
 */
export type PlaceOf =
  | { kind: 'thisCard' }
  // The cards the stage's `setAsideFromHand` draw set aside (#2569), in the player's order: "then put the cards you set
  // aside on top of your deck in any order", the first picked on top.
  | { kind: 'setAside' }
  | { kind: 'overcomeDilemma' }
  | { kind: 'drawDeckTop'; count: number }
  // The top `count` cards of the table's dilemma pile, top first, with no pick (#2644, A British Tar's "place the top two
  // cards of the opponent on your left's dilemma pile"): the bot's pile on the solo table and in a bot game (#2361). A
  // short pile places what it holds. To a `BeneathPickedMissionTo` (#2734, Ja'chuq), the player picks the mission.
  | { kind: 'dilemmaPileTop'; count: number }
  | UnchosenDilemmasOf
  | FromSourceOf
  | { kind: 'costShip' }
  | YourShipOf
  | RevealedThisWayOf
  | HandPick
  | PickedFromSourceOf
  | SelectedOf
  | PlacedShipCrewOf
  | AtOneMissionOf
  | ShipToShipOf;

/**
 * "Take up to three personnel and/or an equipment you command aboard your ship and place them aboard another ship you
 * command" (#3275, Central Plexus, `PlaceOf`): the player picks a ship of theirs (`aboardOtherShip`) and cards of the crew
 * of one other ship of theirs, at any mission, the same or another. Each card passes the test of one of `limits`, and
 * the pick holds at most `max` cards of each limit's test. None is a pick too: "up to". A place is no move and no play
 * (Glossary › play and place, p. 18), so neither ship uses Range and no cost is paid.
 */
export interface ShipToShipOf {
  kind: 'shipToShip';
  limits: { test: DownloadTest[]; max: number }[];
  /** Its words for the panel: "up to three personnel and an equipment". */
  text: string;
}

/**
 * "any number of your Jem'Hadar and equipment at a mission" (#2623, Invasive Transporters, Dimensional Shifting,
 * `PlaceOf`): the player picks one mission, a ship of the player's there (`aboardShipThere`), and any number of the cards
 * at that mission, in its away team or aboard another ship there, that pass `test`. A place is no move and no play
 * (Glossary › play and place, p. 18), so it uses no Range and pays no cost.
 */
export interface AtOneMissionOf {
  kind: 'atOneMission';
  test: DownloadTest[];
  /** Its words for the panel: "your Jem'Hadar and equipment". */
  text: string;
  /**
   * "at this mission" (#3056, Robin Lefler Mission Specialist): only the mission the order's own card is at, in its away
   * team or aboard a ship there; with the card at no mission, none.
   */
  here?: true;
  /** "your stopped personnel" (#3056, Robin Lefler Mission Specialist): only the cards that are stopped. */
  stopped?: true;
}

/**
 * "place one of your personnel aboard that ship aboard the ship attempting the mission" (#2674, Warp Speed Transfer,
 * `PlaceOf`): one unstopped personnel the player picks from the crew of the ship an earlier place of the same effect put
 * on a ship row (`yourShip`), the ship its record names. With no ship placed, or no unstopped personnel aboard it, the
 * place has no effect.
 */
export interface PlacedShipCrewOf {
  kind: 'placedShipCrew';
}

/**
 * Each card a selector names (#2696, `PlaceOf`), read when the stage runs, with no pick: Holding Cell's "each player
 * places each copy of that personnel they command on this event", the selector `namedPersonnel`; Genesis Planet's "each
 * personnel and equipment on this planet" (#2857), the selector `awayTeamHere`. `text` names the cards for the panel.
 * Into the draw deck (#2880), the selector `eventSubject`: Katherine Pulaski Chief Medical Officer's "shuffle each of
 * those personnel into your deck", with the row's `shuffle` after it.
 */
export interface SelectedOf {
  kind: 'selected';
  of: CardSelector;
  text?: string;
}

/**
 * "your ship with your Engineer aboard" (#2559, Exceed Engine Output, `PlaceOf`): a ship of the player's, at a mission,
 * with a personnel of its crew that passes `crewTest`, which the player picks with the mission it goes to. A `modify`
 * (#2624) picks it too: with `test` only a ship that passes it, Opportunity Seized's "your [Fer] ship"; with
 * `commanderAboard` only a ship whose crew holds its Commander, Full Throttle's "your ship with its corresponding
 * Commander aboard". With `atMissionTitled` (#2612) only a ship on the ship row of a mission of one of those card titles,
 * lower case, Transwarp Conduit's "your ship at {Grid 986} or {Unicomplex}": "When you name a card, you do so by card
 * title only" (Glossary › naming cards, p. 18). With `notAtAttemptedMission` (#2674) only a ship at a mission other
 * than the one an attempt in progress is at, Warp Speed Transfer's "from a different mission"; with no attempt, none.
 * With none of them, any ship of the player's.
 */
export interface YourShipOf {
  kind: 'yourShip';
  crewTest?: DownloadTest[];
  test?: DownloadTest[];
  commanderAboard?: true;
  atMissionTitled?: string[];
  notAtAttemptedMission?: true;
  /**
   * "one of your stopped ships (or your ship that is not staffed)" (#2623, Enduring Love): a stopped ship, or one whose
   * crew holds no personnel. "Staffed" reads as `staffedShipAtThisMission` reads it; the staffing icons are not checked.
   */
  stoppedOrUnstaffed?: true;
  /** Only a ship at a mission of this type (#2623, Enduring Love's "at a space mission"). */
  atMissionType?: 'planet' | 'space';
  /** Only a ship at a mission of this printed span or more (#2623, Emergency Repairs' "a mission with span 4 or more"). */
  atMissionMinSpan?: number;
  /**
   * Only a staffed ship (`isStaffed`, #2738, Silent Strike's "your staffed ship") placed on a core card of this card
   * title, lower case, never one on a ship row: "Take your staffed ship off Engage Cloak". "When you name a card, you do
   * so by card title only" (Glossary › naming cards, p. 18).
   */
  onCoreCardTitled?: string;
  text: string;
}

/** The first cards of a source a place takes (#2318, #2548, `PlaceOf`): one for each card of `onePer`, or each pick. */
export type FromSourceOf =
  | { kind: 'fromSource'; source: CardSource; onePer: CardSelector; perPick?: never }
  | { kind: 'fromSource'; source: CardSource; perPick: true; onePer?: never };

/**
 * The cards revealed this way a place takes (#2548, `PlaceOf`): with `couldBeFacedThere`, only those that could be faced
 * at the mission. An attempt ability's place (#2665, `AttemptPlaceStep`) takes the cards its cost's reveal picked from
 * the hand, all of them: Discreet Inquiry's "Place the revealed personnel on top of your deck".
 */
export interface RevealedThisWayOf {
  kind: 'revealedThisWay';
  couldBeFacedThere?: true;
  /**
   * Only a revealed card that passes this test (#3090), to the top of the draw deck: Benjamin Finney Bitter Records
   * Officer's "places each revealed personnel with that skill on top of his or her owner's deck". With `namedSkill`, each
   * test with the skill the played card named (`withNamedSkill`); none named, none passes.
   */
  test?: DownloadTest[];
  namedSkill?: true;
  /**
   * Only a dilemma of this printed cost or less (#2841, Malcolm Reed Weapons Expert's "If that dilemma costs 3 or less,
   * place it face up beneath your non-[HQ] mission"); one that costs more stays where it was.
   */
  maxCost?: number;
}

/** N cards of the hand that pass `test`, never the ability's own card, "a [Car] ship", "two cards" (#2340, #2354). */
export interface HandPick {
  kind: 'fromHand';
  count: number;
  test?: DownloadTest[];
  text: string;
  /** "May place a personnel from hand" (#2547): 0 to `count`, the player's pick; absent: exactly `count`. */
  upTo?: true;
  /**
   * "then place the same number of cards from hand on the bottom of your deck" (#2916, Jadzia Dax Soldier of Fortune): as
   * many cards as the effect's draws drew in its earlier stages, read from their records; `count` is not read. A place instruction's
   * only, never a cost's.
   */
  perDrawn?: true;
  /**
   * An attempt ability's cost (#2399): only a card that shares no species with the personnel the use changes, Infinite
   * Combinations' "discard a personnel of a different species from hand". Read where the target is known. Of a trigger's
   * prevent (#2864), the target is the personnel the use is for (`costAnchoredOnSubject`).
   */
  notSpeciesOfTarget?: true;
  /**
   * An attempt ability's cost (#2563): only a ship of the same class as the ship the personnel the use changes is
   * aboard, Helping Hand's "discard a ship that is the same class as the ship he or she is aboard from hand" (the `Class`
   * column). Read where the target is known; a target aboard no ship takes no card.
   */
  sameClassAsTargetShip?: true;
  /**
   * "a card from hand that has the same title as a unique card you command" (#2553, Optimism): only a card of the card
   * title of a unique card the player commands (`commandedCardsOf`), read when the cost is offered and paid. "When you
   * name a card, you do so by card title only" (Glossary › naming cards, p. 18).
   */
  sameTitleAsCommandedUnique?: true;
}

/** The cards of a source a place picks (#2359, `PlaceOf`): 0 to `upTo`, those of `orFrom` after `source`'s. */
export interface PickedFromSourceOf {
  kind: 'pickedFromSource';
  source: CardSource;
  upTo: number;
  orFrom?: CardSource;
  /** Only the cards that pass it (#2401), by their printed cards, "a [Baj] personnel"; absent: any. */
  test?: DownloadTest[];
  /** Its words for the panel: "a [Baj] personnel you do not command". */
  testText?: string;
  /** Exactly `upTo`, or each candidate when fewer (#2619): "place the Kai, Prylar, or Vedek you command", no "may". */
  exactly?: true;
  /**
   * "You do not command" (#2401): never a card of the card title of a personnel the player commands on the table, so
   * the place gives no second copy of a unique personnel ("When you name a card, you do so by card title only",
   * Glossary › naming cards, p. 18).
   */
  notCommanded?: true;
  /**
   * "Any other card" (#2910, Ocett Dogged Rival's "you may discard the top card of your deck to place any other card from
   * your discard pile on top of your deck"): never a card the effect's cost discarded (the `ids` of its `discard` record).
   */
  otherThanCostDiscarded?: true;
  /**
   * As many cards of the pick must pass this test as do not (#2620, Lasting Peace's "an equal number of [Baj] personnel
   * and non-[Baj] personnel"), with none of each allowed. With `upTo` of `Infinity` the count is the player's.
   */
  equallyOf?: DownloadTest[];
}

/** The unchosen dilemmas a place picks (#2177, #2317, `PlaceOf`). */
export interface UnchosenDilemmasOf {
  kind: 'unchosenDilemmas';
  upTo: number | 'any';
  dilemmaTypes?: ('planet' | 'space')[];
  /** The words of the dilemmas, for the panel: "unused planet dilemma or space dilemma". */
  testText: string;
}

/**
 * Where a place puts its cards (#2316, `PlaceInstruction`):
 * - `beneathMission`: beneath the first mission of the player's whose card title is `title` ("When you name a card, you
 *   do so by card title only", Glossary › naming cards, p. 18), as a card under a mission. The title is the row's.
 *   With no title (#2491, `BeneathPickedMissionTo`), beneath the mission the player picks;
 * - `dilemmaPileBottom`: the bottom of the table's dilemma pile, face up, as a `move` to the bottom lands. The table
 *   holds one dilemma pile, the bot's in a bot game; no ruling of `docs/rulebook/` says whose pile "your dilemma pile"
 *   is for an opponent's dilemma, and the rulebook sends other dilemmas "face up on the bottom of [their owner's]
 *   dilemma pile";
 * - `onThis` (#2317): on the trigger's own card, while it is in the core (`placedOn`). An order's place of `fromHand`
 *   (#2516, Watch Dog's "Place an interrupt from hand on this event") puts the picked cards on the order's card;
 * - `aboardShipHere`: aboard the player's ship at the mission whose card is the trigger's source (#2318, Akritirian
 *   Detention Facility's "place him or her aboard your ship here"): the first ship there that a card of `prefer` is
 *   aboard, else the first ship there. With no ship there the place has no effect;
 * - `drawDeckTop` (#2320): on top of the draw deck, with no shuffle (#2359, Duranja), the hand's cards too (#2909, William
 *   Gardner);
 * - `joinsAttempt` (#2401): into the attempting group of the attempt in progress, the away team at a planet mission or
 *   the crew of the attempting ship, so the card "joins the mission attempt" (Accession; Warp Speed Transfer and Lending
 *   a Hand need it too). With no attempt the place has no effect;
 * - `drawDeckBottom` (#2354): on the bottom of the draw deck, one card after another, the last at the very bottom;
 * - `drawDeck` (#2359): into the draw deck, at its top, for the row's `shuffle` after it to shuffle in (Three of Nine
 *   Tactician Drone);
 * - `discardPile` (#2320): in the discard pile;
 * - `core` (#2320): in the core;
 * - `presentWithThis` (#2320): into the away team or crew of the trigger's own card;
 * - `aboardShip` (#2320): aboard one of the player's ships of an affiliation, which the player picks. `text` names it;
 * - `aboardThis` (#2320): aboard the played ship; a place of `fromHand` (#2909, U.S.S. Voyager Home Away From Home) too;
 * - `shipRow` (#2021, #2347): the ship row of a mission the player picks, never the one the ship is at. With `at`, only
 *   a mission with that quadrant letter and of that type: Harry Kim's "one of those missions", his four [DQ] space
 *   missions. `atText` names the missions for the panel: "your mission", "one of those missions". A placement is not a
 *   move, so it uses no Range: even a text that says "move" a ship "neither requires adequate range remaining nor does
 *   it use up a portion of the ship's remaining range" (Execute Orders › Move a Ship, p. 10). With no mission to go to,
 *   the place has no effect and the player ends it (Glossary › actions › Effects, p. 15).
 * The verb place takes the first four, `drawDeckBottom`, `shipRow`, and `drawDeck` and `drawDeckTop` from the discard pile (#2359); a download (`DownloadTo`) takes the rest, and `onThis`.
 */
export type PlaceTo =
  | { kind: 'beneathMission'; title: string }
  | BeneathPickedMissionTo
  | { kind: 'dilemmaPileBottom' }
  | { kind: 'onThis' }
  | { kind: 'drawDeckTop' }
  | { kind: 'joinsAttempt' }
  | { kind: 'drawDeckBottom' }
  | { kind: 'drawDeck' }
  | { kind: 'discardPile' }
  | { kind: 'core' }
  | { kind: 'presentWithThis' }
  | AboardShipTo
  | { kind: 'aboardThis' }
  | { kind: 'aboardShipHere'; prefer: CardSelector }
  // Beneath the mission of the trigger's event (#2644), "that mission", as the use recorded it (`eventMission`): A British
  // Tar's mission whose attempt failed, after that attempt ended. With no such mission the place has no effect.
  | { kind: 'beneathEventMission' }
  | ShipRowTo
  | HeadquartersTo
  // "then place this event on that ship" (#2559, Exceed Engine Output): the ship the place before it in the stage placed,
  // its `placedOn`; with no ship placed, the card stays where it is.
  | { kind: 'onPlacedShip' }
  // "aboard a ship at the same mission" (#2623, `AtOneMissionOf`): the crew of the ship the player picks at the mission
  // of the picked cards. With `orDown`, the verb beam (#3056, Robin Lefler Mission Specialist's "beam any number of
  // your stopped personnel at this mission"): aboard a ship there, from the away team or another ship, or down from the
  // ships to the mission when it is a planet or headquarters mission: "Beaming cannot be used to move from one mission
  // to another mission." (2. Execute Orders › Order – Beam Personnel, p. 10).
  | { kind: 'aboardShipThere'; orDown?: true }
  // "aboard another ship you command" (#3275, `ShipToShipOf`): the crew of the ship the player picks, at any mission,
  // which is not the ship the picked cards are aboard.
  | { kind: 'aboardOtherShip' };

/**
 * A place aboard one of the player's ships (#2320, `PlaceTo`): a download's, of an `affiliation`, which the player picks;
 * or (#2605) a place of the hand's, of the card title `titled`, any subtitle, Forcing Their Way's "aboard your {U.S.S.
 * Equinox}": the first such ship, with no pick ("When you name a card, you do so by card title only", Glossary › naming
 * cards, p. 18); or (#2910) of a ship of the `keyword`, Juel Ducane Above Reproach's "aboard your Temporal ship", the first
 * such ship too. With no such ship the place has no effect. `text` names the ship.
 */
export type AboardShipTo = { kind: 'aboardShip'; text: string } & (
  | { affiliation: string; titled?: never; keyword?: never }
  | { titled: string; affiliation?: never; keyword?: never }
  | { keyword: string; affiliation?: never; titled?: never }
);

/**
 * A place "on your headquarters mission" (#2547, `PlaceTo`): into the away team of a headquarters mission the player
 * commands, or aboard a ship a replacement row allows (Finding Our Way), the destinations of
 * `headquartersDestinationsOf` (`game/placeTo.ts`). With `whereCouldBePlayed`, only a headquarters where the card could be
 * played, Common Ground's "place a personnel from hand on a headquarters mission where that personnel could be played".
 * The player picks among the destinations, the first by default; with none, the place has no effect (Glossary ›
 * actions › Effects, p. 15). A place is no play: "When you "place" a card somewhere in play … you have not "played" that
 * card" (Glossary › play and place, p. 18), so no cost is paid. With `titled` (#2878), only a headquarters mission of that
 * card title, any subtitle, Charles Whatley's "place them on your [HQ] {Mouth of the Wormhole}": "When you name a card,
 * you do so by card title only" (Glossary › naming cards, p. 18). A ship a replacement row allows stays a destination:
 * Finding Our Way's "When a card instructs you to place a personnel on your headquarters mission" covers a titled one.
 */
export interface HeadquartersTo {
  kind: 'headquarters';
  whereCouldBePlayed?: true;
  titled?: string;
  /**
   * With `titled` (#2958), a mission of that card title of any type, not a headquarters alone: Tajor's "place him on your
   * {Cardassia Prime}", a title that names a planet mission too. Not a place on a headquarters mission, so no
   * replacement row's ship is a destination.
   */
  anyType?: true;
}

/**
 * A place beneath a mission the player picks (#2491, `PlaceTo` `beneathMission` with no title): with `notHeadquarters`
 * never a headquarters mission, and the attempted mission the pick's default. `atText` names the missions for the
 * panel: "your non-headquarters mission". With no mission to go to, the place has no effect.
 */
export interface BeneathPickedMissionTo {
  kind: 'beneathMission';
  atText: string;
  notHeadquarters?: true;
  /** Only a mission of this type (#2548, Field Studies' "your space mission"); absent: any. */
  missionType?: 'planet' | 'space';
  /**
   * Only the attempted mission (#2621, Analyze's and Essential Regrets' "overcome that dilemma"), with no pick: "4.
   * Overcoming Dilemmas" puts an overcome dilemma beneath the attempted mission (Glossary › attempting missions, p. 16).
   */
  attempted?: true;
  /**
   * Only a mission worth this many points or more (#2841, Leeta Union Member's "your mission that is worth 40 or more
   * points"), as `PerMissionTest.minPoints` reads them: the points of the view, a change to them included.
   */
  minPoints?: number;
  /**
   * "beneath this mission" of a card at a mission (#2841, Assimilated Transport): only the mission the ability's own card
   * is at, with no pick; none when it is at none.
   */
  here?: true;
}

/** Whether a place beneath a mission is a pick of the player's (#2491), not the mission of a card title. */
export const beneathPickedMission = (to: PlaceTo): to is BeneathPickedMissionTo => to.kind === 'beneathMission' && !('title' in to);

/**
 * The ship row of a mission a place picks (#2021, #2347, `PlaceTo`). With `attempted` (#2674, Warp Speed Transfer's
 * "move your staffed ship to that mission"), only the mission of the attempt in progress, with no pick; with no attempt,
 * none, so the place has no effect.
 */
export interface ShipRowTo {
  kind: 'shipRow';
  atText: string;
  // `headquarters` (#2623): Enduring Love's "placed at your [HQ] mission"; a mission whose card lets a ship placed "at
  // your [H] mission" be placed there instead (#2863, Caretaker's Array, `headquartersPlacementMissionsOf`) is one too.
  at?: { quadrant?: string; missionType?: 'space' | 'planet' | 'headquarters' };
  attempted?: true;
  /** Never a headquarters mission (#2738, Silent Strike's "a non-headquarters mission"). */
  notHeadquarters?: true;
  /**
   * "place it here" (#2823, Sector 21396 Commandeer Prototype): the ship row of the mission whose card is the trigger's
   * own, with no pick. A download reads it (`placeDownloaded`), and its record keeps the ship's id (`shipId`). A place
   * of a ship the player picks from a source (#3056, Joaquin Superhuman Lieutenant's "take a ship from your discard pile
   * and place it at this mission") reads it as the mission the order's own card is at.
   */
  here?: true;
}

/**
 * The verb place (#2316, Glossary › play and place, p. 18): the cards of `of` go to `to` through the interpreter's move
 * primitive (`game/instructions/place/`). "When you "place" a card somewhere in play … you have not "played" that card", so a place
 * is its own event, `placed`, and never `played`. With no card, or no destination, it has no effect (Glossary › actions
 * › Effects, p. 15). "place this event beneath your Ferenginar" (#2190, Oo-mox); "take your overcome dilemma and place
 * it on the bottom of your dilemma pile" (#2166, Shran In Archer's Debt); "place the top card of your deck on this event"
 * (#2190, #2317, Rule of Acquisition #102, Learning Curve); "take one of your personnel from your opponent's brig and
 * place him or her aboard your ship here" (#2318, Akritirian Detention Facility); "place that ship at your mission" (#2021,
 * #2347, Geordi La Forge Battleship Engineer); "take up to four cards from your discard pile and shuffle them into your
 * deck" (#2015, #2359, Three of Nine Tactician Drone). A place of the unchosen dilemmas, of the cost's ship, or of a
 * source's cards the player picks, waits for the player's pick; every other selector needs no input, and a take runs it at once (`placeNeedsNoPick`).
 */
export interface PlaceInstruction {
  kind: 'place';
  of: PlaceOf;
  to: PlaceTo;
  /**
   * "You now command that personnel" (#2605, Condition Captive): each card the place puts in play is the player's to
   * command (`CardInstance.commander`), even one the bot owns. Only the place of a `pickedFromSource` on a headquarters
   * mission reads it.
   */
  takesCommand?: true;
  /**
   * "You now command that ship (it becomes [NA])" (#3056, Joaquin Superhuman Lieutenant): the affiliation, lowercased as
   * the card data writes it, kept on each card the place puts in play (`CardInstance.keptAffiliation`), which replaces
   * its own: "When a card becomes a different affiliation, it loses its previous affiliation." (How the Card Types Fit
   * Together › Affiliations, p. 6). Other texts say it too: "You now command that ship (it becomes [Kli])", "(It becomes
   * [Bor].)". Only the place of a `pickedFromSource` on a ship row reads it.
   */
  becomes?: string;
  /**
   * A "may" (#2874), the lead of its stage: Vash Treasure Hunter's "you may place a card from your discard pile on the
   * bottom of your deck, then draw a card", whose Skip skips the draw after it too.
   */
  may?: boolean;
  /**
   * The "otherwise" of an `ifPicked` draw before it (#3042, Zek The Grand Nagus's "If it is a [Fer] personnel, draw it;
   * otherwise, place it beneath your {Ferenginar}"): the place runs only when the card the stage's reveal picked fails
   * this test, and has no effect with no card picked.
   */
  unlessPicked?: DownloadTest[];
}

// The instruction builders of the registries' rows.
/** The verb place of `count` cards of the hand the player picks, to the bottom of the draw deck in pick order (#2354). */
export const bottomFromHand = (count: number): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'fromHand', count, text: count === 1 ? 'a card' : `${COUNT_WORDS[count] ?? count} cards` },
  to: { kind: 'drawDeckBottom' },
});
const COUNT_WORDS: Readonly<Record<number, string>> = { 2: 'two', 3: 'three', 4: 'four', 5: 'five' };
/**
 * The verb place of `count` cards of the hand that pass `test`, which the player picks, on the ability's own card in the
 * core (#2516): Watch Dog's "Place an interrupt from hand on this event." A place, not a play (Glossary › play and
 * place, p. 18).
 */
export const fromHandOnThis = (count: number, text: string, test: DownloadTest[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'fromHand', count, test, text },
  to: { kind: 'onThis' },
});
/** "take your overcome dilemma and place it on the bottom of your dilemma pile" (#2166, #2316): the verb place. */
export const overcomeDilemmaToPile = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'overcomeDilemma' },
  to: { kind: 'dilemmaPileBottom' },
});
/**
 * "place that dilemma beneath their non-headquarters mission instead" (#2491, Playing by the Rules): the verb place, the
 * faced dilemma beneath the non-headquarters mission the player picks.
 */
export const facedDilemmaBeneathMission = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'overcomeDilemma' },
  to: { kind: 'beneathMission', atText: 'your non-headquarters mission', notHeadquarters: true },
});
/**
 * "overcome that dilemma" (#2621, Analyze, Essential Regrets): the verb place, the faced dilemma beneath the attempted
 * mission, with no pick. "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary ›
 * dilemmas, p. 17). As Playing by the Rules' place, it gives a `placed` event and no `dilemmaOvercome`.
 */
export const facedDilemmaOvercome = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'overcomeDilemma' },
  to: { kind: 'beneathMission', atText: 'the attempted mission', attempted: true },
});
/**
 * "Place face up beneath that mission any dilemmas that could be faced there." (#2548, Field Studies): the verb place,
 * the cards the reveal before it revealed that could be faced at the mission, beneath the mission of `missionType` the
 * player picks. A placed card is always face up on this table (#809).
 */
export const revealedBeneathMission = (atText: string, missionType: 'planet' | 'space'): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'revealedThisWay', couldBeFacedThere: true },
  to: { kind: 'beneathMission', atText, missionType },
});
/** "you may place … unchosen dilemmas … on this event" (#2177, #2317): the verb place of the player's pick. */
export const unchosenOnThis = (upTo: number | 'any', testText: string, dilemmaTypes?: ('planet' | 'space')[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'unchosenDilemmas', upTo, testText, ...(dilemmaTypes ? { dilemmaTypes } : {}) },
  to: { kind: 'onThis' },
});
/** Whether a dilemma passes the types of a place's unchosen dilemmas (#2177): its `dilemmatype`, P, S or D (both), lowercased. */
export function unchosenTypeTakes(step: Pick<UnchosenDilemmasOf, 'dilemmaTypes'>, card: { dilemmatype?: unknown } | undefined): boolean {
  if (!step.dilemmaTypes) return true;
  const type = String(card?.dilemmatype ?? '').toLowerCase();
  return type === 'd' || step.dilemmaTypes.some((t) => type === t[0]);
}
/** "place each personnel and equipment on this planet into their owner's discard pile" (#2857, Genesis Planet). */
export const discardAwayTeamHere = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'selected', of: { kind: 'awayTeamHere' }, text: 'each personnel and equipment on this planet' },
  to: { kind: 'discardPile' },
});
/**
 * "for each personnel that used a skill to complete this mission, take one of your personnel from your opponent's brig
 * and place him or her aboard your ship here." (#2283, #2318, Akritirian Detention Facility): the verb place.
 */
export const fromBotBrigPerUser = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'fromSource', source: { kind: 'botBrig' }, onePer: coverUsers() },
  to: { kind: 'aboardShipHere', prefer: coverUsers() },
});
/**
 * "Choose an event. The owner of that event shuffles it into his or her deck." (#2403, Lustful Distraction): the verb
 * place of one event in play the player picks into the draw deck, which the `shuffle` after it shuffles.
 */
export const eventInPlayToDeck = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'eventsInPlay' }, upTo: 1, testText: 'an event' },
  to: { kind: 'drawDeck' },
});
/** "take up to four cards from your discard pile and shuffle them into your deck" (#2015, #2359): the verb place. */
export const fromDiscardToDeck = (upTo: number): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo },
  to: { kind: 'drawDeck' },
});
/**
 * "place one of your Medical personnel here in their owner's discard pile" (#2822, Beta Cassius): the verb place, up to
 * `upTo` cards at the mission just completed, or aboard the completing ship. A place is no kill and no discard.
 */
export const fromCompletedMissionToDiscard = (
  upTo: number,
  testText: string,
  test: DownloadTest[],
  opts: { exactly?: true; aboardCompletingShip?: true } = {},
): PlaceInstruction => ({
  kind: 'place',
  of: {
    kind: 'pickedFromSource',
    source: { kind: 'atCompletedMission', ...(opts.aboardCompletingShip ? { aboardCompletingShip: true as const } : {}) },
    upTo,
    test,
    testText,
    ...(opts.exactly ? { exactly: true as const } : {}),
  },
  to: { kind: 'discardPile' },
});
/** "then put the cards you set aside on top of your deck in any order" (#2569). */
export const setAsideOnTop = (): PlaceInstruction => ({ kind: 'place', of: { kind: 'setAside' }, to: { kind: 'drawDeckTop' } });
/** "place the top card of your deck on this event" (#2190, #2317): the verb place, the top `count` of the draw deck. */
export const topOnThis = (count: number): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'drawDeckTop', count },
  to: { kind: 'onThis' },
});
/** "place this event beneath your Ferenginar" (#2190, #2316): the verb place, the title the row's. */
export const beneathMission = (title: string): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'thisCard' },
  to: { kind: 'beneathMission', title },
});
/**
 * "take a card from your discard pile and place it on top of your deck" (#2190, #2359): the verb place, no shuffle. With
 * a test (#2604, Diversionary Tactics' "a [Fed] card"), only a card that passes it.
 */
export const fromDiscardToDeckTop = (testText?: string, test?: DownloadTest[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, ...(test && testText ? { test, testText } : {}) },
  to: { kind: 'drawDeckTop' },
});
/**
 * "Place an equal number of [Baj] personnel and non-[Baj] personnel from your discard pile on top of your deck in any
 * order." (#2620, Lasting Peace): any number of cards of the discard pile that pass `test`, as many that pass `equallyOf`
 * as do not, in the order picked, the last one on top.
 */
export const equallyFromDiscardToDeckTop = (testText: string, test: DownloadTest[], equallyOf: DownloadTest[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: Infinity, test, testText, equallyOf },
  to: { kind: 'drawDeckTop' },
});
/**
 * "take a personnel from your discard pile and place him or her on the bottom of his or her owner's deck" (#2402, Old
 * Feelings, Signs of Sentience): the verb place, one card of the discard pile that passes `test`, or up to `upTo` (#2822),
 * to the bottom of the draw deck, in the order picked.
 */
export const fromDiscardToDeckBottom = (testText: string, test: DownloadTest[], upTo = 1): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, test, testText },
  to: { kind: 'drawDeckBottom' },
});
/** "place that ship at your mission" (#2021, #2347): the verb place, the cost's ship to a mission's ship row. */
export const placeShip = (atText: string, at?: ShipRowTo['at']): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'costShip' },
  to: { kind: 'shipRow', atText, ...(at ? { at } : {}) },
});

/**
 * Whether a place runs with no pick of the player (#2316): it follows from its selector, the unchosen dilemmas a pick,
 * the cost's ship a pick of its mission (#2347), the faced dilemma a pick of its mission (#2491), the hand a pick of
 * its cards (#2354) and the cards of a source a pick of them (#2359).
 */
export const placeNeedsNoPick = (step: PlaceInstruction): boolean => {
  switch (step.of.kind) {
    // Playing by the Rules (#2491): the mission it goes beneath is a pick; the attempted mission (#2621) is none.
    case 'overcomeDilemma':
      return !beneathPickedMission(step.to) || !!step.to.attempted;
    // Ja'chuq (#2734): the top of the dilemma pile beneath a mission the player picks; the attempted mission (#2839) is none.
    case 'dilemmaPileTop':
      return !beneathPickedMission(step.to) || !!step.to.attempted;
    case 'thisCard':
    case 'fromSource':
    case 'drawDeckTop':
    // Quantum Incursions (#2569): the cards the draw before it set aside, in the order of its pick.
    case 'setAside':
    // Holding Cell (#2696): each card of the selector.
    case 'selected':
      return true;
    // Field Studies (#2548): it runs with the reveal before it, and the stage's input names the mission.
    case 'revealedThisWay':
      return true;
    case 'unchosenDilemmas':
    case 'costShip':
    case 'yourShip':
    case 'fromHand':
    case 'pickedFromSource':
    case 'placedShipCrew':
    case 'atOneMission':
    case 'shipToShip':
      return false;
  }
};

/** The spec of `place` (#3231): it follows the instruction before it when it needs no pick (`placeNeedsNoPick`). */
export const placeSpec: InstructionSpec<PlaceInstruction> = {
  follows: placeNeedsNoPick,
};
