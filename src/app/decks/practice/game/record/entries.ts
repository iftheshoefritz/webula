// The record of the game (#2214, #2218), in three modules: here the structured entries of the actions
// that changed the game; in `entryFor.ts` the code that makes an entry from an action (`recordEntryFor`);
// in `facts.ts` every fact the rules read from the entries: the charges, the turn's counters and
// limits, the pending discounts, the turn's plays and missions, and the uses of an ability. The saved
// game holds the entries (#1400).
//
// A fact read from the entries alone is the same after an undo, a redo and a reload. `effectiveRecord`
// applies the charge corrections and the cancelled plays first, and every counted fact reads it.
//
// The record never imports the game model (`game/`) or the text of the log (`gameLogText.ts`).
// Rename only TypeScript names here: the save holds each entry's `kind` and fields.

import { ReorderZone, AttemptPhase, TurnSegment, TURN_SEGMENTS, ResolveNote, ResolveOp, Zone } from '../../tableReducer';
import { ruleWarningsIn, type RuleWarning } from '../../playRules';
import { PlayConditionStatus } from '../../../../../lib/playModels';
import type { AmountQuantity } from '../../../../../lib/modifiers/model';
import type { SelectionChange } from '../../../../../lib/dilemmaBot/pile/model';
import type { CostSource, CostTurnPlay, CostUse, CostUseEffect, LimitGrant } from '../../../../../lib/costModels/model';
import type { PlacedTurnEndRecord } from '../../placedTurnEnd';
import type { SkillUse } from '../../../../../lib/triggers';
import { isMovedRecordName, movedRecordIsValid, type MovedRecord, type MovedRecordName } from '../instructions';

// A place a card can be, with the names the text needs captured at the time of the action, so a
// later move of a ship or a mission card does not change an old entry.
export type RecordPlace =
  | { kind: Zone }
  | { kind: 'missions' }
  | { kind: 'shipRow'; mission: string }
  | { kind: 'crew'; ship: string }
  | { kind: 'awayTeam'; mission: string }
  | { kind: 'underMission'; mission: string }
  | { kind: 'on'; card: string };

// A card's display name, or null for a card the player did not see: the text says "a card".
export type RecordCard = string | null;

export interface RecordMove {
  cards: RecordCard[];
  from: RecordPlace;
  to: RecordPlace;
  // Only for the draw deck and the dilemma pile, the two places whose order the player sees.
  position?: 'top' | 'bottom';
  // A move of ships from one mission's ship row to another's (#1634): the range each ship used,
  // in the order of `cards`, and its printed Range less all it has used this turn, below 0 when
  // over. Absent for every other move.
  range?: RecordRange[];
  // The cost of each card played in the play and draw segment (#1606, #1698), in the
  // order of `cards`, null for a card that was not a play. Absent when no card of the move was one.
  costs?: (number | null)[];
  // The source of each cost the table suggested (#1654), in the order of `cards`, null for a printed
  // cost or a card that was not a play. Absent when no cost of the move had one, and in an entry from
  // before #1654.
  sources?: (CostSource | null)[];
  // The traits of each played card that a standing rule tests (#1703), in the order of `cards`, null
  // for a card that was not a play. Present with `costs`; absent in an entry from before #1703.
  plays?: (CostTurnPlay | null)[];
  // The landing of a held play (#2057): its charge was paid in the held entry, so `moveCosts` reads none here, and
  // `costs` stay only for the `played` event and the "when you play" effect, which start here.
  paid?: true;
  // The uses the cards on the table offered for each played card (#1713), in the order of `cards`, null
  // for a card with none. Absent when no card of the move had one.
  uses?: (CostUse[] | null)[];
  // The cards of the move that the same action removed from the game (#1730): the resolving event that
  // Resolved → Remove from game sends to the discard pile, marked. Absent for every other move.
  removedFromGame?: true;
  // The record of each played card's "when you play" effect (#1800), in the order of `cards`, null for a card
  // with none. Each step of the effect amends the play's own entry, so the play and its effect are one entry
  // and one undo. Absent when no card of the move has a record.
  effects?: (PlayEffectRecord | null)[];
  // The card the moved card named (#1789), "Wavefront", in a save from before the name became a `nameCard` instruction of
  // the play's effect (#2114): it amended the move that placed the card on a mission card. Read, never written.
  named?: string;
  // The play rules the move broke (#1821), recorded while "Check uniqueness and limits" was on: "Unique:
  // Data is already in play". Absent when it broke none, and in an entry from before #1821.
  warnings?: RuleWarning[];
}

// The names of the stages a record holds (#1863), by the kind of the stage's first instruction (`recordStepName`).
export type EffectRecordStepName =
  // The names that the moved kinds own (#3217, `game/instructions/`).
  | MovedRecordName
  | 'discard'
  | 'bottom'
  | 'examine'
  | 'download'
  | 'shuffle'
  | 'score'
  | 'exchange'
  | 'kill'
  | 'choose'
  | 'affiliation'
  | 'name'
  | 'removeDamage'
  | 'unstop'
  | 'fromDiscard'
  | 'destroy'
  | 'return'
  | 'modify'
  | 'remove'
  | 'option'
  | 'exchangeTop'
  | 'place'
  | 'takeDilemmas'
  | 'revealDilemmas'
  | 'attemptChange'
  | 'searchDilemmas'
  | 'overcomeToPile'
  | 'unchosenOnThis'
  | 'examineUnchosen'
  | 'revealHand'
  | 'revealTop'
  | 'exchangeDilemma'
  | 'flipMission'
  | 'beginSegment'
  | 'flipPile'
  | 'restoreRange'
  | 'endAttempt'
  | 'playAsIfInHand'
  | 'killRandom'
  | 'topOnThis'
  | 'handOnThis'
  | 'inPlayOnThis'
  | 'inPlayToDiscard'
  | 'inPlayToDeck'
  | 'dilemmasBeneath'
  | 'cardsBeneath'
  | 'beneath'
  | 'unrevealedDilemma'
  | 'examineStack'
  | 'exchangeFacedDilemma'
  | 'exchangeBeneath'
  | 'exchangeDiscard'
  | 'stopUsers'
  | 'lose'
  | 'forbid'
  | 'fromBotBrig'
  | 'atHeadquarters'
  | 'combat'
  | 'combatResult'
  | 'combatEnd'
  | 'join'
  | 'preventEngagement';

// What the instructions of a stage did after its first (#1863): the cards an automatic draw drew, and whether the draw
// deck was shuffled. A download is read as shuffled unless `shuffled` is false, as every download before #1863 was.
export interface EffectStepTail {
  drew?: number;
  /** The dilemmas a draw from the dilemma pile after the stage's lead drew for the attempt's choice (#2657). */
  drewDilemmas?: number;
  shuffled?: boolean;
  /** The cards a `discardTop` instruction sent from the top of the draw deck to the discard pile (#1904, Quintessence). */
  discardedTop?: number;
  /** Their names, top first (#2958), for a row that reads the discarded card; absent on a record from before. */
  discardedTopCards?: string[];
  /** The card a `randomFromHand` discard after the stage's lead took from the hand, none or one (#2531). */
  discardedAtRandom?: string[];
  /** The points a `score` for each card of the stage's lead gave after it (#2822, Cardassian Outskirts). */
  scored?: number;
  /** The sums of the `changeDraw` and `changeSpend` instructions that changed the attempt in progress (#2099), signed. */
  drawChange?: number;
  spendChange?: number;
  /** A `shuffle` of the dilemma pile (#2152, Temporal Delineation). */
  dilemmaPileShuffled?: true;
  /** The cards a `topOnThis` place after the stage's lead put on the trigger's card (#2439, Cardassian Protectorate). */
  placedOnThis?: string[];
  /**
   * The cards a place of a source after the stage's lead put on a headquarters mission (#2548, Rescue Captives), by name,
   * and the mission's name, or the ship's they boarded.
   */
  placedAtHeadquarters?: { cards: string[]; mission?: string; ship?: string };
  /**
   * The cards a place after the stage's lead put beneath the player's mission of a card title (#3042, Zek The Grand
   * Nagus's "otherwise, place it beneath your {Ferenginar}"), by name, and the mission's name. Absent when none moved.
   */
  placedBeneath?: { cards: string[]; mission: string };
  /** The ships whose Range a `restoreRange` after the stage's lead restored (#3070, Maleth), by name; absent for none. */
  restoredRange?: string[];
  /** The mission a `flipMission` after the stage's lead turned over (#2857, Genesis Planet), and whether to its back. */
  flippedMission?: { mission: string; flipped: boolean };
  /**
   * A `modify` after the stage's lead (#2689, Warrior's Resolve; #2698, A Royal Welcome): the cards it changed, by name, and the changes, none
   * when the pick gave no amount.
   */
  modified?: {
    cards: string[];
    changes: Partial<Record<AmountQuantity, number>>;
    skills?: string[];
    from?: string;
    keywords?: string[];
    granted?: true;
  };
}

// The record of one stage of an effect (#1800, #1863), the same for a "when you play" effect and a resolving
// event: the cards it drew, the names of the cards it discarded, or the stage skipped.
export type EffectStepRecord = EffectStepTail &
  // The records of the moved kinds (#3217), such as a draw's, each described in its game half (`game/instructions/`).
  (
    | MovedRecord
    // The hand revealed (#2175, Briori Sector): the names of its cards, in hand order.
    // `toDeckTop` (#3090, Benjamin Finney Bitter Records Officer): the revealed cards a place then put on top of the draw
    // deck, by name, none when none passed its test.
    | { step: 'revealHand'; cards: string[]; toDeckTop?: string[] }
    // The top of the draw deck revealed (#2874, Rata Profiteer): the names of its cards, top first, left where they were.
    // B'Etor Ambitious Renegade's (#2875) names the event of the core whose cost was the count, and the cards taken into hand.
    // Edward Jellico Brusque Martinet's (#3053) names the revealed cards it discarded, `discarded`.
    | { step: 'revealTop'; cards: string[]; byCostOf?: string; taken?: string[]; discarded?: string[] }
    // `ids` (#2910): the cards a cost's discard of the top of the draw deck took, for a pick of "any other card" after it.
    // `fromTop` (#2958): a discard of the top of the draw deck, not of the hand, so its event says so.
    | { step: 'discard'; cards: string[]; ids?: string[]; fromTop?: true }
    // The cards of the hand that went to the bottom of the draw deck (#1739); with `top` (#2909, William Gardner), on its
    // top.
    | { step: 'bottom'; count: number; top?: true }
    // The examine of the top of the draw deck (#1809): the names of the cards it took into hand, and how many it
    // placed on the bottom. An examine that puts cards back on top (#2017) records how many, `top`; an older record
    // has none.
    // `dilemmaPile` (#2567): the end of the dilemma pile examined instead of the top of the draw deck; no card taken.
    // `removed` (#2619, Cryptic Revelation): the cards it removed from the game, by name. `revealed` (#2619, You Could Be
    // Invaluable): a reveal instead of an examine, every card shown named, the top first.
    | {
        step: 'examine';
        taken: string[];
        bottom: number;
        top?: number;
        dilemmaPile?: 'top' | 'bottom';
        // The cards not taken are shuffled into the draw deck (Areel Shaw), and the bottom examined too (Hikaru Sulu, #3089).
        shuffledIn?: true;
        andBottom?: true;
        removed?: string[];
        revealed?: string[];
      }
    // The download (#1810): the names of the cards it took. A download to a place (#1811) names where the card
    // went, "aboard Attack Ship" or "on top of the draw deck"; a play aboard the played ship is a move of its own in
    // the same entry. A copy of a commanded personnel (#1746) names that personnel, `copyOf`.
    // Kreetassa's (#2175) names the other card, which went to the discard pile, `discarded`. Any other set of places of
    // an `each` download names each card's, in the order of `cards` (#2538, Call of the Nagus, `placeEach`), and
    // `forOpponent` says the player made an opponent's selection of the routes on the solo table.
    | {
        step: 'download';
        cards: string[];
        placed?: string;
        copyOf?: string;
        discarded?: string;
        placeEach?: string[];
        forOpponent?: true;
        /** The printed cost of the cards taken (#2603), kept only where a discard of a later stage reads it. */
        cost?: number;
        /** The id of the ship it placed on a ship row (#2823), for a `chooseValue` of a later stage that keeps a value on it. */
        shipId?: string;
      }
    // The cards of the hand a shuffle took into the draw deck first (#2148, Obrist Temporal Tactician).
    | { step: 'shuffle'; hand?: number }
    // Not Easily Avoided (#2152): the dilemma chosen and put on top of the shuffled dilemma pile; none from an empty pile.
    // With `toStack` (#2664, Machinations), the chosen dilemma went to the front of the dilemma stack.
    | { step: 'searchDilemmas'; card?: string; toStack?: true }
    // The points a score instruction added (#1812), after the clamp of the score; below 0 for a loss (#2189).
    | { step: 'score'; points: number }
    // The mission a `flipMission` instruction turned over (#2189), and whether it shows its back now.
    | { step: 'flipMission'; mission: string; flipped: boolean }
    // The segment a `beginSegment` instruction began (#2640, Quick Trip), and the hand limit it set for the rest of the turn.
    | { step: 'beginSegment'; segment: 'discard'; handLimit?: 'any' }
    // The count of the dilemma pile a `flipPile` instruction turned over (#2640, Quick Trip).
    | { step: 'flipPile'; count: number }
    // The ships a `restoreRange` instruction gave their full Range again (#2823), none when no ship had used any.
    | { step: 'restoreRange'; ships: string[] }
    // The attempt an `endAttempt` instruction ended (#2982, Kes Getting Back): its mission, and the dilemmas of the stack it
    // returned to the bottom of the dilemma pile, the faced one first; no mission when there was no attempt.
    | { step: 'endAttempt'; mission?: string; returned: string[] }
    // The cards of the discard pile a `playAsIfInHand` instruction let the player play as if in hand (#2912, Kortar Slayer of
    // Gods), by name and by id, and the most plays it opened: the `fromDiscardPile` permissions of `pendingDiscountsOf`.
    | { step: 'playAsIfInHand'; cards: string[]; ids: string[]; upTo: number; testText: string }
    // The users of a completion's cover a `stopUsers` instruction stopped (#2263, Hostile Takeover); none left to stop: empty.
    | { step: 'stopUsers'; cards: string[] }
    // The personnel a `lose` instruction marked (#2483, Deal With the Count Man); none: empty.
    | { step: 'lose'; cards: string[] }
    // The personnel a `forbid` instruction marked (#2685, Leap of Faith); none: empty.
    // `randomSelection` (#2950, Fennim Incisive Physician): excluded from random selections until the end of the attempt.
    // `byAnything` (#3090, Jeffrey Pierce): cannot be stopped by anything, not by dilemmas alone.
    // `beginCombat` (#3070, Maleth): of the player, who can begin no combat and no engagement, so it names no card.
    | { step: 'forbid'; cards: string[]; kill?: true; randomSelection?: true; beginCombat?: true; byAnything?: true }
    // The mission a `forbid` instruction of the verb attempt marked (#2671, Indomitable), by name.
    | { step: 'forbid'; mission: string }
    // The skill a `lose` instruction subtracted from the requirements of the attempted mission, by name (#2672).
    | { step: 'lose'; subtract: string; mission: string }
    // The personnel a `fromBotBrig` instruction took from the bot's brig and the ship they boarded (#2283); none: empty.
    | { step: 'fromBotBrig'; cards: string[]; ship?: string }
    // An exchange (#1765): the hand's personnel and the table's; `replaced` when the table's went to the discard pile.
    | { step: 'exchange'; fromHand: string; fromTable: string; replaced?: true }
    // A recorded choice (#1837, Renewal Scroll): the skill chosen, kept on the order's card; `forOpponent` (#2698, A Royal
    // Welcome) says the player named it for the opponent on the solo table.
    | { step: 'choose'; skill: string; forOpponent?: true }
    // A kept change of affiliation (#2025, Mitena Haro): the order's card and the affiliation it became, lowercased;
    // with no `affiliation`, no affiliation qualified and the card is its printed affiliation again.
    | { step: 'affiliation'; card: string; affiliation?: string }
    // A Damage card removed from a ship (#2019): the card, the ship, and where it went, the discard pile or (a
    // dilemma) the bottom of the dilemma pile. With no card, the instruction had no effect: no Damage card on `ship`, or,
    // with no `ship` either, the order's card was not aboard a ship. `from` (#2623): the words of the ships the player
    // picks among, none of them with a Damage card.
    | { step: 'removeDamage'; card?: string; ship?: string; from?: string; to?: 'discard' | 'dilemmaPile' | 'removed' }
    // A recorded name (#2024, Data From the City of Rateg): the card title named, kept on the order's card.
    | { step: 'name'; named: string }
    // An unstop (#2020): the names of the personnel it unstopped, none for a use that picked no one.
    | { step: 'unstop'; cards: string[] }
    // A random kill of the personnel about to face a dilemma (#2185, Empok Nor): the name of the one it killed.
    | { step: 'killRandom'; cards: string[] }
    // The personnel an order's picked kill killed (#2696, Flaw in the Plan), by name, in the order picked.
    | { step: 'kill'; cards: string[] }
    // The cards of the discard pile a place of `pickedFromSource` put into the draw deck (#2015, #2359), none for a pick of 0.
    // `to: 'deckTop'` (#2190, Duranja): on top of the draw deck, unshuffled; `to: 'deckBottom'` (#2402): on its bottom.
    // With `fromDeck` (#2282, Observation Drone), the cards of the draw deck it exchanged them with; `fromBotBrig`
    // (#2264, Kira Nerys): those of `cards` taken from the bot's brig instead.
    // `to: 'deckBottom'` (#2402): on the bottom of the draw deck. `to: 'attempt'` (#2401, Accession): into the attempting group, joining the attempt.
    // `to: 'dilemmaPileBottom'` (#2657, Second Breakfast): drawn dilemmas returned face up to the bottom of the dilemma pile.
    // `to: 'discardPile'` (#2879, Benjamin Sisko Man of Two Worlds): cards removed from the game, back in the discard pile.
    | {
        step: 'fromDiscard';
        cards: string[];
        to?: 'hand' | 'deckTop' | 'deckBottom' | 'attempt' | 'dilemmaPileBottom' | 'discardPile';
        fromDeck?: string[];
        fromBotBrig?: string[];
        fromPlay?: true;
        // `fromBeneath` (#2600, Surprise Audit): the title of the mission the cards were taken from beneath, not the
        // discard pile.
        fromBeneath?: string;
        // `fromShip` (#2674, Warp Speed Transfer): the name of the ship the personnel left for the attempt, "" with none.
        fromShip?: string;
        // `fromMission` (#2982, Jeremiah Hayes Diligent Major): the name of the mission the personnel left for the
        // attempt, "" with none.
        fromMission?: string;
        // `fromEvent` (#3053, Susan Khouri Humane Caregiver): the name of the event of the core the card was returned from
        // to its owner's hand, "" with none.
        fromEvent?: string;
        // The picked cards a prevent of the take placed instead (#2439, Emanations): `by`, the card that prevented them,
        // and the cards, on the bottom of the draw deck. Not in `cards`, which names those that reached the hand.
        prevented?: { by: string; cards: string[] };
      }
    // The cards a place of the top of the draw deck (#2190, #2317) put on the trigger's card, top first.
    | { step: 'topOnThis'; cards: string[] }
    // The cards of the hand a place (#2516, Watch Dog's order) put on the ability's own card, by name, and that card's
    // name, `on`; none of either when nothing was placed.
    | { step: 'handOnThis'; cards: string[]; on?: string }
    // The cards in play a place of a selector put on the ability's own card (#2696, Holding Cell's copies of the named
    // personnel), by name, and that card's name, `on`; none of either when nothing was placed.
    | { step: 'inPlayOnThis'; cards: string[]; on?: string }
    // The cards in play a place of a selector put in the discard pile (#2857, Genesis Planet's away team), by name.
    | { step: 'inPlayToDiscard'; cards: string[] }
    // Katherine Pulaski Chief Medical Officer (#2880): the personnel the prevent was for, into the draw deck. `bottom`
    // (#2950, Eleven of Eighteen Augmentation Drone): on its bottom, the played interrupt.
    | { step: 'inPlayToDeck'; cards: string[]; bottom?: true }
    // The cards of the hand a place put on a headquarters mission (#2547, Common Ground), by name, and the mission's name,
    // or the ship's they boarded, Forcing Their Way's {U.S.S. Equinox} too (#2605); neither when nothing was placed.
    // `from`: the brig, for the place of a captive (Ambitious Intellect, Condition Captive).
    // `from: 'play'` (#2623, Invasive Transporters): the cards at a mission placed aboard a ship there, which names both.
    // `from: 'discardPile'` (#2910, Juel Ducane Above Reproach): a card of the discard pile aboard the player's ship.
    | { step: 'atHeadquarters'; cards: string[]; mission?: string; ship?: string; from?: 'brig' | 'play' | 'discardPile' }
    // The event a `beneathMission` instruction placed beneath a mission (#2190, Oo-mox); no `mission` when none was there.
    | { step: 'beneath'; card: string; mission?: string }
    // The top cards of the dilemma pile a place put beneath the event's mission (#2644, A British Tar), by name; no
    // `mission` when none was placed.
    | { step: 'dilemmasBeneath'; cards: string[]; mission?: string }
    // The cards of the hand or of the top of the draw deck a place put beneath the player's mission of a card title
    // (#2909, Obol, Kol), by name; no `mission` when none of that title was there.
    | { step: 'cardsBeneath'; cards: string[]; mission?: string }
    // The cards a destroy destroyed (#2014, #2329, #2347), by name; none when no event was in play or the card was gone.
    // `placedOn` (#2959): the names of the cards that were placed on each of them, in the same order, which went to the
    // discard pile with it; absent when none had any.
    | { step: 'destroy'; cards: string[]; placedOn?: string[][] }
    // The resolving event's own destroy (#2543, At What Cost?'s "Destroy this event."): the entry's end names the event
    // going to the discard pile, so the record names no card.
    | { step: 'destroy'; thisEvent: true }
    // The events a return put into the hand (#2553, Rule of Acquisition #76), by name; none when no candidate was in play.
    // `atRandom` (#2784): one personnel present the page rolled, not events the player picked.
    | { step: 'return'; cards: string[]; atRandom?: true }
    // The cards an order's change of numbers changed (#2557, Preeminent Precision, Face Off), by name, and the change.
    // With `skills` (#2605, Torture), the skills each card gained, once per level, from the card named `from`.
    // `total` (#2655): an addition to the player's total of the combat in progress, no card's change; `from` names the
    // card whose printed values it added, none with no card picked. `granted` (#2913, James T. Kirk Experienced
    // Commander): each card gained the text "may be excluded from random selections" until the end of the turn.
    // `keywords` (#2949, T'Les Syrrannite): the keywords each card gained, lowercased. A `skills` with no `from` (#2949,
    // Kathryn Janeway Mostly Assimilated): a skill of the player's choice. `requirementAttributes` (#2954, Chakotay
    // Steadfast Commander): the change of each attribute requirement of the one mission of `cards`, negative: reduced.
    | {
        step: 'modify';
        cards: string[];
        changes: Partial<Record<AmountQuantity, number>>;
        skills?: string[];
        from?: string;
        keywords?: string[];
        total?: true;
        granted?: true;
        requirementAttributes?: number;
      }
    // A dilemma removed from the game (#2013, Borg Nanoprobes): its name.
    | { step: 'remove'; removed: string }
    // The dilemma the trigger's `aboutToReturn` event named, removed from the game (#2637, Ambitious Intellect): its name.
    | { step: 'remove'; removed: string; eventDilemma: true }
    // The top of the dilemma pile removed from the game (#2284, Rayva Bureaucratic Ally), by name; none in a bot game or
    // from an empty pile.
    | { step: 'remove'; cards: string[] }
    // The resolving event's own removal (#2545, Common Purpose's "Remove this event from the game."): the entry's `removed`
    // names the event's end, so the record names no card.
    | { step: 'remove'; thisEvent: true }
    // The cards of the discard pile the player removed from the game (#2543, Bajoran Gratitude Festival), by name. With
    // `drawn` (#2657, Frantic Probe), the drawn dilemmas of the attempt's choice instead. With `atRandom` (#2689, Warrior's
    // Resolve), the card the page rolled, none of an empty discard pile.
    // With `each` (#2639, Cultist Attack), every card of the discard pile that passed the instruction's test, with no pick.
    | { step: 'remove'; fromDiscard: string[]; drawn?: true; atRandom?: true; each?: true }
    // The trigger's own card removed from the game (#2457, Annexation Drone), by name; none when it was gone already.
    | { step: 'remove'; ownCard: string[] }
    // Krim's take (#2026): the dilemma named, the copies taken from the bot's dilemma pile, and the completed mission
    // they went beneath; no `mission` when there was no completed mission or no copy.
    // `revealed` and `points` (#2620, My Patience Has Limits): the count of the copies revealed, and the points the
    // removal of each copy lost; the record names only the removed copies.
    | { step: 'takeDilemmas'; named: string; cards: string[]; mission?: string; removed?: true; revealed?: number; points?: number }
    // Joachim's reveal (#2026): the cards revealed from the top of the bot's dilemma pile, and those removed from the game.
    // Field Studies (#2548): `beneath`, the revealed cards a place put beneath `mission`; with it the pile is not shuffled.
    // `inPlace` (#2645, And Raise You): a stage with no shuffle of the pile and no place, so the revealed cards stay on top
    // in the same order. A record without either is Joachim's, whose stage shuffles the pile.
    | { step: 'revealDilemmas'; cards: string[]; removed: string[]; beneath?: string[]; mission?: string; inPlace?: true }
    // A ship placed at a mission (#2021): the ship's name and the mission's; neither when the instruction had no effect.
    // Exceed Engine Output (#2559): the event then placed on that ship, `eventOnShip`.
    // `shipId` (#2674): the ship's id, of a ship of `yourShip`, which a place of its crew in a later stage reads.
    // `becomes` (#3056, Joaquin Superhuman Lieutenant): the affiliation the ship now keeps, from a ship of the discard pile.
    | { step: 'place'; ship?: string; mission?: string; eventOnShip?: string; shipId?: string; becomes?: string }
    // The option a `chooseOne` instruction picked (#2018, Two of Nine Transtator Drone): its place among the instruction's options,
    // which sets the stages after it, and its words, for the log.
    // `stopped` (#2567): the personnel the option's cost stopped, Tampering With Time's [Fut] or [Pa] personnel.
    | { step: 'option'; option: number; text: string; stopped?: string[]; revealed?: string[]; killed?: string[]; removed?: string[] }
    // An exchange with the top of the draw deck (#2023, Seven of Nine Efficient Analyst): the hand card put on top. The
    // card taken into hand is not named, as a draw names none. With no `card`, the hand or the draw deck was empty.
    // With `hand` (#3055, Yelgrun Blunt Negotiator): the cards of the hand put on the bottom of the draw deck, in their
    // shuffled order, for as many from its bottom, not named either; empty, no card was exchanged. No `card` then.
    | { step: 'exchangeTop'; card?: string; hand?: string[] }
    // A change of the draw or the spend of the attempt in progress (#2099), its numbers in the tail; with neither,
    // no attempt was in progress.
    | { step: 'attemptChange' }
    // The overcome dilemma a trigger's event named (#2166, Shran In Archer's Debt), by name, and the mission it left
    // for the bottom of the dilemma pile; neither when it was no longer beneath a mission.
    | { step: 'overcomeToPile'; card?: string; mission?: string }
    // The faced dilemma a trigger's "about to be overcome" event named (#2170, The Trial Never Ended), by name, put on
    // top of the dilemma pile; the card it `took` from there, now beneath `mission`, overcome. None of the three when
    // the dilemma pile was empty or the dilemma had left the stack.
    | { step: 'exchangeDilemma'; card?: string; took?: string; mission?: string }
    // The unchosen dilemmas a place (`unchosenOnThis`, #2317) put on the trigger's card (#2177), by name, none for a pick of 0.
    | { step: 'unchosenOnThis'; cards: string[] }
    // How many unchosen dilemmas an examine of them showed (#2177, the verb examine of #2307): a count, never a name, as
    // a bot's entry gives.
    | { step: 'examineUnchosen'; count: number }
    // How many cards of the dilemma stack an examine of it showed (#2187, #2307): a count, never a name.
    | { step: 'examineStack'; count: number }
    // The dilemma the exchange of the dilemma about to be faced (`exchangeWithDualUnder`, #2302) took off the top of
    // the stack, now beneath `mission`, and the one it `took` from beneath it, now face down on top of the stack
    // (#2187), by name. None of the three with no exchange.
    | { step: 'exchangeFacedDilemma'; card?: string; took?: string; mission?: string }
    // The exchange of the trigger's card beneath `mission` with a card of the core (#2568): the `card` now in the core,
    // the one it `took` now beneath the mission. None of the three with no exchange. With `from` `drawDeckTop` (#3042):
    // the top card of the draw deck, the `card` now beneath `mission`, with the one it `took` from beneath it, now on top.
    | { step: 'exchangeBeneath'; card?: string; took?: string; mission?: string; from?: 'drawDeckTop' }
    // The exchange of a personnel present with one of the discard pile (#2955): the `card` now in the discard pile, the
    // one it `took` now in the attempt at `mission`. None of the three with no exchange. With `into` (#3043): `hand`, a
    // card of the hand with one of the discard pile, which it `took` into the hand, with no `mission`; `play`, the
    // ability's own card, whose away team or crew at `mission` the one it `took` joins, and `removed` that card when the
    // stage then removed it from the game (Borum Selfless Hero).
    | { step: 'exchangeDiscard'; card?: string; took?: string; mission?: string; into?: 'hand' | 'play'; removed?: string[] }
    // An instruction on the dilemma about to be revealed (#2186, `UnrevealedDilemmaInstruction`): what it did, and, for an overcome, the
    // dilemma's name, face up beneath `mission` once overcome. No name otherwise: the player has not seen it. With no
    // `to`, the dilemma was no longer face down on top of the stack.
    | { step: 'unrevealedDilemma'; to?: 'overcome' | 'stackBottom' | 'shuffleStack'; card?: string; mission?: string }
    // The begin of combat (#2649): the mission by slot and by name, the ship whose crew is the group (none for the away
    // team), and the personnel involved, fixed at the begin, by instance id and by name.
    // An engagement's begin (#2650) lists its ships by instance id in `ships`, the begun one first (a later join adds
    // one), `ship` names the begun one, the personnel are those aboard, and `weapons` is the begun ship's change for
    // the engagement only. `compare` (#2736): the attribute the combat totals, cost instead of Strength.
    | {
        step: 'combat';
        missionIndex: number;
        mission: string;
        ship?: string;
        involved: string[];
        cards: string[];
        ships?: string[];
        weapons?: number;
        compare?: 'cost';
      }
    // The result of combat (#2649): its mission slot, the player's total, the opponent's, and who won; a tie has no
    // winner. A result and an end name the slot, so a stage in an entry of its own (`orderEffect`) gives its event.
    // `byHand`: the part of "If you win, …" the player does by hand, on a win (#2676), or of "Otherwise, …", on a loss or a
    // tie (#3070).
    // `added` (#2655): the additions to the player's total, which `total` holds, Vision of Violence's Strength.
    // `engagement`: of an engagement (#2650), the Weapons of the player's ships against the opponent's Shields.
    // `involved`, `cards` and `ships` (#2651): the begin's, which "When you win combat … involving …" reads; a save
    // from before #2651 records none.
    // `returned` (#2736), of a prevented combat: the involved personnel it returned to the hand, by name.
    // `by` (#3069): the player's own card that prevented the engagement; no totals were compared, so `opponent` is 0.
    | {
        step: 'combatResult';
        engagement?: true;
        missionIndex: number;
        total: number;
        opponent: number;
        result: CombatResult;
        involved?: string[];
        cards?: string[];
        ships?: string[];
        byHand?: string;
        added?: number;
        returned?: string[];
        by?: string;
      }
    // The end of combat (#2649): its mission slot, and the involved personnel it stopped, by name; none left: empty.
    // `engagement`: of an engagement (#2650), whose end stops the involved ships too.
    | { step: 'combatEnd'; engagement?: true; missionIndex: number; cards: string[] }
    // A ship that joined the engagement in progress (#2726): the mission by slot and by name, the ship, and the personnel
    // aboard it, by name. The begin's `ships` and `involved` take its ids, so every reader of the engagement sees it.
    | { step: 'join'; missionIndex: number; mission: string; ship: string; cards: string[] }
    // An engagement in progress of another effect prevented (#3069): the mission by slot and by name.
    | { step: 'preventEngagement'; missionIndex: number; mission: string }
    | { step: EffectRecordStepName; skipped: true }
  );

/**
 * Who won a combat (#2649): the player, the opponent, or no one, a tie; or no one since the opponent prevented the
 * combat the player was about to win (#2736, Bar Brawl).
 */
export type CombatResult = 'won' | 'lost' | 'tied' | 'prevented';

/** The record of one stage of a "when you play" effect (#1800), the generic record of #1863. */
export type PlayEffectStepRecord = EffectStepRecord;

// What a played card's "when you play" effect did so far (#1800): whether its condition held when the first
// step ran, and its steps in order. The effect is done once every instruction of its model is here.
export interface PlayEffectRecord {
  condition?: PlayConditionStatus;
  steps: PlayEffectStepRecord[];
}

// What the effect of a completion did (#1757).
export interface CompletionRecord {
  moves?: RecordMove[];
  shuffled?: RecordPlace;
  flipped?: true;
  // Cheron (#1828): the different species involved, counted at the completion, and the points it scored.
  species?: number;
  scored?: number;
  // Ba'ku Planet (#1909): the personnel the completion killed, by name, in the order picked. Its moves are kills.
  killed?: string[];
}

export interface RecordRange {
  used: number;
  left: number;
}

// `segment` (#1605) is the segment of the turn after the action, as `turn` is; an entry from before
// #1605 has none and reads as play and draw.
// `declined` (#3138): the optional offers that the step of this entry declined, as a Pass does, since an optional offer
// never holds the next step: the bot's Resolve, its draw, Attempt done or a draw. One undo takes back both.
export type RecordEntry = { turn: number; segment?: TurnSegment; declined?: DeclinedOffers } &
  // A draw that reached a face-up dilemma shuffled the dilemma pile first (#1283), and `shuffled`
  // says so.
  // `cost` is the 1 counter a draw from the draw deck costs in the play and draw segment (#1606).
  (
    | {
        kind: 'draw';
        from: 'drawDeck' | 'dilemmaPile';
        to: 'hand' | 'dilemmaHand';
        shuffled?: true;
        cost?: number;
        // The play rules a charged draw broke (#1916): Rule of Acquisition #6's "You cannot spend counters to draw cards".
        warnings?: RuleWarning[];
        // A counter draw held for its "When you spend 1 counter to draw a card" responses (#2439): the counter is spent
        // and no card moved yet. Its event is `aboutToDrawCard`, not `drew`.
        held?: true;
      }
    // One player action, so one entry, even when its cards went to more than one place (a group
    // dropped on a mission sends a ship to the ship row and a personnel to the away team). A
    // download shuffles the pile after its moves, and `shuffled` names it.
    // A play of a "when you play" effect after a correction of its charge (#1811, the Enterprise's play aboard
    // itself) records the step in `effectOf`, the play it belongs to, so the step and the second play are one
    // entry and one undo.
    | {
        kind: 'move';
        moves: RecordMove[];
        shuffled?: RecordPlace;
        effectOf?: { target: ChargeTarget; card: string; effect: PlayEffectRecord };
        // A play of a card that enters play held for the prevents of its play (#2057, `TableState.heldPlay`): the costs
        // are paid and no card of the play moved yet. Its events are `aboutToPlay`, not `played`, and it starts no
        // "when you play" effect; the move that lands the cards follows in an entry of its own, with `paid`.
        held?: true;
      }
    // `hooks` (#2185): the stops of the placed dilemmas' 3.g hooks the reveal applied, by the placed dilemma's name.
    | { kind: 'flip'; cards: { name: string; face: 'up' | 'down' }[]; hooks?: { by: string; cards: string[] }[] }
    | { kind: 'flipMission'; mission: string; flipped: boolean }
    | { kind: 'shuffle'; place: RecordPlace }
    | { kind: 'reorder'; zone: ReorderZone }
    | { kind: 'stopped'; cards: string[]; stopped: boolean }
    | { kind: 'removedFromGame'; cards: string[]; removedFromGame: boolean }
    // A completion with its effect on the player's cards (#1757) names what the effect did: its moves, the
    // shuffle after them, and the flip of the mission. Absent for a plain completion.
    // `usedSkills` and `branch` (#2262): the cover of a completion, the personnel by instance id, which the
    // `missionCompleted` event carries. Absent when no one used a skill, and in an entry from before.
    // `began` (#2643): a completion during an attempt at that mission, the attempt's `Attempt.began`.
    | {
        kind: 'missionCompleted';
        mission: string;
        completed: boolean;
        effect?: CompletionRecord;
        usedSkills?: SkillUse[];
        branch?: number;
        began?: number;
        // `stoppedDuring` (#2671): the ids of the player's personnel stopped during the attempt, as the event carries them.
        stoppedDuring?: string[];
      }
    | { kind: 'nextTurn' }
    // "Draw 7" drew the opening hand (#1736), `count` cards, at no cost.
    // `grants`: the grants of the cost models to the first turn's limit (#1755, Ledos), decided at the tap
    // and kept here, so a later change to the table leaves them, and an undo of the tap takes them back.
    | { kind: 'openingHand'; count: number; grants?: LimitGrant[] }
    // The next-turn button moved the turn to another segment of the same turn (#1605).
    | { kind: 'segment'; to: TurnSegment }
    | { kind: 'score'; delta: number; score: number }
    // A mission attempt (#1163): the ship only at a space mission.
    // The draw and the spend (#1759), the mission's changes and the cards its draw instruction drew; an entry from
    // before #1759 has none of them, and reads as N.
    | {
        kind: 'attemptStarted';
        mission: string;
        ship?: string;
        personnel: number;
        subtract: number;
        draw?: number;
        spend?: number;
        changes?: string[];
        drewCards?: number;
        downloaded?: string;
        // The bot's dilemmas of the core it removed from the game as the attempt began (#3191, Inferiority).
        removed?: string[];
        // The rules the attempt broke as it began (#1917).
        warnings?: RuleWarning[];
        // The start of a bot game's attempt that waits in step 2.a for a response before the bot draws (#2151):
        // its `botDrew` entry follows.
        bot?: true;
      }
    // The dilemmas still in the stack that Attempt done moved under the mission (#1170), when any.
    // A fail (#2195): Attempt done while the mission is not completed. `involved` names the personnel involved (the
    // unstopped ones of the row, as `MissionSlot.involved` keeps them) and `involvedIds` holds their instance ids, so the
    // `attemptFailed` event finds them wherever they go next; `stopped` names the ones the fail stopped (5.c). An attempt
    // with no one left fails too, with none involved.
    // The attempt is about to fail (#2196): Attempt done on a mission that is not completed, while a "When … about to
    // fail a mission attempt" response answers it. Its offers stand at this entry (`aboutToFailTriggersOf`), and the next
    // Attempt done writes the fail's `attemptEnded`.
    | { kind: 'attemptFailing'; mission: string }
    | {
        kind: 'attemptEnded';
        mission: string;
        moved?: string[];
        failed?: true;
        involved?: string[];
        involvedIds?: string[];
        stopped?: string[];
        // A dilemma placed on the mission began the discard segment on the fail (#2198).
        discardSegment?: true;
        // The fail's `Attempt.began` (#2643). Absent in an entry from before.
        began?: number;
        // The ids of the player's personnel stopped during the attempt (#2671), after the stop of 5.c: stopped at the end and
        // not in `Attempt.stoppedAtStart`. Absent in an entry from before.
        stoppedDuring?: string[];
        // The clause that forbade the completion (#2825, `completionForbiddenOf`), the reason of the fail.
        refused?: string;
      }
    // A change of the attempt's phase (#1189). Choose -> face names the dilemmas it sent from the
    // dilemma hand to the bottom of the dilemma pile, when any, and `unchosen` holds their instance ids
    // (#2176), so the 2.e event finds them by id wherever they go next. An entry from before #2176 has none.
    | { kind: 'attemptPhase'; mission: string; phase: AttemptPhase; returned?: string[]; unchosen?: string[] }
    // Start in a bot game (#1299): the bot's draw and its stack, counted and never named, since the
    // stack is face down. `returned` counts the drawn dilemmas the bot did not choose, which went to the
    // bottom of the dilemma pile face up, and never names them: the player does not see them (#1561). A
    // log saved before #1561 holds their names, and the text gives only how many. `redrew` counts the
    // dilemmas the bot put back with a `botDeck` row before it drew again (#1563), and `trigger` is that use
    // (#2113): the row's card title and its index among the card's `botDeck` rows (`botDeckRowsOf`). An
    // entry from before #2113 has `redrew` and no `trigger`: it counts as one use of the `botDeck` row on
    // `dilemmasDrawn`. `unchosen` holds the instance ids of the returned dilemmas (#2176), for the 2.e event:
    // ids, not names, so the entry still names none of them. An entry from before #2176 has none.
    | {
        kind: 'botAttempt';
        mission: string;
        ship?: string;
        personnel: number;
        subtract: number;
        draw?: number;
        spend?: number;
        changes?: string[];
        drewCards?: number;
        downloaded?: string;
        removed?: string[];
        drew: number;
        stacked: number;
        random?: true;
        returned?: number | string[];
        unchosen?: string[];
        redrew?: number;
        trigger?: BotDeckUse;
        // The label of the mission that let the bot search its dilemma pile for the dilemmas it drew (#2907).
        chose?: string;
        // The rules the attempt broke as it began (#1917).
        warnings?: RuleWarning[];
      }
    // The bot's draw of a split Start (#2151), after its `attemptStarted` entry with `bot` and the 2.a responses:
    // `botAttempt`'s fields of the draw and the stack, and the draw and the spend the bot drew and searched with.
    | {
        kind: 'botDrew';
        mission: string;
        draw: number;
        spend: number;
        drew: number;
        stacked: number;
        random?: true;
        returned?: number;
        unchosen?: string[];
        redrew?: number;
        trigger?: BotDeckUse;
        chose?: string;
      }
    // The effects of a bot game's revealed dilemma (#1587): the cards of each op the table applied, in
    // the action's order, and the notes the page gave.
    // `modifiers`: what the dilemma changed for the rest of the attempt (#1598), "abilities off for the rest of the attempt".
    // `went`: where the dilemma went (#1599), "goes under Bilana System", only when it left the stack.
    // `selected` and `checks`: the steps of a kept roll (#1629), the names of each random select and of
    // the personnel who met each check, captured at dispatch. An entry from before #1629 has neither.
    // `warnings`: the limit its placement broke (#1821), only when it left the stack.
    | ({ kind: 'dilemmaResolved' } & DilemmaResolvedFields)
    // The later actions of a dilemma resolved in several dispatches (#2069) that could not amend its `dilemmaResolved`
    // entry, because another entry came after it (a move by hand, a correction): the entry `target`, and the parts of
    // this entry, which later dispatches and uses amend, so its undo takes back those parts only. As `orderEffect`, it
    // follows its target (`followsEntry`), so `lastActionEntry` never lands on it and it gives no `dilemmaResolved`
    // event, even when its dispatch completes the dilemma; #2070 adds those events if its offers need them.
    | ({ kind: 'dilemmaContinued'; target: number } & DilemmaResolvedFields)
    // A correction of one charge by the player (#1607): `target` names the charge, `card` its card
    // (null for an unseen card, absent for a draw), `from` and `to` the cost before and after.
    // `source` is the title of the model whose choice the player took (#1654), "Goran". `count` is the
    // count of a counted choice (#1695), and `counted` the label of what it counts. `used` is the card on
    // the table whose use made the correction (#1713): its instance id, its name and what the use did to it.
    | {
        kind: 'chargeCorrected';
        target: ChargeTarget;
        card?: RecordCard;
        draw?: true;
        from: number;
        to: number;
        source?: string;
        count?: number;
        counted?: string;
        used?: RecordUsedCard;
        // The dilemma title a `nameDilemma` choice named (#1761), "Wavefront". The played card keeps it too (#2141).
        named?: string;
        // The cards a `discardTop` choice discarded from the top of the draw deck (#1744), top first.
        discarded?: string[];
        // The top card of the draw deck a `revealTop` use revealed (#1763), and whether it is a Dissident
        // personnel, decided at the reveal, so the play from the draw deck it allows reads from the log alone.
        revealed?: { id: string; name: string; dissident: boolean };
      }
    // A change of the turn's limit of counters by the player (#1607), and the limit it left.
    // `source` names the model whose choice raised the limit (#1655), "Tricia Jenkins", and `target` the
    // charge of the play that offered it. `stopped` names the personnel a choice of personnel stopped
    // (#1712), Common Purpose's, and `affiliations` their different affiliations.
    | {
        kind: 'counterLimit';
        delta: number;
        limit: number;
        source?: string;
        target?: ChargeTarget;
        stopped?: string[];
        affiliations?: number;
      }
    // The player dismissed a pending discount (#1656): `target` names the charge of the play that made
    // it, `source` the model's name, "Sarish Rez".
    | { kind: 'discountDismissed'; target: ChargeTarget; source: string }
    | { kind: 'eventsDownloaded'; target: ChargeTarget; source: string; cards: { id: string; name: string }[] }
    // A Cancel of the resolving event (#1728): the event went back to the hand, and `target` names the
    // charge of its play, absent for a move into the resolving zone that charged nothing. The effective
    // log reads that play as no play from then on.
    // A recalled event (#1764) went back to the discard pile instead: `returnedTo` is `'discard'`.
    | { kind: 'playCancelled'; card: string; target?: ChargeTarget; returnedTo?: 'discard' }
    // The free draw of the resolving event's text (#1739): `count` cards drawn, and the personnel whose
    // printed cost set it, for These Are The Voyages. No counter is charged.
    | { kind: 'resolveDrew'; event: string; count: number; personnel?: string; personnelCost?: number }
    // The last instruction of the resolving event's text (#1739): `count` cards of the hand went to the bottom of
    // the draw deck, and the event to the discard pile.
    // A recalled event (#1764) was removed from the game instead (`removed`), here and in the three below.
    | { kind: 'resolveBottom'; event: string; count: number; removed?: true }
    // The one instruction of a "discard a card from hand to draw" event (#1745): `discarded` went from the hand to the
    // discard pile, `count` cards were drawn free, and the event went to the discard pile.
    | { kind: 'resolveDiscardDraw'; event: string; discarded: string; count: number; removed?: true }
    // The one instruction of Second Edition (#1746): a copy of `personnel` downloaded from the draw deck, the deck
    // shuffled, `count` cards drawn free (1 for an [AU] personnel), and the event to the discard pile.
    | { kind: 'resolveDownloaded'; event: string; personnel: string; count: number; removed?: true }
    | { kind: 'resolveExchanged'; event: string; fromHand: string; fromTable: string; removed?: true; replaced?: true }
    // One stage of the resolving event's resolve model (#1863), the generic entry that replaces the five above for a
    // new game: `step` is what the stage did, and `ended` that it was the last, so the event went to the discard
    // pile (or, recalled, was removed from the game: `removed`).
    | { kind: 'effectStep'; event: string; step: EffectStepRecord; ended?: true; removed?: true }
    // A spend of counters a mission's text allows (#1754, #2098): what the instructions of its `spend` row did, one record
    // each stage, such as a draw of 2 or a download into its away team. `cost` is the charge, which the chip and the
    // list correct as any other. An entry of a save from before #2098 is mapped on load (`savedGame.ts`).
    | { kind: 'missionSpend'; mission: string; cost: number; steps: EffectStepRecord[] }
    // Steps of a "when you play" effect (#1800) that could not amend the play's entry, because a correction of a
    // charge came after it: the play at `target`, its card, and the steps of this entry. Its undo takes back
    // those steps only.
    | { kind: 'playEffect'; target: ChargeTarget; card: string; effect: PlayEffectRecord }
    // A card named a card after its placement's entry (#1789): a card placed on the card `on`, named again from the
    // badge in a card list panel (`NamedCardContext`), or, in a save from before #2114, named after another action.
    | { kind: 'cardNamed'; card: string; named: string; on?: string }
    // Let's Try That Again, Shall We? (#1847): the event `card` went to the discard pile, and the revealed
    // `dilemma` selected again.
    | { kind: 'selectedAgain'; card: string; dilemma: string }
    // Dessert Disaster (#1847): the interrupt `card` went to the discard pile, and `to` took the place of
    // `from` in the selection of the revealed `dilemma`.
    | { kind: 'pickReplaced'; card: string; dilemma: string; from: string; to: string }
    // An order of a card on the table (#1866): the card's instance id and name, which of its orders, what the cost
    // did, and the record of its steps. Each stage of the order amends this entry while it is the last of the log,
    // so the cost and every step are one entry and one undo.
    // `played`: the order of an interrupt in the hand (#2402) played it, to the discard pile or out of the game, or to
    // the bottom of the draw deck (#2689, Warrior's Resolve).
    // `playedFrom`: the name of the card it was played from on (#2517), absent for a play from the hand.
    | {
        kind: 'orderUsed';
        id: string;
        card: string;
        order: number;
        cost?: OrderCostRecord;
        played?: 'discarded' | 'removed' | 'deckBottom';
        playedFrom?: string;
        effect: PlayEffectRecord;
      }
    // Stages of an order that could not amend its entry, because another entry came after it: the order's entry
    // `target`, its card, and the stages of this entry. Its undo takes back those stages only.
    | { kind: 'orderEffect'; target: number; card: string; effect: PlayEffectRecord }
    // A trigger the player took (#1903): the offer at `target`, its card's name and the record of its steps. No
    // action makes it yet; `pendingTriggersOf` reads it, so a taken offer is no offer.
    // `useTrigger` (#1904) writes it: the use cost (`cost`), then each stage amends it while it is the last entry.
    // `dilemmaId` (#2075): the dilemma faced when it was taken (`facedDilemmaOf`), which a per-dilemma limit counts by.
    // `prevented` (#2076): the pending action of a dilemma a prevent response prevented, its op and the names it left
    // untouched, and `instead` the action the prevent did to them in its place (#2083, Escape's stop). A use between the actions of a dilemma in progress nests in its entry (`uses`), as an attempt ability's does.
    // `eventDilemma` (#2166): the instance id of the dilemma the offer's event named, which `overcomeDilemmaToPile` moves,
    // and the exchange of the dilemma about to be overcome exchanges (#2170, #2302).
    // `eventUsers` (#2262): the instance ids of the personnel of the cover of a `missionCompleted` event, which a score
    // per species of them (`perUserSpecies`) reads. `eventSkills` (#2284): the skills the trigger's card used in that
    // cover, which a download "with that skill" (`usedSkill`) reads.
    // `eventPlayed` (#2512): the instance id of the card of a `played` event, for a row whose instructions read it
    // (`readsPlayedCard`), Noble Intentions' "a personnel of a different species" and "If neither of those personnel".
    // `eventUnchosen` (#2177): the instance ids of the unchosen dilemmas of a `dilemmasChosen` event, which
    // `unchosenOnThis` and an examine of the unchosen dilemmas (#2307) read. Ids, not names, as the `botAttempt` entry records them.
    // `unstopScope` (#2197): the ids of the personnel a trigger's `unstop` stage may pick from, read when the use was
    // taken, before its cost: the source's group (`present`) or every personnel at the event's mission (`at`).
    // `placedDilemma` (#2191): what the end-of-turn clause of a bot dilemma placed on the table did, by name.
    | {
        kind: 'triggerUsed';
        target: TriggerTarget;
        card: string;
        cost?: TriggerCostRecord;
        effect: PlayEffectRecord;
        dilemmaId?: string;
        // `asCost` (#2458): the stop of `instead: 'stop'` was the use's cost, logged among the costs.
        prevented?: {
          op: ResolveOp;
          cards: string[];
          instead?: 'stop' | 'overcome' | 'placeOnThis' | 'killRandomPresent' | 'remove' | 'topOfDeck';
          placedOn?: string;
          // The personnel a `killRandomPresent` prevent killed in the action's place (#2617), by name.
          killedInstead?: string[];
          asCost?: true;
        };
        eventDilemma?: string;
        eventUnchosen?: string[];
        eventUsers?: string[];
        // `eventSubjects` (#2600): the personnel of the event the use named, which the selector `eventSubject` reads.
        eventSubjects?: string[];
        // `eventPlacedOn` (#2959): the ids of the cards that were placed on the source when a `destroyed` event destroyed
        // it, which the selector `wasOnThis` reads.
        eventPlacedOn?: string[];
        eventSkills?: string[];
        eventPlayed?: string;
        // `playPrevented` (#2057): the pending play a prevent stopped, by its card's name, which went to the discard pile.
        playPrevented?: { card: string };
        unstopScope?: string[];
        // `eventMission` (#2671): the slot of the event's mission, for a `forbid` instruction of the verb attempt.
        eventMission?: number;
        placedDilemma?: PlacedTurnEndRecord;
        // `byHand` (#2735): the row's part the player does by hand, `TriggerRow.byHand`.
        byHand?: string;
      }
    // Stages of a taken trigger that could not amend its entry, because another entry came after it (#1904): the
    // offer at `target`, its card, and the stages of this entry. Its undo takes back those stages only.
    | { kind: 'triggerEffect'; target: TriggerTarget; card: string; effect: PlayEffectRecord }
    // A state effect that ran (#3099, `withStateEffects`): its card, the words of its condition and its steps, in an entry
    // of its own after the action that made the condition hold, so one undo takes back the effect alone.
    | { kind: 'stateEffect'; card: string; condition: string; effect: PlayEffectRecord }
    // A trigger the player skipped (#1903, `skipTrigger` of #1904): the offer at `target` and its card's name, so the
    // skip is undone and survives a reload.
    | { kind: 'triggerSkipped'; target: TriggerTarget; card: string }
    // A Pass in a response window (#2006): the optional offers at `targets`, skipped at once, with their cards' names.
    | { kind: 'triggersPassed'; targets: TriggerTarget[]; cards: string[] }
    // An attempt ability the player used (#1835): the card's id and name, the ability's index, the name of the card it
    // changed and the change, for the rest of the attempt, and whether it set up the kill at the end of the turn, which
    // the delayed trigger rows read (`afterAbility`). A use in the `facingDilemma` window (#1956) also records the faced
    // dilemma, its id and its name: its change lasts until the end of that dilemma. A `gain` use (#1958, #2331) records
    // the skill the target gained.
    | ({ kind: 'attemptAbilityUsed' } & AttemptAbilityFields)
    // The change of an attempt ability from the hand (#2675), applied once the window of its play closed, after the
    // `attemptAbilityUsed` entry of its play at `entry`, with the fields of the change. `noChange`: its target had left,
    // so nothing changed. It is no use of the ability.
    | ({ kind: 'attemptAbilityEffect'; entry: number; noChange?: true } & AttemptAbilityFields)
  );

// The fields of an attempt ability's use (#1835), and of the change of one from the hand (#2675).
export interface AttemptAbilityFields {
  id: string;
  card: string;
  ability: number;
  target: string;
  // The target's instance id (#2815), for a delayed row that acts on it at the end of the attempt
  // (`TriggerRow.afterAbility` with the selector `eventSubject`). Absent when the card has no such row.
  targetId?: string;
  changes: Partial<Record<AmountQuantity, number>>;
  // An `involved` change (#2401): the personnel `changes` went to, by name, instead of `target`. A group's exclusion
  // (#2981): the personnel it left out of random selections.
  changed?: string[];
  // An interrupt of the hand played by its use (#2401): to the discard pile. `playedFrom`: the name of the card it
  // was played from on (#2517), absent for a play from the hand.
  played?: 'discarded';
  playedFrom?: string;
  skill?: string;
  // A gain of more than one skill, or of a copy (#2398): each skill gained, once per level, the keywords gained, and
  // the personnel copied, by name. `changes` holds the copied attributes too.
  skills?: string[];
  keywords?: string[];
  // The verb lose (#2399, Stricken Dumb): the target lost all of its skills until the use's end.
  lostSkills?: true;
  // The species the target became until the use's end (#2945, Juliana Tainer Unknowing Automaton).
  species?: string;
  // A lose of a named value (#2610, Reconfigure): the skills and keywords lost, by the words of the pick, until the use's
  // end, by `target`, or by each of `changed` for an `involved` one.
  lost?: string[];
  // The verb replace on the faced dilemma's requirements (#2400): every level of `skill` replaced with `level` of
  // `with`, in the requirements of `dilemma`, until its end; or (#2609) its attribute requirements on `attributes`
  // met with `with`; or (#2919) each of its attribute requirements changed by `reduceAttributes`; or (#2977) one level of
  // the skill `subtract` taken from them.
  requirement?:
    | { skill: string; with: string; level: number }
    | { attributes: string[]; with: string }
    | { reduceAttributes: number }
    | { subtract: string };
  // The points a score instruction took off the score after the change (#2919, Sinaren), after the clamp at 0; 0 at a score of 0.
  // Absent with no points to lose.
  lostPoints?: number;
  // A change of who makes the selections of `dilemma` (#2528, Overrun), to the end of the attempt; or of the
  // opponent's choice to random (#2524, Rousing Reminiscence), until that dilemma ends; or the target left out of
  // its random selections (#2611, Shrouded in Light), until that dilemma ends.
  selection?: SelectionChange;
  // The names of the personnel the use's cost revealed (#2524): "reveal three Dissidents".
  revealed?: string[];
  from?: string[];
  // A gain "until the end of the turn" (#2398), or one of a facing row "until the end of this mission attempt".
  untilTurnEnd?: true;
  untilAttempt?: true;
  killAtEndOfTurn?: true;
  dilemmaId?: string;
  dilemma?: string;
  // What the row's cost did (#1957), as an order's.
  cost?: OrderCostRecord;
  // A `replace` use (#2085): the card from the discard pile that took the target's place, by name.
  replacement?: string;
  // An `exchange` use (#2921): `replacement` came from another mission, and the target went there; or it came from
  // beneath a mission into the hand, and the cards of the hand `fromHand`, by name, went there.
  exchanged?: true;
  fromHand?: string[];
  // An `examine` use of the top dilemma (#2194, #2307): it examined the face-down top card of the stack, `dilemmaId`,
  // by id alone.
  examinedTop?: true;
  // An `examine` use of the bottom dilemma (#2618, Triquadric Algorithms): the face-down bottom card of the stack,
  // `examinedId`, by id alone, while `dilemmaId` names the faced dilemma.
  examinedBottom?: true;
  examinedId?: string;
  // The play alone of an interrupt whose play a response answered (#2675): its change waits for the window of its
  // play, and an `attemptAbilityEffect` entry records it.
  awaiting?: true;
  // The cards a place instruction put on top of the draw deck after the change (#2665, Discreet Inquiry), by name.
  placedOnTop?: string[];
  // The personnel the cost chose that the use unstopped (#3018, Rudolph Ransom Devious Captain), by name.
  unstopped?: string[];
  // The personnel the cost chose that dilemmas cannot stop until the end of the turn (#3018, Tasha Yar Tactical Officer).
  cannotBeStopped?: string[];
}

// The fields of a `dilemmaResolved` entry, and of its continuation (#2069).
export interface DilemmaResolvedFields extends DilemmaResolveParts {
  dilemma: string;
  warnings?: RuleWarning[];
  selected?: string[][];
  checks?: ResolveCheck[];
  ops: { op: ResolveOp; cards: string[] }[];
  notes?: ResolveNote[];
  modifiers?: string;
  went?: string;
  // What the Resolve did to the stack (#1600): the card it put on top, and how many of the rest
  // returned to the dilemma pile.
  added?: string;
  restReturned?: number;
  // The mission's cost change overcame it over the spend (#1760), "Stakoron II raised the cost past
  // the spend", and how many of the rest went beneath the mission with it.
  overcome?: string;
  restUnder?: number;
  // The card that prevented and overcame it (#1761), by its card title. Since #2140 a mandatory prevent row's offer that
  // the Resolve took nests its use in `uses`, so one undo takes back both; the text names it by `prevented` alone.
  prevented?: string;
  // The card whose name returned it to the dilemma pile (#1789), the source of a `returnRevealedDilemma` row.
  returned?: string;
  // The personnel the player chose (#2077), by name, recorded by a press that stops before the action the choice
  // feeds (`RevealSnapshot.chosen`): "chose Data".
  chosen?: string[];
  // How many cards of the dilemma pile its Consume placed beneath the mission (#2485), on its first dispatch.
  consumed?: number;
}

/** One use of an attempt ability (#1835): an `attemptAbilityUsed` entry, or a use nested in a dilemma's entry (#2069). */
export type AttemptAbilityUse = Omit<Extract<RecordEntry, { kind: 'attemptAbilityUsed' }>, 'kind' | 'turn' | 'segment'>;

// The parts of a dilemma resolved in several dispatches (#2069), on its `dilemmaResolved` entry and its continuation.
// `dilemmaId`: the dilemma's instance id, on every entry since #2166 (only while in progress before it), which the
// `stopped`, `killed` and `brigged` events of the entry name; and `progress`: its actions applied so far against
// `total`, while it is in progress; the dispatch that applies the last action drops `progress`. A press of the whole
// list writes no `progress`, so an entry without `progress` is complete.
// `uses`: the attempt abilities used between its actions, each with `at`, the length of `ops` (of each op), `selected`
// and `checks` when it was used, so the text lists the parts in order. Since #2076 a prevent of a pending action used
// there nests too, as a trigger use.
interface DilemmaResolveParts {
  dilemmaId?: string;
  progress?: { applied: number; total: number };
  uses?: (NestedAttemptAbilityUse | NestedTriggerUse)[];
}

type NestedAt = { at: { ops: number[]; selected: number; checks: number } };
export type NestedAttemptAbilityUse = AttemptAbilityUse & NestedAt;
/** A trigger use nested in a dilemma's entry (#2076): a `triggerUsed` entry less its kind, turn and segment. */
export type TriggerUse = Omit<Extract<RecordEntry, { kind: 'triggerUsed' }>, 'kind' | 'turn' | 'segment'>;
export type NestedTriggerUse = TriggerUse & NestedAt;

// One trigger offer of the log (#1903), addressed as `ChargeTarget` addresses a play: the index of the action's
// entry, the instance id of the source card (`botDeck` for the bot's deck), the row among its title's rows, and the
// event among the entry's events.
// `action` (#2076): for an offer of a dilemma's pending action (`aboutToTriggersOf`), which has no entry of its own, the
// action's index in the dilemma's list; `entry` is then the dilemma's entry in progress, or the flip that revealed it.
// `rule` (#2188): the row is a rule of the table's (`RULE_TRIGGER_ROWS`), and `source` the card it acts on, such as the
// damaged ship, so its offer is never one of that card's own rows.
/** The optional offers a step declined (#3138): their addresses and their cards' names, as `triggersPassed` holds. */
export interface DeclinedOffers {
  targets: TriggerTarget[];
  cards: string[];
}

export interface TriggerTarget {
  entry: number;
  source: string;
  row: number;
  event: number;
  action?: number;
  rule?: true;
}

// What the use cost of a trigger did (#1904): its card destroyed or discarded, its card stopped, or the names of the
// cards of the hand it discarded.
export interface TriggerCostRecord {
  destroyed?: true;
  // The cards a cost step `destroy` of `commanded` destroyed, by name (#2868): not the source.
  destroyedCards?: string[];
  // The source was killed (#1835).
  killed?: true;
  stopped?: true;
  discarded?: string[];
  // The cards sent from the top of the draw deck to the discard pile, top first (#2083), by a cost step `discard` of
  // `drawDeckTop`, after a discard of the card itself for Surprise Snag (#2152).
  discardedTop?: string[];
  // An interrupt played from the hand by its use (#2083): to the discard pile, or removed from the game.
  played?: 'discarded' | 'removed';
  // The name of the card the interrupt was played from on (#2517), absent for a play from the hand.
  playedFrom?: string;
  // The personnel a cost step `stop` of `yourPersonnel` stopped aboard the moved ship (#2153).
  stoppedPersonnel?: string[];
  // The source a cost step `reveal` of `thisCard` showed from the hand, where it stays (#2175, U.S.S. Oberth).
  revealed?: string;
  // The personnel a cost step `place` of `randomInvolved` placed on the bottom of the draw deck (#2196, Archer IV).
  bottomOfDeck?: string[];
  // The personnel a cost step `kill` of `randomAboutToFace` killed, the one the page rolled among those facing the
  // dilemma (#2397, Bridge Officer's Test).
  killedPersonnel?: string[];
  // The source a cost step `remove` of `thisCard` removed from the game (#2197, Fel Hands-on).
  removed?: true;
  // The cards a cost step `remove` of `beneathMission` removed from the game, by name (#3024): not the source.
  removedCards?: string[];
  // The points a cost step `score` took off the score (#2186), after the clamp at 0; 0 at a score of 0.
  lostPoints?: number;
  // The cards of the hand a cost step `place` of `fromHand` to `onThis` placed on the source (#2283, Straight and Steady).
  placedOnThis?: string[];
  // The card title of the mission a cost step `place` of `thisCard` to `beneathMission` placed the source beneath (#2868,
  // Ferengi Computer).
  placedBeneath?: string;
  // The cards a cost step `place` of `onYourEvents` to `discardPile` placed in the discard pile (#2865, Doctor Chaotica).
  placedInDiscard?: string[];
}

// What the cost of an order did (#1866): the names of the cards it discarded, stopped, or placed on the bottom
// of the draw deck.
export interface OrderCostRecord {
  discarded?: string[];
  stopped?: string[];
  placed?: string[];
  // The card a cost placed on top of the draw deck (#2620, Rule of Acquisition #239's "place a card from beneath your
  // {Ferenginar} on top of your deck").
  placedOnTop?: string[];
  // The cards of the discard pile (#1837, Renewal Scroll) or the hand (#1957) placed on the ability's own card.
  placedOnThis?: string[];
  // The ability's own card, destroyed (#2013, Borg Nanoprobes).
  destroyed?: string[];
  // The captive a cost killed (#2557, Face Off's "Kill your captive").
  killed?: string[];
  // The player's own personnel a cost killed (#2618, Left with No Choice).
  killedPersonnel?: string[];
  // The count of the cards of the revealed hand that pass the reveal's test (#2555, Signs of Sentience's Androids).
  revealedCount?: number;
  revealedOf?: string;
  // The cards of the hand a reveal picked (#2665, Discreet Inquiry's "reveal a personnel from hand"), by name, and by
  // card title for a download of a copy of one (Broca Grovelling Lackey's "a copy of that event").
  revealed?: string[];
  revealedTitles?: string[];
  // The printed cost of the personnel the stop stopped (#2558, Moment of Triumph's "a cost less than that personnel's").
  stoppedCost?: number;
  // The printed cost of the card a random discard discarded (#2604, Improved Scenery's "equal to the cost of the
  // discarded card").
  discardedCost?: number;
  // The printed cost of the personnel the kill killed (#2646, Vorta Discipline's "equal to or less than that Jem'Hadar's
  // cost").
  killedCost?: number;
  // The printed cost of the card a place of a card present placed (#3052, Seven of Nine Part of the Greater Whole's "equal
  // to that Drone's cost").
  placedCost?: number;
  // The instance ids of the cards of the away team or crew a place of the ability's own card on top of the draw deck took
  // it from (#3052, Andro's "place this personnel on top of his owner's deck to unstop … personnel present").
  leftPresent?: string[];
  // The count of cards on the ability's own card when its destroy moved them (#2554, Straight and Steady); absent is 0.
  onThis?: number;
  // The cards of the discard pile a `remove` part removed from the game (#2398, Covenant).
  removed?: string[];
  // The cards a `discardTop` part sent from the top of the draw deck to the discard pile, top first (#2012).
  discardedTop?: string[];
  // The points a `losePoints` part took off the score (#2020), after the clamp at 0: 3 for "Lose 5 points" at a score of 3.
  lostPoints?: number;
  // The levels of a skill a `lose` part took off the ability's own card (#2984, "lose 2 Treachery").
  lostSkill?: { skill: string; level: number };
  // The ability's own card, returned to hand (#2021), and the instance id of the ship it was aboard, for the
  // place of the cost's ship after it (`costShip`, #2347); no `aboard` when it was not aboard a ship.
  returned?: string[];
  aboard?: string;
  // A cost of several parts (#2012): the record of each part, in the order it was paid. A one-part cost has none.
  parts?: OrderCostRecord[];
  // The text of the option a part with options was paid with (#2016), "two [TN] cards".
  option?: string;
}

/** The names of the cards a cost stopped (#2012), in a one-part record or any part of a list; a malformed record has none. */
export function costRecordStopped(record: unknown): string[] {
  const of = (r: unknown): string[] => {
    const stopped = r && typeof r === 'object' ? (r as OrderCostRecord).stopped : undefined;
    return Array.isArray(stopped) ? stopped.filter((n): n is string => typeof n === 'string') : [];
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return [...of(record), ...(Array.isArray(parts) ? parts.flatMap(of) : [])];
}

// The card on the table a use acted on (#1713).
export interface RecordUsedCard {
  id: string;
  name: string;
  effect: CostUseEffect;
}

// One charge of the log (#1607): the index of its entry in the log, and for a move entry the move and
// the card within it. An index is stable: undo only drops the last entry, so the entry a correction
// names can go only after the correction has gone, redo puts the entries back in their order, and a
// reset empties the log.
export interface ChargeTarget {
  entry: number;
  move?: number;
  card?: number;
}

// One check of a resolved dilemma (#1629): the test's text and the names of the personnel who met it.
// `subject`: a test of the selected personnel together, `all` when they passed it.
export interface ResolveCheck {
  text: string;
  met: string[];
  subject?: string;
  all?: true;
}

// " (used range 4, 4 left)" after a ship's move between two ship rows, and for more than one ship
// each ship's own numbers: " (Enterprise used range 4, 4 left; Defiant used range 4, over by 2)".
// Nothing for any other move, an entry from before #1634 too.
// The costs of a move (#1606), each card's number or null, or null for a move from before #1606 or
// one whose costs do not match its cards.
export const moveCosts = (move: RecordMove): (number | null)[] | null => (move.paid === true ? null : playCostsOf(move));

// The costs of the plays of a move, as `moveCosts`, a landing of a held play (#2057, `paid`) too: the plays it starts.
export const playCostsOf = (move: RecordMove): (number | null)[] | null => {
  const costs = Array.isArray(move.costs) ? move.costs.map((c) => (typeof c === 'number' ? c : null)) : null;
  return costs && costs.length === move.cards.length && costs.some((c) => c !== null) ? costs : null;
};

const isCostSource = (source: unknown): source is CostSource =>
  !!source && typeof (source as CostSource).title === 'string' && typeof (source as CostSource).reason === 'string';

// The source of each cost of a move (#1654), or null for one with none: an entry from before #1654,
// a printed cost, or sources that do not match its cards.
export const moveSources = (move: RecordMove): (CostSource | null)[] => {
  const sources = Array.isArray(move.sources) && move.sources.length === move.cards.length ? move.sources : [];
  return move.cards.map((_, i) => (isCostSource(sources[i]) ? sources[i] : null));
};

// The text of one entry, one sentence with no full stop.
// Every kind of entry, for the check of a saved log (#1400).
export const RECORD_ENTRY_KINDS: Record<RecordEntry['kind'], true> = {
  draw: true,
  move: true,
  flip: true,
  flipMission: true,
  shuffle: true,
  reorder: true,
  stopped: true,
  removedFromGame: true,
  missionCompleted: true,
  nextTurn: true,
  openingHand: true,
  segment: true,
  score: true,
  attemptStarted: true,
  attemptFailing: true,
  attemptEnded: true,
  attemptPhase: true,
  botAttempt: true,
  botDrew: true,
  dilemmaResolved: true,
  dilemmaContinued: true,
  chargeCorrected: true,
  counterLimit: true,
  discountDismissed: true,
  eventsDownloaded: true,
  playCancelled: true,
  resolveDrew: true,
  resolveBottom: true,
  resolveDiscardDraw: true,
  resolveDownloaded: true,
  resolveExchanged: true,
  effectStep: true,
  missionSpend: true,
  playEffect: true,
  cardNamed: true,
  selectedAgain: true,
  pickReplaced: true,
  orderUsed: true,
  orderEffect: true,
  triggerUsed: true,
  triggerEffect: true,
  stateEffect: true,
  triggerSkipped: true,
  triggersPassed: true,
  attemptAbilityUsed: true,
  attemptAbilityEffect: true,
};

// A saved entry (#1400) loads only when it is an object with a numeric turn and a kind the log knows.
export const isRecordEntry = (entry: unknown): entry is RecordEntry =>
  typeof entry === 'object' &&
  entry !== null &&
  typeof (entry as RecordEntry).turn === 'number' &&
  Object.hasOwn(RECORD_ENTRY_KINDS, (entry as RecordEntry).kind);

export const USED_VERBS: Record<CostUseEffect, string> = { destroy: 'Destroyed', stop: 'Stopped', revealTop: 'Revealed' };

export const isRevealedCard = (revealed: unknown): revealed is { id: string; name: string; dissident: boolean } => {
  const r = revealed as { id?: unknown; name?: unknown; dissident?: unknown } | null | undefined;
  return !!r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.dissident === 'boolean';
};

export const isUsedCard = (used: unknown): used is RecordUsedCard => {
  const u = used as RecordUsedCard | null | undefined;
  return !!u && typeof u.id === 'string' && typeof u.name === 'string' && Object.hasOwn(USED_VERBS, u.effect);
};

// The segment of an entry: play and draw for an entry from before #1605, or one with a value the
// table does not know.
export const entrySegment = (entry: RecordEntry): TurnSegment =>
  entry.segment && TURN_SEGMENTS.includes(entry.segment) ? entry.segment : 'playAndDraw';

export const isIndex = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

// The printed cost of the cards an effect's download took (#2603, Allies on the Inside), from the last download record
// of its stages that kept one; 0 with none.
export const downloadedCostOf = (steps: readonly EffectStepRecord[]): number => {
  const last = [...steps].reverse().find((s) => s.step === 'download' && !('skipped' in s));
  return last && last.step === 'download' && 'cost' in last && isIndex(last.cost) ? last.cost : 0;
};

// The cards an effect's latest discard from the hand took (#2877, Amaros Freedom Fighter's "an equal number"), from the
// last discard record of its stages that kept its cards; 0 with none.
export const discardedCountOf = (steps: readonly EffectStepRecord[]): number => {
  const last = [...steps].reverse().find((s) => s.step === 'discard' && !('skipped' in s));
  return last && last.step === 'discard' && 'cards' in last && Array.isArray(last.cards) ? last.cards.length : 0;
};

/** The cards the cost discards of an effect's records took (#2910, Ocett Dogged Rival's "any other card"), by id. */
export const costDiscardedIdsOf = (steps: readonly EffectStepRecord[]): string[] =>
  steps.flatMap((s) => (s.step === 'discard' && 'ids' in s && isNames(s.ids) ? s.ids : []));

export const sameTarget = (a: ChargeTarget, b: ChargeTarget): boolean => a.entry === b.entry && a.move === b.move && a.card === b.card;

// The cards of an `eventsDownloaded` entry (#1762), the malformed ones dropped.
export const downloadedCards = (entry: { cards?: unknown }): { id: string; name: string }[] =>
  Array.isArray(entry.cards)
    ? entry.cards.filter((c): c is { id: string; name: string } => !!c && typeof c.id === 'string' && typeof c.name === 'string')
    : [];

// The warnings of the play rules an entry recorded (#1821), from its moves or its resolved dilemma's
// placement, malformed ones left out.
export function entryRuleWarnings(entry: RecordEntry | undefined): RuleWarning[] {
  if (entry?.kind === 'move') return entry.moves.flatMap((m) => ruleWarningsIn(m.warnings));
  if (entry?.kind === 'dilemmaResolved' || entry?.kind === 'dilemmaContinued') return ruleWarningsIn(entry.warnings);
  if (entry?.kind === 'draw') return ruleWarningsIn(entry.warnings);
  return [];
}

// The records of a mission's spend (#2098), malformed ones left out.
export const missionSpendRecords = (entry: Extract<RecordEntry, { kind: 'missionSpend' }>): EffectStepRecord[] =>
  Array.isArray(entry.steps) ? entry.steps.filter(isEffectStepRecord) : [];

// The names of the kinds not moved; a moved kind's name is checked by its game half (#3217).
const EFFECT_RECORD_STEP_NAMES: ReadonlySet<string> = new Set<Exclude<EffectRecordStepName, MovedRecordName>>([
  'discard',
  'bottom',
  'examine',
  'download',
  'shuffle',
  'score',
  'exchange',
  'kill',
  'choose',
  'affiliation',
  'name',
  'removeDamage',
  'unstop',
  'fromDiscard',
  'destroy',
  'return',
  'modify',
  'remove',
  'option',
  'exchangeTop',
  'place',
  'takeDilemmas',
  'revealDilemmas',
  'attemptChange',
  'searchDilemmas',
  'overcomeToPile',
  'unchosenOnThis',
  'examineUnchosen',
  'revealHand',
  'revealTop',
  'exchangeDilemma',
  'flipMission',
  'beginSegment',
  'flipPile',
  'restoreRange',
  'endAttempt',
  'playAsIfInHand',
  'killRandom',
  'topOnThis',
  'handOnThis',
  'inPlayOnThis',
  'inPlayToDiscard',
  'inPlayToDeck',
  'dilemmasBeneath',
  'cardsBeneath',
  'beneath',
  'unrevealedDilemma',
  'examineStack',
  'exchangeFacedDilemma',
  'exchangeBeneath',
  'exchangeDiscard',
  'stopUsers',
  'lose',
  'forbid',
  'fromBotBrig',
  'atHeadquarters',
  'combat',
  'combatResult',
  'combatEnd',
  'join',
  'preventEngagement',
]);

export const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.every((c) => typeof c === 'string');

// The changes of a `modify` record: finite numbers by quantity.
const isChanges = (value: unknown): boolean =>
  !!value && typeof value === 'object' && Object.values(value).every((n) => typeof n === 'number' && Number.isFinite(n));

// A `modified` tail (#2689): the names of the cards and their changes.
const isModified = (value: unknown): boolean => {
  const m = value as Record<string, unknown> | null;
  return !!m && typeof m === 'object' && isNames(m.cards) && isChanges(m.changes) && isGainedSkills(m);
};

// What a `modify` gave: the skills (#2605), the name of the card they came from, none for a skill of the player's choice
// (#2949, Kathryn Janeway Mostly Assimilated), and the keywords (#2949).
const isGainedSkills = (m: Record<string, unknown>): boolean =>
  (m.skills === undefined || isNames(m.skills)) &&
  (m.from === undefined || (typeof m.from === 'string' && m.from !== '')) &&
  (m.keywords === undefined || isNames(m.keywords));

export const isEffectStepRecord = (step: unknown): step is EffectStepRecord => {
  const s = step as Record<string, unknown> | null | undefined;
  if (!s || typeof s.step !== 'string' || (!EFFECT_RECORD_STEP_NAMES.has(s.step) && !isMovedRecordName(s.step))) return false;
  if (s.skipped === true) return true;
  if (s.drew !== undefined && !isIndex(s.drew)) return false;
  if (s.drewDilemmas !== undefined && !isIndex(s.drewDilemmas)) return false;
  if (s.discardedTop !== undefined && !isIndex(s.discardedTop)) return false;
  if (s.discardedTopCards !== undefined && !isNames(s.discardedTopCards)) return false;
  if (s.discardedAtRandom !== undefined && !isNames(s.discardedAtRandom)) return false;
  if (s.restoredRange !== undefined && !isNames(s.restoredRange)) return false;
  if (s.scored !== undefined && !Number.isInteger(s.scored)) return false;
  if (s.modified !== undefined && !isModified(s.modified)) return false;
  if (s.drawChange !== undefined && !Number.isInteger(s.drawChange)) return false;
  if (s.spendChange !== undefined && !Number.isInteger(s.spendChange)) return false;
  if (s.dilemmaPileShuffled !== undefined && s.dilemmaPileShuffled !== true) return false;
  if (s.placedAtHeadquarters !== undefined) {
    const p = s.placedAtHeadquarters as Record<string, unknown> | null;
    if (
      !p ||
      !isNames(p.cards) ||
      (p.mission !== undefined && typeof p.mission !== 'string') ||
      (p.ship !== undefined && typeof p.ship !== 'string')
    )
      return false;
  }
  if (s.placedBeneath !== undefined) {
    const p = s.placedBeneath as Record<string, unknown> | null;
    if (!p || !isNames(p.cards) || typeof p.mission !== 'string') return false;
  }
  if (s.flippedMission !== undefined) {
    const f = s.flippedMission as Record<string, unknown> | null;
    if (!f || typeof f.mission !== 'string' || f.mission === '' || typeof f.flipped !== 'boolean') return false;
  }
  if (s.step === 'download' && s.shipId !== undefined && typeof s.shipId !== 'string') return false;
  // A moved kind's record (#3217) is checked by its game half.
  if (isMovedRecordName(s.step)) return movedRecordIsValid(s.step, s);
  if (s.step === 'attemptChange') return true;
  if (s.step === 'combat')
    return (
      isIndex(s.missionIndex) &&
      typeof s.mission === 'string' &&
      (s.ship === undefined || typeof s.ship === 'string') &&
      isNames(s.involved) &&
      isNames(s.cards) &&
      (s.ships === undefined || isNames(s.ships)) &&
      (s.weapons === undefined || (typeof s.weapons === 'number' && Number.isFinite(s.weapons))) &&
      (s.compare === undefined || s.compare === 'cost')
    );
  if (s.step === 'preventEngagement') return isIndex(s.missionIndex) && typeof s.mission === 'string';
  if (s.step === 'join') return isIndex(s.missionIndex) && typeof s.mission === 'string' && typeof s.ship === 'string' && isNames(s.cards);
  if (s.step === 'combatEnd') return (s.engagement === undefined || s.engagement === true) && isIndex(s.missionIndex) && isNames(s.cards);
  if (s.step === 'combatResult')
    return (
      (s.engagement === undefined || s.engagement === true) &&
      isIndex(s.missionIndex) &&
      isIndex(s.total) &&
      typeof s.opponent === 'number' &&
      Number.isFinite(s.opponent) &&
      (s.result === 'won' || s.result === 'lost' || s.result === 'tied' || s.result === 'prevented') &&
      (s.returned === undefined || isNames(s.returned)) &&
      (s.by === undefined || typeof s.by === 'string') &&
      (s.involved === undefined || isNames(s.involved)) &&
      (s.cards === undefined || isNames(s.cards)) &&
      (s.ships === undefined || isNames(s.ships)) &&
      (s.byHand === undefined || typeof s.byHand === 'string') &&
      (s.added === undefined || (typeof s.added === 'number' && Number.isFinite(s.added)))
    );
  if (s.step === 'overcomeToPile')
    return s.card === undefined ? s.mission === undefined : typeof s.card === 'string' && typeof s.mission === 'string';
  if (s.step === 'exchangeDiscard' && s.into !== undefined) {
    if (s.into !== 'hand' && s.into !== 'play') return false;
    if (s.removed !== undefined && (s.into !== 'play' || !isNames(s.removed))) return false;
    return s.card === undefined
      ? s.took === undefined && s.mission === undefined
      : typeof s.card === 'string' &&
          typeof s.took === 'string' &&
          (s.into === 'hand' ? s.mission === undefined : typeof s.mission === 'string');
  }
  if (s.step === 'exchangeBeneath' && s.from !== undefined && s.from !== 'drawDeckTop') return false;
  if (s.step === 'exchangeDilemma' || s.step === 'exchangeFacedDilemma' || s.step === 'exchangeBeneath' || s.step === 'exchangeDiscard') {
    return s.card === undefined
      ? s.took === undefined && s.mission === undefined
      : typeof s.card === 'string' && typeof s.took === 'string' && typeof s.mission === 'string';
  }
  if (s.step === 'examineUnchosen' || s.step === 'examineStack') return isIndex(s.count);
  if (s.step === 'unrevealedDilemma') {
    if (s.to === 'overcome') return typeof s.card === 'string' && s.card !== '' && typeof s.mission === 'string' && s.mission !== '';
    return (s.to === undefined || s.to === 'stackBottom' || s.to === 'shuffleStack') && s.card === undefined && s.mission === undefined;
  }
  if (s.step === 'searchDilemmas')
    return (s.card === undefined || (typeof s.card === 'string' && s.card !== '')) && (s.toStack === undefined || s.toStack === true);
  if (s.step === 'bottom') return isIndex(s.count) && (s.top === undefined || s.top === true);
  if (s.step === 'revealHand') return isNames(s.cards) && (s.toDeckTop === undefined || isNames(s.toDeckTop));
  if (s.step === 'revealTop')
    return (
      isNames(s.cards) &&
      (s.byCostOf === undefined || typeof s.byCostOf === 'string') &&
      (s.taken === undefined || isNames(s.taken)) &&
      (s.discarded === undefined || isNames(s.discarded))
    );
  if (s.step === 'score') return Number.isInteger(s.points);
  if (s.step === 'stopUsers') return isNames(s.cards);
  if (s.step === 'lose')
    return 'subtract' in s ? typeof s.subtract === 'string' && s.subtract !== '' && typeof s.mission === 'string' : isNames(s.cards);
  if (s.step === 'forbid')
    return 'mission' in s
      ? typeof s.mission === 'string' && s.mission !== ''
      : isNames(s.cards) &&
          (s.kill === undefined || s.kill === true) &&
          (s.randomSelection === undefined || s.randomSelection === true) &&
          (s.beginCombat === undefined || s.beginCombat === true) &&
          (s.byAnything === undefined || s.byAnything === true);
  if (s.step === 'inPlayToDeck') return isNames(s.cards) && (s.bottom === undefined || s.bottom === true);
  if (s.step === 'kill' || s.step === 'inPlayToDiscard') return isNames(s.cards);
  if (s.step === 'handOnThis' || s.step === 'inPlayOnThis')
    return isNames(s.cards) && (s.on === undefined || (typeof s.on === 'string' && s.on !== ''));
  if (s.step === 'atHeadquarters')
    return (
      isNames(s.cards) &&
      (s.mission === undefined || typeof s.mission === 'string') &&
      (s.ship === undefined || typeof s.ship === 'string') &&
      (s.from === undefined || s.from === 'brig' || s.from === 'play' || s.from === 'discardPile')
    );
  if (s.step === 'fromBotBrig') return isNames(s.cards) && (s.ship === undefined || typeof s.ship === 'string');
  if (s.step === 'beginSegment') return s.segment === 'discard' && (s.handLimit === undefined || s.handLimit === 'any');
  if (s.step === 'flipPile') return isIndex(s.count);
  if (s.step === 'restoreRange') return isNames(s.ships);
  if (s.step === 'endAttempt') return isNames(s.returned) && (s.mission === undefined || typeof s.mission === 'string');
  if (s.step === 'playAsIfInHand')
    return isNames(s.cards) && isNames(s.ids) && s.cards.length === s.ids.length && isIndex(s.upTo) && typeof s.testText === 'string';
  if (s.step === 'flipMission') return typeof s.mission === 'string' && s.mission !== '' && typeof s.flipped === 'boolean';
  if (s.step === 'shuffle') return s.hand === undefined || isIndex(s.hand);
  if (s.step === 'examine')
    return (
      isIndex(s.bottom) &&
      isNames(s.taken) &&
      (s.top === undefined || isIndex(s.top)) &&
      (s.dilemmaPile === undefined || s.dilemmaPile === 'top' || s.dilemmaPile === 'bottom') &&
      (s.shuffledIn === undefined || s.shuffledIn === true) &&
      (s.andBottom === undefined || s.andBottom === true) &&
      (s.removed === undefined || isNames(s.removed)) &&
      (s.revealed === undefined || isNames(s.revealed))
    );
  if (s.step === 'exchange') return typeof s.fromHand === 'string' && typeof s.fromTable === 'string';
  if (s.step === 'choose') return typeof s.skill === 'string' && s.skill !== '';
  if (s.step === 'affiliation')
    return (
      typeof s.card === 'string' &&
      s.card !== '' &&
      (s.affiliation === undefined || (typeof s.affiliation === 'string' && s.affiliation !== ''))
    );
  if (s.step === 'removeDamage') {
    if (s.ship !== undefined && (typeof s.ship !== 'string' || s.ship === '')) return false;
    if (s.from !== undefined && (typeof s.from !== 'string' || s.from === '' || s.card !== undefined)) return false;
    if (s.card === undefined) return s.to === undefined;
    return (
      typeof s.card === 'string' &&
      s.card !== '' &&
      typeof s.ship === 'string' &&
      (s.to === 'discard' || s.to === 'dilemmaPile' || s.to === 'removed')
    );
  }
  if (s.step === 'name') return typeof s.named === 'string' && s.named !== '';
  if (s.step === 'dilemmasBeneath' || s.step === 'cardsBeneath')
    return isNames(s.cards) && (s.mission === undefined || (typeof s.mission === 'string' && s.mission !== ''));
  if (s.step === 'beneath')
    return typeof s.card === 'string' && s.card !== '' && (s.mission === undefined || (typeof s.mission === 'string' && s.mission !== ''));
  if (s.step === 'destroy' && 'thisEvent' in s) return s.thisEvent === true;
  if (s.step === 'destroy' && 'placedOn' in s && s.placedOn !== undefined)
    return isNames(s.cards) && Array.isArray(s.placedOn) && s.placedOn.length === s.cards.length && s.placedOn.every(isNames);
  if (s.step === 'modify')
    return (
      isNames(s.cards) &&
      isChanges(s.changes) &&
      (s.requirementAttributes === undefined || (Number.isInteger(s.requirementAttributes) && s.requirementAttributes !== 0)) &&
      (s.total === true
        ? s.skills === undefined && (s.from === undefined || (typeof s.from === 'string' && s.from !== ''))
        : s.total === undefined && isGainedSkills(s))
    );
  if (s.step === 'remove') {
    if ('thisEvent' in s) return s.thisEvent === true;
    if ('fromDiscard' in s)
      return (
        isNames(s.fromDiscard) &&
        (s.drawn === undefined || s.drawn === true) &&
        (s.atRandom === undefined || s.atRandom === true) &&
        (s.each === undefined || s.each === true)
      );
    if ('ownCard' in s) return isNames(s.ownCard);
    return 'cards' in s ? isNames(s.cards) : typeof s.removed === 'string' && s.removed !== '';
  }
  if (s.step === 'takeDilemmas')
    return (
      typeof s.named === 'string' &&
      s.named !== '' &&
      isNames(s.cards) &&
      (s.removed === true
        ? s.mission === undefined &&
          (s.revealed === undefined
            ? s.cards.length <= 1 && s.points === undefined
            : typeof s.revealed === 'number' &&
              Number.isInteger(s.revealed) &&
              s.revealed >= s.cards.length &&
              (s.points === undefined || (typeof s.points === 'number' && Number.isInteger(s.points) && s.points <= 0)))
        : s.removed === undefined && (s.mission === undefined ? s.cards.length === 0 : typeof s.mission === 'string' && s.mission !== ''))
    );
  if (s.step === 'revealDilemmas')
    return (
      isNames(s.cards) &&
      isNames(s.removed) &&
      s.removed.every((r) => (s.cards as string[]).includes(r)) &&
      (s.beneath === undefined || (isNames(s.beneath) && s.beneath.every((r) => (s.cards as string[]).includes(r)))) &&
      (s.mission === undefined || (s.beneath !== undefined && typeof s.mission === 'string')) &&
      (s.inPlace === undefined || (s.inPlace === true && s.beneath === undefined))
    );
  if (s.step === 'place')
    return s.ship === undefined
      ? s.mission === undefined && s.eventOnShip === undefined && s.shipId === undefined
      : typeof s.ship === 'string' &&
          typeof s.mission === 'string' &&
          (s.eventOnShip === undefined || typeof s.eventOnShip === 'string') &&
          (s.shipId === undefined || typeof s.shipId === 'string') &&
          (s.becomes === undefined || (typeof s.becomes === 'string' && s.becomes !== ''));
  if (s.step === 'option')
    return (
      isIndex(s.option) &&
      typeof s.text === 'string' &&
      s.text !== '' &&
      [s.stopped, s.revealed, s.killed, s.removed].every((names) => names === undefined || isNames(names))
    );
  if (s.step === 'exchangeTop' && s.hand !== undefined) return s.card === undefined && isNames(s.hand);
  if (s.step === 'exchangeTop') return s.card === undefined || (typeof s.card === 'string' && s.card !== '');
  if (s.step === 'fromDiscard')
    return isNames(s.cards) && (s.fromDeck === undefined || isNames(s.fromDeck)) && (s.prevented === undefined || isPrevented(s.prevented));
  return isNames(s.cards);
};

// The `prevented` of a take (#2439): the card that prevented it, and the cards.
const isPrevented = (p: unknown): boolean =>
  typeof p === 'object' && p !== null && typeof (p as { by?: unknown }).by === 'string' && isNames((p as { cards?: unknown }).cards);

// A record of a "when you play" effect (#1800) is read only when it is well formed: a malformed one of a saved
// log is dropped, and its move kept.
export const isPlayEffectRecord = (record: unknown): record is PlayEffectRecord => {
  const r = record as { condition?: unknown; steps?: unknown } | null | undefined;
  return (
    !!r &&
    Array.isArray(r.steps) &&
    r.steps.every(isEffectStepRecord) &&
    (r.condition === undefined || r.condition === 'met' || r.condition === 'notMet' || r.condition === 'unchecked')
  );
};

// The record of each card of a move (#1800), null for a card with none or a malformed one.
export const moveEffects = (move: RecordMove): (PlayEffectRecord | null)[] => {
  const effects = Array.isArray(move.effects) && move.effects.length === move.cards.length ? move.effects : [];
  return move.cards.map((_, i) => (isPlayEffectRecord(effects[i]) ? effects[i]! : null));
};

export const isNestedAbilityUse = (u: unknown): u is NestedAttemptAbilityUse => {
  const x = u as Partial<NestedAttemptAbilityUse> | null;
  return !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.card === 'string' && isIndex(x.ability);
};
export const isNestedTriggerUse = (u: unknown): u is NestedTriggerUse => {
  const x = u as Partial<NestedTriggerUse> | null;
  return !!x && typeof x === 'object' && isTriggerTarget(x.target) && typeof x.card === 'string' && isPlayEffectRecord(x.effect);
};

/** A use of a `botDeck` row (#2113): the row's card title and its index among the card's `botDeck` rows. */
export interface BotDeckUse {
  title: string;
  row: number;
}

export const isBotDeckUse = (u: unknown): u is BotDeckUse => {
  const x = u as Partial<BotDeckUse> | null | undefined;
  return !!x && typeof x === 'object' && typeof x.title === 'string' && isIndex(x.row);
};

export const isTriggerTarget = (t: unknown): t is TriggerTarget => {
  const x = t as Partial<TriggerTarget> | null | undefined;
  return (
    !!x &&
    isIndex(x.entry) &&
    typeof x.source === 'string' &&
    isIndex(x.row) &&
    isIndex(x.event) &&
    (x.action === undefined || isIndex(x.action)) &&
    (x.rule === undefined || x.rule === true)
  );
};
