// The game log of the practice table (#1065): a readable record of the actions that changed the
// game, grouped by turn. It lives next to the table state and not inside it. The saved game (#976)
// holds its entries (#1400), so a reload keeps the log, and a restore brings it back. A new deal
// and a reset each start an empty log.
//
// The entries are structured data. `logEntryText` and `gameLogText` turn them into text, so the
// wording can change without a change to the stored entries. An entry holds only what the text
// needs: the display names of the cards, captured when the action ran, and never a card id that
// must be looked up later, or the order a shuffle made.
//
// Beside each entry the log keeps the table from just before its action, for undo (#1194), and an
// undone entry keeps the table its action left, for redo (#1403).
// Those snapshots are the structured record of every random result: the order a shuffle replaced
// and the faces a shuffle of the dilemma pile turned down. The text never reads them, so the UI
// never shows them. In memory they are whole tables. The page saves them as the changes between
// neighbouring tables, under a key of their own (#1401, `gameHistory.ts`), so a reload keeps undo
// and redo.

import { cardDisplayName } from '../../../lib/cardCount';
import {
  applyResolveChange,
  CardInstance,
  cardsAt,
  drawReshuffles,
  shuffledIds,
  facedDilemmaOf,
  findInstanceAnywhere,
  MoveTarget,
  moveRangeCost,
  ReorderZone,
  AttemptPhase,
  TurnSegment,
  TURN_SEGMENTS,
  ResolveNote,
  ResolveOp,
  resolvableSnapshot,
  revealSnapshotOf,
  TableAction,
  TableState,
  TableZone,
  tableReducer,
  Zone,
} from './tableReducer';
import { drawSpend, drawSpendText } from './drawSpend';
import { shipRangeOnTable } from './shipRange';
import { attemptWarningsOf } from './attemptRules';
import { drawWarningsOf, ruleNamedFirst, ruleWarningsIn, ruleWarningsOf, ruleWarningText, type RuleWarning } from './playRules';
import { branchPicksOf, faceHooksOf, revealPicksOf } from './attempt';
import { completionEffectOf, involvedSpecies } from './completionEffects';
import { printedCostOf, tableViewOf } from './tableView';
import { CostDestination, CostPlace, costPlayOf, drawCharge, moveCharge, printedCost } from '../../../lib/playCost';
import { resolveModelOf, resolveStagesOf } from '../../../lib/resolveModels';
import { PlayConditionState, PlayConditionStatus, PlayModel, playConditionOf, playModelOf, playStagesOf } from '../../../lib/playModels';
import { costPartsOf, costPickCount, OrderCost, OrderCostPart, OrderModel, orderModelOf, orderStagesOf, partNeedsPick } from '../../../lib/orderModels';
import { withinUseLimit, type UseLimit } from '../../../lib/useLimit';
import { affiliationLabel, inPlayRowOf } from './keptAffiliation';
import { chooseAffiliationOptions, chooseSkillOptions, nameCardTitles, costCandidates, costPayable, discardPileCards, destroyEventCandidates, placeShipMissionsOf, removableDilemmasOf, completedMissionSlots, namedDilemmaCopies, revealedDilemmasOf, orderCardOf, orderCardsOf, OrderCard, removeDamageCandidates, removeDamageShipsOf, shipAboardOf, unstopCandidates, fromDiscardCandidates, triggerUnstopScopeOf, scopedUnstopCandidates } from './orders';
import {
  downloadPlaceShips,
  downloadPlayCost,
  downloadTakes,
  DownloadTo,
  drawUpToCount,
  downloadMost,
  drawWanted,
  EffectStage,
  EffectStep,
  examineCount,
  examineTakeMax,
  examineTakeMin,
  examineTakes,
  discardableFromHand,
  handCount,
  stagesOf,
  stepOf,
  drawToSpendCount,
  unchosenTypeTakes,
  pairedPickFits,
  type DownloadTest,
  type UnstopStep,
} from '../../../lib/effectSteps';
import { botDeckRowsOf, botTriggerRowsFor, eventMissionIndex, preventCountOf, responseOfRow, triggerRowsFor, triggerRowsOf, type TriggerRow } from '../../../lib/triggers';
import { botPileTriggerTitles } from '../../../lib/dilemmaBot/botPiles';
import {
  aboutToFailTriggersOf,
  dilemmaPreventionOf,
  endOfTurnOffered,
  faceKillCandidatesOf,
  offerCardOf,
  offerInWindow,
  offerSkippable,
  pendingTriggersOf,
  preventableSubjectsOf,
  randomDiscardsOf,
  randomInvolvedOf,
  preventerOf,
  preventsRevealedDilemma,
  revealedPreventionOf,
  sameTriggerTarget,
  stopAboardCandidatesOf,
  triggerWindowOf,
  type TriggerOffer,
} from './triggers';
import { attemptAbilitiesOf, attemptingGroupOf, gainSkillOptionsOf, modifyStepOf, replaceOptionsOf, targetsChosenPersonnel } from './attemptAbilities';
import { changesText, gainsSkill, killsAtEndOfTurn, replaceStepOf, windowOf } from '../../../lib/attemptAbilities';
import type { AmountQuantity } from '../../../lib/modifiers/model';
import { choiceDiscardTop, isCostUse, isCountedChoice, isDownloadChoice, isPersonnelChoice } from '../../../lib/costModels/model';
import { cardHasIcon, chosenPersonnel, downloadCopyOf, exchangeCandidatesOf, exchangeMatches, personnelCandidateGroups, personnelChoiceDelta } from './personnelChoice';
import type { CostSource, CostTurnPlay, CostUse, CostUseEffect, LimitCap, LimitGrant, PendingDiscount, TurnLimitChoice } from '../../../lib/costModels/model';
import { cappedLimit, firstTurnGrantsOf, limitCapsOf, limitGrantsOf, pendingDiscountOf, turnChoicesOf } from '../../../lib/costModels/registry';
import { costFactsOf, slotQuadrantOf, turnPlayOf } from './costFacts';
import { playPasses, type PlayTest, type TurnMissionFacts } from '../../../lib/tableView';
import { missionModelsWith, type MissionSpendModel } from '../../../lib/missionModels';
import { commandsMissionTitled, slotsTitled, spendCandidatesOf, spendChoiceStep, type SpendCandidate } from './missionSpends';

// A place a card can be, with the names the text needs captured at the time of the action, so a
// later move of a ship or a mission card does not change an old entry.
export type LogPlace =
  | { kind: Zone }
  | { kind: 'missions' }
  | { kind: 'shipRow'; mission: string }
  | { kind: 'crew'; ship: string }
  | { kind: 'awayTeam'; mission: string }
  | { kind: 'underMission'; mission: string }
  | { kind: 'on'; card: string };

// A card's display name, or null for a card the player did not see: the text says "a card".
export type LogCard = string | null;

export interface LogMove {
  cards: LogCard[];
  from: LogPlace;
  to: LogPlace;
  // Only for the draw deck and the dilemma pile, the two places whose order the player sees.
  position?: 'top' | 'bottom';
  // A move of ships from one mission's ship row to another's (#1634): the range each ship used,
  // in the order of `cards`, and its printed Range less all it has used this turn, below 0 when
  // over. Absent for every other move.
  range?: LogRange[];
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
  // The card the moved card named (#1789), "Wavefront", in a save from before the name became a `nameCard` step of
  // the play's effect (#2114): it amended the move that placed the card on a mission card. Read, never written.
  named?: string;
  // The play rules the move broke (#1821), recorded while "Check uniqueness and limits" was on: "Unique:
  // Data is already in play". Absent when it broke none, and in an entry from before #1821.
  warnings?: RuleWarning[];
}

// The names of the stages a record holds (#1863), by the kind of the stage's first step (`recordStepName`).
export type EffectRecordStepName = 'draw' | 'discard' | 'bottom' | 'examine' | 'download' | 'shuffle' | 'score' | 'exchange' | 'kill' | 'choose' | 'affiliation' | 'name' | 'removeDamage' | 'unstop' | 'fromDiscard' | 'destroy' | 'remove' | 'option' | 'exchangeTop' | 'place' | 'takeDilemmas' | 'revealDilemmas' | 'attemptChange' | 'searchDilemmas' | 'overcomeToPile' | 'unchosenOnThis' | 'examineUnchosen' | 'revealHand' | 'exchangeDilemma' | 'flipMission' | 'killRandom';

// What the steps of a stage did after its first (#1863): the cards an automatic draw drew, and whether the draw
// deck was shuffled. A download is read as shuffled unless `shuffled` is false, as every download before #1863 was.
interface EffectStepTail {
  drew?: number;
  shuffled?: boolean;
  /** The cards a `discardTop` step sent from the top of the draw deck to the discard pile (#1904, Quintessence). */
  discardedTop?: number;
  /** The sums of the `changeDraw` and `changeSpend` steps that changed the attempt in progress (#2099), signed. */
  drawChange?: number;
  spendChange?: number;
  /** A `shuffle` of the dilemma pile (#2152, Temporal Delineation). */
  dilemmaPileShuffled?: true;
}

// The record of one stage of an effect (#1800, #1863), the same for a "when you play" effect and a resolving
// event: the cards it drew, the names of the cards it discarded, or the stage skipped.
export type EffectStepRecord = EffectStepTail &
  (
    // A draw: the personnel whose printed cost set it (#1739), for These Are The Voyages.
    | { step: 'draw'; count: number; personnel?: string; personnelCost?: number; botNoEffect?: true }
    // The hand revealed (#2175, Briori Sector): the names of its cards, in hand order.
    | { step: 'revealHand'; cards: string[] }
    | { step: 'discard'; cards: string[] }
    // The cards of the hand that went to the bottom of the draw deck (#1739).
    | { step: 'bottom'; count: number }
    // The examine of the top of the draw deck (#1809): the names of the cards it took into hand, and how many it
    // placed on the bottom. An examine that puts cards back on top (#2017) records how many, `top`; an older record
    // has none.
    | { step: 'examine'; taken: string[]; bottom: number; top?: number }
    // The download (#1810): the names of the cards it took. A download to a place (#1811) names where the card
    // went, "aboard Attack Ship" or "on top of the draw deck"; a play aboard the played ship is a move of its own in
    // the same entry. A copy of a commanded personnel (#1746) names that personnel, `copyOf`.
    // Kreetassa's (#2175) names the other card, which went to the discard pile, `discarded`.
    | { step: 'download'; cards: string[]; placed?: string; copyOf?: string; discarded?: string }
    // The cards of the hand a shuffle took into the draw deck first (#2148, Obrist Temporal Tactician).
    | { step: 'shuffle'; hand?: number }
    // Not Easily Avoided (#2152): the dilemma chosen and put on top of the shuffled dilemma pile; none from an empty pile.
    | { step: 'searchDilemmas'; card?: string }
    // The points a score step added (#1812), after the clamp of the score; below 0 for a loss (#2189).
    | { step: 'score'; points: number }
    // The mission a `flipMission` step turned over (#2189), and whether it shows its back now.
    | { step: 'flipMission'; mission: string; flipped: boolean }
    // An exchange (#1765): the hand's personnel and the table's; `replaced` when the table's went to the discard pile.
    | { step: 'exchange'; fromHand: string; fromTable: string; replaced?: true }
    // A recorded choice (#1837, Renewal Scroll): the skill chosen, kept on the order's card.
    | { step: 'choose'; skill: string }
    // A kept change of affiliation (#2025, Mitena Haro): the order's card and the affiliation it became, lowercased;
    // with no `affiliation`, no affiliation qualified and the card is its printed affiliation again.
    | { step: 'affiliation'; card: string; affiliation?: string }
    // A Damage card removed from a ship (#2019): the card, the ship, and where it went, the discard pile or (a
    // dilemma) the bottom of the dilemma pile. With no card, the step had no effect: no Damage card on `ship`, or,
    // with no `ship` either, the order's card was not aboard a ship.
    | { step: 'removeDamage'; card?: string; ship?: string; to?: 'discard' | 'dilemmaPile' }
    // A recorded name (#2024, Data From the City of Rateg): the card title named, kept on the order's card.
    | { step: 'name'; named: string }
    // An unstop (#2020): the names of the personnel it unstopped, none for a use that picked no one.
    | { step: 'unstop'; cards: string[] }
    // A random kill of the personnel about to face a dilemma (#2185, Empok Nor): the name of the one it killed.
    | { step: 'killRandom'; cards: string[] }
    // The cards of the discard pile a `fromDiscardToDeck` step put into the draw deck (#2015), none for a pick of 0.
    | { step: 'fromDiscard'; cards: string[]; to?: 'hand' }
    // The event a `destroyEvent` step destroyed (#2014), by name; none when no event was in play.
    | { step: 'destroy'; cards: string[] }
    // A dilemma removed from the game (#2013, Borg Nanoprobes): its name.
    | { step: 'remove'; removed: string }
    // Krim's take (#2026): the dilemma named, the copies taken from the bot's dilemma pile, and the completed mission
    // they went beneath; no `mission` when there was no completed mission or no copy.
    | { step: 'takeDilemmas'; named: string; cards: string[]; mission?: string }
    // Joachim's reveal (#2026): the cards revealed from the top of the bot's dilemma pile, and those removed from the game.
    | { step: 'revealDilemmas'; cards: string[]; removed: string[] }
    // A ship placed at a mission (#2021): the ship's name and the mission's; neither when the step had no effect.
    | { step: 'place'; ship?: string; mission?: string }
    // The option a `chooseOne` step picked (#2018, Two of Nine Transtator Drone): its place among the step's options,
    // which sets the stages after it, and its words, for the log.
    | { step: 'option'; option: number; text: string }
    // An exchange with the top of the draw deck (#2023, Seven of Nine Efficient Analyst): the hand card put on top. The
    // card taken into hand is not named, as a draw names none. With no `card`, the hand or the draw deck was empty.
    | { step: 'exchangeTop'; card?: string }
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
    // The unchosen dilemmas an `unchosenOnThis` step placed on the trigger's card (#2177), by name, none for a pick of 0.
    | { step: 'unchosenOnThis'; cards: string[] }
    // How many unchosen dilemmas an `examineUnchosen` step showed (#2177): a count, never a name, as a bot's entry gives.
    | { step: 'examineUnchosen'; count: number }
    | { step: EffectRecordStepName; skipped: true }
  );

/** The record of one stage of a "when you play" effect (#1800), the generic record of #1863. */
export type PlayEffectStepRecord = EffectStepRecord;

// What a played card's "when you play" effect did so far (#1800): whether its condition held when the first
// step ran, and its steps in order. The effect is done once every step of its model is here.
export interface PlayEffectRecord {
  condition?: PlayConditionStatus;
  steps: PlayEffectStepRecord[];
}

// What the effect of a completion did (#1757).
export interface CompletionLog {
  moves?: LogMove[];
  shuffled?: LogPlace;
  flipped?: true;
  // Cheron (#1828): the different species involved, counted at the completion, and the points it scored.
  species?: number;
  scored?: number;
  // Ba'ku Planet (#1909): the personnel the completion killed, by name, in the order picked. Its moves are kills.
  killed?: string[];
}

export interface LogRange {
  used: number;
  left: number;
}

// `segment` (#1605) is the segment of the turn after the action, as `turn` is; an entry from before
// #1605 has none and reads as play and draw.
export type LogEntry = { turn: number; segment?: TurnSegment } & (
  // A draw that reached a face-up dilemma shuffled the dilemma pile first (#1283), and `shuffled`
  // says so.
  // `cost` is the 1 counter a draw from the draw deck costs in the play and draw segment (#1606).
  | {
      kind: 'draw';
      from: 'drawDeck' | 'dilemmaPile';
      to: 'hand' | 'dilemmaHand';
      shuffled?: true;
      cost?: number;
      // The play rules a charged draw broke (#1916): Rule of Acquisition #6's "You cannot spend counters to draw cards".
      warnings?: RuleWarning[];
    }
  // One player action, so one entry, even when its cards went to more than one place (a group
  // dropped on a mission sends a ship to the ship row and a personnel to the away team). A
  // download shuffles the pile after its moves, and `shuffled` names it.
  // A play of a "when you play" effect after a correction of its charge (#1811, the Enterprise's play aboard
  // itself) records the step in `effectOf`, the play it belongs to, so the step and the second play are one
  // entry and one undo.
  | { kind: 'move'; moves: LogMove[]; shuffled?: LogPlace; effectOf?: { target: ChargeTarget; card: string; effect: PlayEffectRecord } }
  // `hooks` (#2185): the stops of the placed dilemmas' 3.g hooks the reveal applied, by the placed dilemma's name.
  | { kind: 'flip'; cards: { name: string; face: 'up' | 'down' }[]; hooks?: { by: string; cards: string[] }[] }
  | { kind: 'flipMission'; mission: string; flipped: boolean }
  | { kind: 'shuffle'; place: LogPlace }
  | { kind: 'reorder'; zone: ReorderZone }
  | { kind: 'stopped'; cards: string[]; stopped: boolean }
  | { kind: 'removedFromGame'; cards: string[]; removedFromGame: boolean }
  // A completion with its effect on the player's cards (#1757) names what the effect did: its moves, the
  // shuffle after them, and the flip of the mission. Absent for a plain completion.
  | { kind: 'missionCompleted'; mission: string; completed: boolean; effect?: CompletionLog }
  | { kind: 'nextTurn' }
  // "Draw 7" drew the opening hand (#1736), `count` cards, at no cost.
  // `grants`: the grants of the cost models to the first turn's limit (#1755, Ledos), decided at the tap
  // and kept here, so a later change to the table leaves them, and an undo of the tap takes them back.
  | { kind: 'openingHand'; count: number; grants?: LimitGrant[] }
  // The next-turn button moved the turn to another segment of the same turn (#1605).
  | { kind: 'segment'; to: TurnSegment }
  | { kind: 'score'; delta: number; score: number }
  // A mission attempt (#1163): the ship only at a space mission.
  // The draw and the spend (#1759), the mission's changes and the cards its draw step drew; an entry from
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
      drew: number;
      stacked: number;
      random?: true;
      returned?: number | string[];
      unchosen?: string[];
      redrew?: number;
      trigger?: BotDeckUse;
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
      card?: LogCard;
      draw?: true;
      from: number;
      to: number;
      source?: string;
      count?: number;
      counted?: string;
      used?: LogUsedCard;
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
  // The last step of the resolving event's text (#1739): `count` cards of the hand went to the bottom of
  // the draw deck, and the event to the discard pile.
  // A recalled event (#1764) was removed from the game instead (`removed`), here and in the three below.
  | { kind: 'resolveBottom'; event: string; count: number; removed?: true }
  // The one step of a "discard a card from hand to draw" event (#1745): `discarded` went from the hand to the
  // discard pile, `count` cards were drawn free, and the event went to the discard pile.
  | { kind: 'resolveDiscardDraw'; event: string; discarded: string; count: number; removed?: true }
  // The one step of Second Edition (#1746): a copy of `personnel` downloaded from the draw deck, the deck
  // shuffled, `count` cards drawn free (1 for an [AU] personnel), and the event to the discard pile.
  | { kind: 'resolveDownloaded'; event: string; personnel: string; count: number; removed?: true }
  | { kind: 'resolveExchanged'; event: string; fromHand: string; fromTable: string; removed?: true; replaced?: true }
  // One stage of the resolving event's resolve model (#1863), the generic entry that replaces the five above for a
  // new game: `step` is what the stage did, and `ended` that it was the last, so the event went to the discard
  // pile (or, recalled, was removed from the game: `removed`).
  | { kind: 'effectStep'; event: string; step: EffectStepRecord; ended?: true; removed?: true }
  // A spend of counters a mission's text allows (#1754, #2098): what the steps of its `spend` row did, one record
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
  | { kind: 'orderUsed'; id: string; card: string; order: number; cost?: OrderCostRecord; effect: PlayEffectRecord }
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
  // and `exchangeOvercomeDilemma` exchanges (#2170).
  // `eventUnchosen` (#2177): the instance ids of the unchosen dilemmas of a `dilemmasChosen` event, which
  // `unchosenOnThis` and `examineUnchosen` read. Ids, not names, as the `botAttempt` entry records them.
  // `unstopScope` (#2197): the ids of the personnel a trigger's `unstop` stage may pick from, read when the use was
  // taken, before its cost: the source's group (`present`) or every personnel at the event's mission (`at`).
  | {
      kind: 'triggerUsed';
      target: TriggerTarget;
      card: string;
      cost?: TriggerCostRecord;
      effect: PlayEffectRecord;
      dilemmaId?: string;
      prevented?: { op: ResolveOp; cards: string[]; instead?: 'stop' };
      eventDilemma?: string;
      eventUnchosen?: string[];
      unstopScope?: string[];
    }
  // Stages of a taken trigger that could not amend its entry, because another entry came after it (#1904): the
  // offer at `target`, its card, and the stages of this entry. Its undo takes back those stages only.
  | { kind: 'triggerEffect'; target: TriggerTarget; card: string; effect: PlayEffectRecord }
  // A trigger the player skipped (#1903, `skipTrigger` of #1904): the offer at `target` and its card's name, so the
  // skip is undone and survives a reload.
  | { kind: 'triggerSkipped'; target: TriggerTarget; card: string }
  // A Pass in a response window (#2006): the optional offers at `targets`, skipped at once, with their cards' names.
  | { kind: 'triggersPassed'; targets: TriggerTarget[]; cards: string[] }
  // An attempt ability the player used (#1835): the card's id and name, the ability's index, the name of the card it
  // changed and the change, for the rest of the attempt, and whether it set up the kill at the end of the turn, which
  // the delayed trigger rows read (`afterAbility`). A use in the `facingDilemma` window (#1956) also records the faced
  // dilemma, its id and its name: its change lasts until the end of that dilemma. A `gainSkill` use (#1958) records
  // the skill the target gained.
  | {
      kind: 'attemptAbilityUsed';
      id: string;
      card: string;
      ability: number;
      target: string;
      changes: Partial<Record<AmountQuantity, number>>;
      skill?: string;
      killAtEndOfTurn?: true;
      dilemmaId?: string;
      dilemma?: string;
      // What the row's cost did (#1957), as an order's.
      cost?: OrderCostRecord;
      // A `replace` use (#2085): the card from the discard pile that took the target's place, by name.
      replacement?: string;
    }
);

// The fields of a `dilemmaResolved` entry, and of its continuation (#2069).
interface DilemmaResolvedFields extends DilemmaResolveParts {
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
}

/** One use of an attempt ability (#1835): an `attemptAbilityUsed` entry, or a use nested in a dilemma's entry (#2069). */
export type AttemptAbilityUse = Omit<Extract<LogEntry, { kind: 'attemptAbilityUsed' }>, 'kind' | 'turn' | 'segment'>;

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
type NestedAttemptAbilityUse = AttemptAbilityUse & NestedAt;
/** A trigger use nested in a dilemma's entry (#2076): a `triggerUsed` entry less its kind, turn and segment. */
export type TriggerUse = Omit<Extract<LogEntry, { kind: 'triggerUsed' }>, 'kind' | 'turn' | 'segment'>;
type NestedTriggerUse = TriggerUse & NestedAt;

// One trigger offer of the log (#1903), addressed as `ChargeTarget` addresses a play: the index of the action's
// entry, the instance id of the source card (`botDeck` for the bot's deck), the row among its title's rows, and the
// event among the entry's events.
// `action` (#2076): for an offer of a dilemma's pending action (`aboutToTriggersOf`), which has no entry of its own, the
// action's index in the dilemma's list; `entry` is then the dilemma's entry in progress, or the flip that revealed it.
// `rule` (#2188): the row is a rule of the table's (`RULE_TRIGGER_ROWS`), and `source` the card it acts on, such as the
// damaged ship, so its offer is never one of that card's own rows.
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
  // The source was killed (#1835).
  killed?: true;
  stopped?: true;
  discarded?: string[];
  // The cards sent from the top of the draw deck to the discard pile, top first (#2083), by a `discardTop` cost or a
  // `discardSelf` cost with `topOfDeck` (#2152, Surprise Snag).
  discardedTop?: string[];
  // An interrupt played from the hand by its use (#2083): to the discard pile, or removed from the game.
  played?: 'discarded' | 'removed';
  // The personnel a `stopPersonnelAboard` cost stopped (#2153).
  stoppedPersonnel?: string[];
  // The source a `revealSelf` cost showed from the hand, where it stays (#2175, U.S.S. Oberth).
  revealed?: string;
  // The personnel a `randomInvolvedToDeckBottom` use placed on the bottom of the draw deck (#2196, Archer IV).
  bottomOfDeck?: string[];
  // The source a `removeSelf` cost removed from the game (#2197, Fel Hands-on).
  removed?: true;
}

// What the cost of an order did (#1866): the names of the cards it discarded, stopped, or placed on the bottom
// of the draw deck.
export interface OrderCostRecord {
  discarded?: string[];
  stopped?: string[];
  placed?: string[];
  // The cards of the discard pile (#1837, Renewal Scroll) or the hand (#1957) placed on the ability's own card.
  placedOnThis?: string[];
  // The ability's own card, destroyed (#2013, Borg Nanoprobes).
  destroyed?: string[];
  // The cards a `discardTop` part sent from the top of the draw deck to the discard pile, top first (#2012).
  discardedTop?: string[];
  // The points a `losePoints` part took off the score (#2020), after the clamp at 0: 3 for "Lose 5 points" at a score of 3.
  lostPoints?: number;
  // The ability's own card, returned to hand (#2021), and the instance id of the ship it was aboard, for the
  // `placeShip` step after it; no `aboard` when it was not aboard a ship.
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
export interface LogUsedCard {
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

// Several table actions that are one player action (#1065): a group drag, a selection's Discard,
// Flip or Download. They apply through `tableReducer` in order, the same as one dispatch each, and
// make one entry. `unseen` says the player did not see the cards' faces: a drag that showed the
// card back (#814).
// `undo` (#1194) takes back the player action of the last log entry, and makes no entry of its own.
// `redo` (#1403) does again the last action that undo took back.
export type GameAction =
  | TableAction
  | { type: 'batch'; actions: TableAction[]; unseen?: boolean }
  | { type: 'undo' }
  | { type: 'redo' }
  // A correction of a charge, and a change of the turn's limit of counters (#1607). They read the
  // log, so `gameReducer` handles them and `tableReducer` never sees them.
  // `source` names the model whose choice sets the cost (#1654), and `count` the count of its counted
  // choice (#1695).
  // `named`: the dilemma title a `nameDilemma` choice names (#1761).
  | { type: 'correctCharge'; target: ChargeTarget; cost: number; source?: string; count?: number; named?: string }
  // `source` and `target` name the model whose choice changes the limit and its play's charge (#1655).
  | { type: 'adjustCounterLimit'; delta: number; source?: string; target?: ChargeTarget }
  // A dismiss of the pending discount the play at `target` made (#1656), a log entry like a correction.
  | { type: 'dismissDiscount'; target: ChargeTarget }
  // A choice of personnel of the play at `target` (#1712), Common Purpose's: stop the chosen personnel
  // and raise the turn's limit by their different affiliations, in one entry that one undo takes back.
  | { type: 'choosePersonnel'; ids: string[]; source: string; target: ChargeTarget }
  | { type: 'downloadForCharge'; ids: string[]; source: string; target: ChargeTarget; order?: string[] }
  // A use of the card `id` on the table for the play at `target` (#1713), Delivery Boy's: the cost change
  // and the card's own part, a destroy or a stop, in one entry that one undo takes back.
  | { type: 'useCard'; target: ChargeTarget; id: string }
  // A `discardTop` choice of the play at `target` (#1744), Type III Galor's: the top cards of the draw deck
  // go to the discard pile and the cost changes, in one entry that one undo takes back.
  | { type: 'discardForCharge'; target: ChargeTarget; source: string }
  // A Cancel of the resolving event (#1728): it goes back to the end of the hand (a recalled event, #1764,
  // to the discard pile), and its play's charge is refunded, in one entry that one undo takes back.
  | { type: 'cancelResolving' }
  // The next stage of the effect being resolved (#1863): the resolving event's resolve model, or with nothing
  // resolving the pending "when you play" effect. One action for every stage, which carries the stage's input:
  // `count` for a draw of up to N, `personnelId` for a draw of a personnel's cost or a copy to download, `ids`
  // for cards of the hand (in order for the bottom) or of the draw deck to download, `take` and `bottom` for an
  // examine, `shipId` for a download aboard a ship, `handId` and `tableId` for an exchange; `order` for a stage
  // that shuffles the draw deck and `ruleWarnings` for a play aboard a ship, which `withShuffleOrders` fills.
  // Each stage is one entry that one undo takes back, or amends the play's own entry.
  | ({ type: 'effectStep' } & EffectStepInput)
  // Skip and Done of the pending "when you play" effect: every stage left is recorded as skipped.
  | { type: 'effectSkip' }
  // An order of the card `id` on the table (#1866), its `order`-th: the cost, with `ids` the cards its pick took,
  // and one `orderUsed` entry, whose steps then run as the pending order's stages.
  // `ids` is the pick of a cost's one part that takes a pick; `picks`, one pick per such part in part order (#2012).
  // `option` is the option the player chose of a part with options (#2016), by index.
  | { type: 'useOrder'; id: string; order: number; ids?: string[]; picks?: string[][]; option?: number }
  // A take of the trigger offer at `target` (#1904): its use cost, with `ids` the cards of the hand a discard takes,
  // then the stages that need no input, in one `triggerUsed` entry; a stage that needs input is then the pending
  // trigger's, which `effectStep` and `effectSkip` drive.
  // `picks` (#2077): the kept roll with the roll of an "if you cannot" branch that a prevent reaches, which the page
  // rolls before the dispatch (`withShuffleOrders`, `branchPicksOf`); the prevent writes it to the snapshot.
  // `subject` (#2082): the personnel a `preventsOne` prevent is for, which may be left out when only one can be.
  // `subjects` (#2083): the personnel a `preventsUpTo` prevent is for, left out when they are no more than its count.
  // `ids` of a `discardRandomFromHand` cost: the card the page rolled (`withShuffleOrders`).
  // `option` is the option of a `discardFromHandChoice` use cost (#2152); `order` the order of a dilemma-pile shuffle
  // the use runs at once (#2152, Temporal Delineation), which `withShuffleOrders` chooses.
  | { type: 'useTrigger'; target: TriggerTarget; ids?: string[]; picks?: string[][]; subject?: string; subjects?: string[]; option?: number; order?: string[] }
  // A skip of the trigger offer at `target` (#1904): one `triggerSkipped` entry, undone like any other.
  | { type: 'skipTrigger'; target: TriggerTarget }
  // A Pass in the response window (#2006): every optional offer that stands is skipped, in one `triggersPassed` entry.
  | { type: 'passTriggers' }
  // A use of the attempt ability `index` of the card `id` (#1835): its change for the rest of the attempt on
  // `Attempt.timed`, in one `attemptAbilityUsed` entry, which also sets up its delayed kill. `targetId` names the
  // offer's target (#1956): a row that changes a chosen personnel is offered once per personnel and needs it.
  // `ids` is the pick of the row's cost (#1957), and `option` its option (#2016), as `useOrder`'s. `replacementId` is
  // the pick of a `replace` row (#2085), a card of the discard pile among `replaceOptionsOf`.
  | { type: 'useAttemptAbility'; id: string; index: number; targetId?: string; skill?: string; ids?: string[]; picks?: string[][]; option?: number; replacementId?: string }
  // A spend of counters a mission allows (#1754, #2098), one entry that one undo takes back: the steps of the
  // `spend` row of the mission at `slot`, `ids` the card a download of it picks, and `order` the shuffle of the
  // draw deck, which `withShuffleOrders` chooses.
  | { type: 'missionSpend'; slot: number; ids?: string[]; order?: string[] }
  // A restore of the saved game (#1400) that brings its log back too, and its undo and redo
  // histories (#1401).
  | { type: 'restore'; state: TableState; log?: LogEntry[]; undo?: TableState[]; redo?: RedoStep[] };

export interface GameState {
  table: TableState;
  log: LogEntry[];
  // The table from just before the action of each of the last entries of `log`, in the same order.
  // A restored log (#1400) has no snapshots, so `undo` can be shorter than `log`: its last snapshot
  // belongs to the last entry, and undo goes back to it.
  undo: TableState[];
  // The steps undo took back, the last undone last: each its entry and the table its action left.
  // Redo puts that table back, and never runs the action again, so a redone shuffle keeps its order.
  redo: RedoStep[];
}

export interface RedoStep {
  entry: LogEntry;
  table: TableState;
}

// The draw and the spend an attempt started with (#1759), and the cards a draw step drew into the hand.
// `downloadId`: the card a download step took as the attempt began (#1828), which is no draw.
const attemptStartFields = (
  before: TableState,
  after: TableState,
  downloadId?: string
): { draw?: number; spend?: number; drewCards?: number; downloaded?: string } => {
  const downloaded = downloadId ? before.drawDeck.find((c) => c.id === downloadId) : undefined;
  const got = downloaded && after.hand.some((c) => c.id === downloadId) ? downloaded : undefined;
  const drewCards = after.hand.length - before.hand.length - (got ? 1 : 0);
  return {
    ...(after.attempt ? { draw: after.attempt.draw, spend: after.attempt.spend } : {}),
    ...(drewCards > 0 ? { drewCards } : {}),
    ...(got ? { downloaded: cardDisplayName(got.card) } : {}),
  };
};

// "12 personnel − 3 = draw/spend 9", then the mission's changes and its free draw (#1759). An entry
// from before #1759 has no draw and spend, and reads as N.
const attemptNumbersText = (entry: {
  personnel: number;
  subtract: number;
  draw?: number;
  spend?: number;
  changes?: string[];
  drewCards?: number;
  downloaded?: string;
}): string => {
  const n = drawSpend(entry.personnel, entry.subtract);
  const draw = typeof entry.draw === 'number' ? entry.draw : n;
  const spend = typeof entry.spend === 'number' ? entry.spend : n;
  const notes = [
    ...(Array.isArray(entry.changes) ? entry.changes : []),
    ...(typeof entry.drewCards === 'number' && entry.drewCards > 0
      ? [`drew ${entry.drewCards} ${entry.drewCards === 1 ? 'card' : 'cards'}`]
      : []),
    ...(typeof entry.downloaded === 'string' ? [`downloaded ${entry.downloaded}, shuffled the draw deck`] : []),
  ];
  return `${entry.personnel} personnel − ${entry.subtract} = ${drawSpendText(draw, spend)}${notes.length ? ` (${notes.join('; ')})` : ''}`;
};

const missionName = (state: TableState, index: number): string => {
  const mission = state.missions[index]?.mission;
  return mission ? cardDisplayName(mission.card) : `Mission ${index + 1}`;
};

// Where a resolved dilemma went (#1599), for the log, from the target of its move.
function wentText(state: TableState, to: MoveTarget, position?: 'top' | 'bottom'): string {
  if (to === 'core') return 'goes to your core';
  if (to === 'dilemmaPile') return position === 'top' ? 'goes on top of the dilemma pile' : 'returns to the dilemma pile';
  if (typeof to === 'object' && to.zone === 'missionPile') {
    const mission = state.missions[to.missionIndex]?.mission;
    return `goes under ${mission ? cardDisplayName(mission.card) : 'the mission'}`;
  }
  if (typeof to === 'object' && to.zone === 'on') return `is placed on ${cardName(state, to.targetId)}`;
  return 'leaves the stack';
}

const cardName = (state: TableState, id: string): string => {
  const found = findInstanceAnywhere(state, id);
  return found ? cardDisplayName(found.instance.card) : 'a card';
};

// The place of a card or a move target, read from the table before the action.
export function logPlace(state: TableState, zone: TableZone): LogPlace {
  if (zone === 'missions') return { kind: 'missions' };
  if (typeof zone === 'string') return { kind: zone };
  switch (zone.zone) {
    case 'shipRow':
      return { kind: 'shipRow', mission: missionName(state, zone.missionIndex) };
    case 'crew':
      return { kind: 'crew', ship: cardName(state, zone.shipId) };
    case 'missionPile':
      return { kind: zone.pile, mission: missionName(state, zone.missionIndex) };
    case 'on':
      return { kind: 'on', card: cardName(state, zone.targetId) };
  }
}

// A key per place, to tell a drop back in the card's own place, and to group moves.
const tableZoneKey = (zone: TableZone): string => {
  if (typeof zone === 'string') return zone;
  switch (zone.zone) {
    case 'shipRow':
      return `shipRow-${zone.missionIndex}`;
    case 'crew':
      return `crew-${zone.shipId}`;
    case 'missionPile':
      return `missionPile-${zone.missionIndex}-${zone.pile}`;
    case 'on':
      return `on-${zone.targetId}`;
  }
};

const placeKey = (place: LogPlace): string => JSON.stringify(place);

const ORDERED_PLACES: ReadonlySet<MoveTarget> = new Set<MoveTarget>(['drawDeck', 'dilemmaPile']);

// The moves of one player action, with every move that changed nothing left out: a refused move,
// and a drop back in the card's own place (which only reorders an unordered zone).
// `removed` names the cards the same action removed from the game (#1730), each in a group of its own.
function moveEntry(
  before: TableState,
  moves: Extract<TableAction, { type: 'move' }>[],
  unseen: boolean,
  removed: ReadonlySet<string> = new Set()
): LogMove[] {
  const groups: LogMove[] = [];
  let state = before;
  for (const move of moves) {
    const found = findInstanceAnywhere(state, move.id);
    const next = tableReducer(state, move);
    if (found && next !== state && tableZoneKey(found.zone) !== tableZoneKey(move.to)) {
      const from = logPlace(state, found.zone);
      const to = logPlace(state, move.to);
      const position = ORDERED_PLACES.has(move.to) ? move.position ?? 'bottom' : undefined;
      const card = unseen ? null : cardDisplayName(found.instance.card);
      const used = moveRangeCost(state, found.zone, move.to, found.instance, !!move.cardText);
      // The Range is the ship's on the table after the move (#1635), as its card shows it.
      const range =
        used === undefined
          ? undefined
          : { used, left: shipRangeOnTable(next, found.instance, !!move.cardText) - (next.rangeUsed?.[move.id] ?? 0) };
      const cost = typeof move.cost === 'number' ? move.cost : null;
      const source = cost !== null && move.costSource ? move.costSource : null;
      const landed = cost !== null ? findInstanceAnywhere(next, move.id) : null;
      const play =
        cost !== null
          ? turnPlayOf(found.instance.card, landed ? slotQuadrantOf(next, costDestination(next, landed.zone).missionIndex) : undefined)
          : null;
      const uses = cost !== null && move.costUses?.length ? move.costUses : null;
      const removedFromGame = removed.has(move.id);
      const warnings = move.ruleWarnings?.length ? move.ruleWarnings : null;
      const group = groups.find(
        (g) =>
          placeKey(g.from) === placeKey(from) &&
          placeKey(g.to) === placeKey(to) &&
          g.position === position &&
          !!g.removedFromGame === removedFromGame
      );
      if (group) {
        if (cost !== null || group.costs) group.costs = [...(group.costs ?? group.cards.map(() => null)), cost];
        if (source || group.sources) group.sources = [...(group.sources ?? group.cards.map(() => null)), source];
        if (play || group.plays) group.plays = [...(group.plays ?? group.cards.map(() => null)), play];
        if (uses || group.uses) group.uses = [...(group.uses ?? group.cards.map(() => null)), uses];
        group.cards.push(card);
        if (range) group.range = [...(group.range ?? []), range];
        if (warnings) group.warnings = [...(group.warnings ?? []), ...warnings];
      } else
        groups.push({
          cards: [card],
          from,
          to,
          ...(position ? { position } : {}),
          ...(range ? { range: [range] } : {}),
          ...(cost !== null ? { costs: [cost] } : {}),
          ...(source ? { sources: [source] } : {}),
          ...(play ? { plays: [play] } : {}),
          ...(uses ? { uses: [uses] } : {}),
          ...(removedFromGame ? { removedFromGame: true as const } : {}),
          ...(warnings ? { warnings: [...warnings] } : {}),
        });
    }
    state = next;
  }
  // A 'top' drop dispatches its group in reverse (#677), so the cards read in the group's order.
  return groups.map((g) =>
    g.position === 'top'
      ? {
          ...g,
          cards: [...g.cards].reverse(),
          ...(g.costs ? { costs: [...g.costs].reverse() } : {}),
          ...(g.sources ? { sources: [...g.sources].reverse() } : {}),
          ...(g.plays ? { plays: [...g.plays].reverse() } : {}),
          ...(g.uses ? { uses: [...g.uses].reverse() } : {}),
        }
      : g
  );
}

function flipEntry(before: TableState, flips: Extract<TableAction, { type: 'flip' }>[]) {
  const cards: { name: string; face: 'up' | 'down' }[] = [];
  let state = before;
  for (const flip of flips) {
    const next = tableReducer(state, flip);
    const found = next !== state ? findInstanceAnywhere(next, flip.id) : null;
    if (found) cards.push({ name: cardDisplayName(found.instance.card), face: found.instance.face });
    state = next;
  }
  return cards;
}

type EntryBody = LogEntry extends infer E ? (E extends LogEntry ? Omit<E, 'turn' | 'segment'> : never) : never;

function singleEntry(before: TableState, action: TableAction, after: TableState): EntryBody | null {
  switch (action.type) {
    case 'drawCard':
      if (after === before) return null;
      return {
        kind: 'draw',
        from: action.from as 'drawDeck' | 'dilemmaPile',
        to: action.to as 'hand' | 'dilemmaHand',
        ...(drawReshuffles(before, action) ? { shuffled: true as const } : {}),
        ...(typeof action.cost === 'number' ? { cost: action.cost } : {}),
        ...(action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
      };
    case 'move': {
      const moves = moveEntry(before, [action], false);
      return moves.length ? { kind: 'move', moves } : null;
    }
    case 'selectAgain':
    case 'replacePick': {
      if (after === before) return null;
      const dilemma = cardName(before, before.attempt!.revealSnapshot!.dilemmaId);
      const card = cardName(before, action.type === 'selectAgain' ? action.eventId : action.cardId);
      return action.type === 'selectAgain'
        ? { kind: 'selectedAgain', card, dilemma }
        : { kind: 'pickReplaced', card, dilemma, from: cardName(before, action.from), to: cardName(before, action.to) };
    }
    case 'flip': {
      const cards = flipEntry(before, [action]);
      const hooks = (after.attempt?.revealSnapshot?.dilemmaId === action.id ? after.attempt.revealSnapshot.hooks : undefined) ?? [];
      return cards.length ? { kind: 'flip', cards, ...(hooks.length ? { hooks: hooks.map((h) => ({ by: h.by, cards: h.ids.map((id) => cardName(before, id)) })) } : {}) } : null;
    }
    case 'flipMission': {
      if (after === before) return null;
      const index = after.missions.findIndex((slot) => slot.mission?.id === action.id);
      return { kind: 'flipMission', mission: missionName(before, index), flipped: !!after.missions[index].mission!.flipped };
    }
    case 'shuffle':
      if (cardsAt(before, action.location).length < 2) return null;
      return { kind: 'shuffle', place: logPlace(before, action.location) };
    case 'reorder':
      return after === before ? null : { kind: 'reorder', zone: action.zone };
    case 'setStopped': {
      const cards = action.ids
        .map((id) => findInstanceAnywhere(before, id))
        .filter((found) => found && !!found.instance.stopped !== action.stopped)
        .map((found) => cardDisplayName(found!.instance.card));
      return cards.length ? { kind: 'stopped', cards, stopped: action.stopped } : null;
    }
    case 'setRemovedFromGame': {
      const cards = action.ids
        .map((id) => findInstanceAnywhere(before, id))
        .filter((found) => found && !!found.instance.removedFromGame !== action.removedFromGame)
        .map((found) => cardDisplayName(found!.instance.card));
      return cards.length ? { kind: 'removedFromGame', cards, removedFromGame: action.removedFromGame } : null;
    }
    case 'setMissionCompleted': {
      const slot = before.missions[action.missionIndex];
      if (!slot?.mission || !!slot.completed === action.completed) return null;
      const entry = { kind: 'missionCompleted' as const, mission: missionName(before, action.missionIndex), completed: action.completed };
      // A completion whose effect checks the species involved (#1828, Cheron) records the count, Skip too.
      const scoring = action.completed ? completionEffectOf(before, action.missionIndex) : undefined;
      return scoring?.kind === 'score' && scoring.condition?.kind === 'species'
        ? { ...entry, effect: { species: involvedSpecies(before, action.missionIndex).length } }
        : entry;
    }
    case 'startAttempt':
      if (after === before) return null;
      return {
        kind: 'attemptStarted',
        mission: missionName(before, action.missionIndex),
        ...(action.shipId ? { ship: cardName(before, action.shipId) } : {}),
        personnel: action.personnel,
        subtract: action.subtract,
        ...attemptStartFields(before, after, action.downloadId),
        ...(action.changes?.length ? { changes: [...action.changes] } : {}),
        ...(action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
        ...(action.botSpend !== undefined && action.botSplit ? { bot: true as const } : {}),
      };
    case 'botDrawDilemmas': {
      if (after === before || !before.attempt) return null;
      const stacked = new Set(after.dilemmaStack.map((c) => c.id));
      const unchosen = action.drawn.filter((id) => !stacked.has(id));
      const returned = unchosen.length;
      return {
        kind: 'botDrew',
        mission: missionName(before, before.attempt.missionIndex),
        draw: before.attempt.draw,
        spend: before.attempt.spend,
        drew: action.drawn.length,
        stacked: stacked.size,
        ...(action.random ? { random: true as const } : {}),
        ...(returned ? { returned, unchosen } : {}),
        ...(action.redrawn ? { redrew: action.redrawn.length } : {}),
      };
    }
    case 'endAttempt':
      if (after === before || !before.attempt) return null;
      // The dilemmas go under the mission face up, so the log names each one, a face-down one too.
      const moved = before.dilemmaStack.map((c) => cardDisplayName(c.card));
      const failed = !before.missions[before.attempt.missionIndex]?.completed;
      const involved = failed ? (after.missions[before.attempt.missionIndex]?.involved ?? []).flatMap((id) => {
        const found = findInstanceAnywhere(after, id);
        return found ? [{ id, name: cardDisplayName(found.instance.card) }] : [];
      }) : [];
      return {
        kind: 'attemptEnded',
        mission: missionName(before, before.attempt.missionIndex),
        ...(moved.length ? { moved } : {}),
        ...(failed
          ? {
              failed: true as const,
              involved: involved.map((c) => c.name),
              involvedIds: involved.map((c) => c.id),
              // Less those a prevent of the pending stop took out (#2196).
              stopped: involved.filter((c) => !before.attempt!.failing?.notStopped?.includes(c.id)).map((c) => c.name),
            }
          : {}),
      };
    case 'failAttempt':
      return after === before || !before.attempt ? null : { kind: 'attemptFailing', mission: missionName(before, before.attempt.missionIndex) };
    case 'setAttemptPhase': {
      if (after === before || !before.attempt) return null;
      const unchosen = action.phase === 'face' ? before.dilemmaHand : [];
      const returned = unchosen.map((c) => cardDisplayName(c.card));
      return {
        kind: 'attemptPhase',
        mission: missionName(before, before.attempt.missionIndex),
        phase: action.phase,
        ...(returned.length ? { returned, unchosen: unchosen.map((c) => c.id) } : {}),
      };
    }
    case 'botAttempt': {
      if (after === before) return null;
      const stacked = new Set(after.dilemmaStack.map((c) => c.id));
      const unchosen = action.drawn.filter((id) => !stacked.has(id));
      const returned = unchosen.length;
      return {
        kind: 'botAttempt',
        mission: missionName(before, action.missionIndex),
        ...(action.shipId ? { ship: cardName(before, action.shipId) } : {}),
        personnel: action.personnel,
        subtract: action.subtract,
        ...attemptStartFields(before, after, action.downloadId),
        ...(action.changes?.length ? { changes: [...action.changes] } : {}),
        drew: action.drawn.length,
        stacked: stacked.size,
        ...(action.random ? { random: true as const } : {}),
        ...(returned ? { returned, unchosen } : {}),
        ...(action.redrawn ? { redrew: action.redrawn.length } : {}),
        ...(action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
      };
    }
    case 'resolveDilemma': {
      if (after === before || !resolvableSnapshot(before, action.dilemmaId)) return null;
      // Only the cards the table changed: a card that left the row first is skipped, and named nowhere.
      const ops: { op: ResolveOp; cards: string[] }[] = [];
      let state = before;
      for (const { op, ids } of action.changes) {
        const cards: string[] = [];
        for (const id of ids) {
          const next = applyResolveChange(state, op, id);
          if (next !== state) cards.push(cardName(state, id));
          state = next;
        }
        if (cards.length) ops.push({ op, cards });
      }
      const steps = action.steps;
      const names = (ids: string[]) => ids.map((id) => cardName(before, id));
      // As the preview, a select of personnel already selected adds no step.
      const seen = new Set<string>();
      const selects = (steps?.selects ?? []).filter((ids) => {
        const fresh = !ids.length || ids.some((id) => !seen.has(id));
        ids.forEach((id) => seen.add(id));
        return fresh;
      });
      // A dispatch that leaves the dilemma unresolved (#2069) records its progress, and none of the end fields: the
      // reducer applies the overcome, the modifiers and the move only with the last action.
      const snapshot = after.attempt?.revealSnapshot;
      const done = !!snapshot?.resolved;
      return {
        kind: 'dilemmaResolved',
        dilemma: action.dilemma,
        dilemmaId: action.dilemmaId,
        ...(!done ? { progress: { applied: snapshot?.applied?.length ?? 0, total: action.total ?? 0 } } : {}),
        ...(action.chosen?.length ? { chosen: names(action.chosen) } : {}),
        ...(selects.length ? { selected: selects.map(names) } : {}),
        ...(steps?.checks.length
          ? {
              checks: steps.checks.map((c) => ({
                text: c.text,
                met: names(c.met),
                ...(c.subject ? { subject: c.subject } : {}),
                ...(c.subject && c.met.length && c.met.length === c.ids.length ? { all: true as const } : {}),
              })),
            }
          : {}),
        ops,
        ...(action.notes?.length ? { notes: action.notes } : {}),
        // The modifiers ride on the dilemma's first dispatch (#2070), which may leave it unresolved.
        ...(action.modifiersClause ? { modifiers: action.modifiersClause } : {}),
        ...(() => {
          if (!done) return {};
          const went = action.move && !after.dilemmaStack.some((c) => c.id === action.dilemmaId) ? wentText(before, action.move.to, action.move.position) : null;
          const added = action.fetchedId && after.dilemmaStack[0]?.id === action.fetchedId ? cardName(after, action.fetchedId) : null;
          const restReturned = (action.restToPile ?? []).filter((id) => after.dilemmaPile.some((c) => c.id === id)).length;
          const restUnder = action.overcome ? (action.restUnder ?? []).filter((id) => !after.dilemmaStack.some((c) => c.id === id)).length : 0;
          return {
            ...(went ? { went } : {}),
            ...(added ? { added } : {}),
            ...(restReturned ? { restReturned } : {}),
            ...(action.overcome ? { overcome: action.overcome } : {}),
            ...(restUnder ? { restUnder } : {}),
            ...(action.prevented ? { prevented: action.prevented } : {}),
            ...(action.returned ? { returned: action.returned } : {}),
            ...(went && action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
          };
        })(),
      };
    }
    // The turn waits while an event resolves (#1727): a held button makes no entry.
    case 'nextTurn':
      return after === before ? null : { kind: 'nextTurn' };
    case 'drawOpeningHand': {
      if (after === before) return null;
      const grants = firstTurnGrantsOf(costFactsOf(before, []));
      return { kind: 'openingHand', count: after.hand.length - before.hand.length, ...(grants.length ? { grants } : {}) };
    }
    case 'advanceSegment':
      if (after === before) return null;
      return after.turn !== before.turn ? { kind: 'nextTurn' } : { kind: 'segment', to: after.segment };
    case 'adjustScore':
      if (after.score === before.score) return null;
      return { kind: 'score', delta: after.score - before.score, score: after.score };
    default:
      return null;
  }
}

// A batch that completes a mission and then applies its effect (#1757): its first action marks a mission
// complete, and more follow. Null for every other batch.
const completionOf = (actions: TableAction[]): Extract<TableAction, { type: 'setMissionCompleted' }> | null => {
  const first = actions[0];
  return actions.length > 1 && first?.type === 'setMissionCompleted' && first.completed ? first : null;
};

// The entry of a completion and its effect (#1757): the `missionCompleted` entry, with what the effect did
// once the completion applied. An effect that changed nothing leaves the plain entry.
function completionEntry(
  before: TableState,
  completion: Extract<TableAction, { type: 'setMissionCompleted' }>,
  rest: TableAction[],
  after: TableState
): EntryBody | null {
  const done = tableReducer(before, completion);
  const plain = singleEntry(before, completion, done);
  if (!plain || plain.kind !== 'missionCompleted') return plain;
  const moves = rest.filter((a): a is Extract<TableAction, { type: 'move' }> => a.type === 'move');
  const logMoves = moves.length ? moveEntry(done, moves, false) : [];
  const afterMoves = moves.reduce(tableReducer, done);
  const shuffle = rest.find((a): a is Extract<TableAction, { type: 'shuffle' }> => a.type === 'shuffle');
  const shuffled = shuffle && cardsAt(afterMoves, shuffle.location).length >= 2 ? logPlace(afterMoves, shuffle.location) : undefined;
  const flip = rest.find((a): a is Extract<TableAction, { type: 'flipMission' }> => a.type === 'flipMission');
  const flipped = flip ? !!after.missions[completion.missionIndex]?.mission?.flipped : false;
  const scored = after.score - done.score;
  const killed = completionEffectOf(before, completion.missionIndex)?.kind === 'kill' ? logMoves.flatMap((m) => m.cards).filter((c): c is string => typeof c === 'string') : [];
  const effect: CompletionLog = {
    ...plain.effect,
    ...(logMoves.length ? { moves: logMoves } : {}),
    ...(shuffled ? { shuffled } : {}),
    ...(flipped ? { flipped: true as const } : {}),
    ...(scored > 0 ? { scored } : {}),
    ...(killed.length ? { killed } : {}),
  };
  return Object.keys(effect).length ? { ...plain, effect } : plain;
}

// The entry one player action makes, or null when it changed nothing the log records. `after` is
// the table once every action of the batch applied. The entry belongs to the turn after the
// action, so the entry of `nextTurn` heads the group of the new turn.
export function logEntryFor(
  before: TableState,
  action: Exclude<GameAction, { type: 'undo' } | { type: 'redo' } | { type: 'correctCharge' } | { type: 'adjustCounterLimit' } | { type: 'dismissDiscount' } | { type: 'choosePersonnel' } | { type: 'downloadForCharge' } | { type: 'useCard' } | { type: 'discardForCharge' } | { type: 'cancelResolving' } | { type: 'missionSpend' } | { type: 'effectStep' } | { type: 'effectSkip' } | { type: 'useOrder' } | { type: 'useTrigger' } | { type: 'skipTrigger' } | { type: 'passTriggers' } | { type: 'useAttemptAbility' }>,
  after: TableState,
): LogEntry | null {
  let body: EntryBody | null;
  const completion = action.type === 'batch' ? completionOf(action.actions) : null;
  if (completion) {
    body = completionEntry(before, completion, action.type === 'batch' ? action.actions.slice(1) : [], after);
  } else if (action.type === 'batch') {
    const moves = action.actions.filter((a): a is Extract<TableAction, { type: 'move' }> => a.type === 'move');
    const flips = action.actions.filter((a): a is Extract<TableAction, { type: 'flip' }> => a.type === 'flip');
    if (moves.length) {
      // A `setRemovedFromGame` after the moves marks the cards it removes on their move (#1730).
      const removed = new Set(
        action.actions.flatMap((a) => (a.type === 'setRemovedFromGame' && a.removedFromGame ? a.ids : []))
      );
      const logMoves = moveEntry(before, moves, !!action.unseen, removed);
      // The shuffle of a download runs after its moves, so it shuffles what the moves left.
      const afterMoves = moves.reduce(tableReducer, before);
      const shuffle = action.actions.find((a): a is Extract<TableAction, { type: 'shuffle' }> => a.type === 'shuffle');
      const shuffled =
        shuffle && cardsAt(afterMoves, shuffle.location).length >= 2 ? logPlace(afterMoves, shuffle.location) : undefined;
      body = logMoves.length || shuffled ? { kind: 'move', moves: logMoves, ...(shuffled ? { shuffled } : {}) } : null;
    } else if (flips.length) {
      const cards = flipEntry(before, flips);
      body = cards.length ? { kind: 'flip', cards } : null;
    } else if (action.actions.length === 1) {
      body = singleEntry(before, action.actions[0], after);
    } else {
      body = null;
    }
  } else {
    body = singleEntry(before, action, after);
  }
  return body ? ({ ...body, turn: after.turn, segment: after.segment } as LogEntry) : null;
}

// Resolved → Remove from game of the resolving event (#1730): the move Resolved → Discard makes, then the
// discard pile's Remove from game, in one batch and one entry. The order matters: a move out of the
// discard pile clears the flag, so the flag goes on after the card is there.
export const resolvedRemoveFromGameAction = (id: string): GameAction => ({
  type: 'batch',
  actions: [
    { type: 'move', id, to: 'discard' },
    { type: 'setRemovedFromGame', ids: [id], removedFromGame: true },
  ],
});

export const initialGameState = (table: TableState): GameState => ({ table, log: [], undo: [], redo: [] });

// The page's reducer: the table, through `tableReducer`, and the log beside it. The log is built
// here, in the reducer, and not in an effect: StrictMode runs a reducer twice, and an append in an
// effect or a handler would log twice. An action that changes nothing returns the same state.
// Each entry keeps the table from before its action, and `undo` goes back to it and drops the
// entry (#1194). An action that makes no entry keeps no snapshot, so the undo of the next entry
// takes it back too. A deal and a reset empty both, so undo never goes past a deal. A restore
// takes the saved log (#1400) and the saved undo and redo histories (#1401), which are empty when the
// save has none.
// Undo keeps the undone entry and the table it leaves, and `redo` puts both back (#1403). Any other
// action that changes the table empties the redo history, logged or not, and so do a deal and a
// reset.
export function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === 'undo') {
    if (!state.undo.length) return state;
    const entry = state.log[state.log.length - 1];
    return {
      table: state.undo[state.undo.length - 1],
      log: state.log.slice(0, -1),
      undo: state.undo.slice(0, -1),
      redo: [...state.redo, { entry, table: state.table }],
    };
  }
  if (action.type === 'redo') {
    if (!state.redo.length) return state;
    const step = state.redo[state.redo.length - 1];
    return {
      table: step.table,
      log: [...state.log, step.entry],
      undo: [...state.undo, state.table],
      redo: state.redo.slice(0, -1),
    };
  }
  // A correction changes no card, so its undo snapshot is the table as it is (#1607). A choice that names a dilemma
  // (#2141) also keeps the name and its turn on the played card, in the same transition, so one undo takes back both.
  if (action.type === 'correctCharge' || action.type === 'adjustCounterLimit' || action.type === 'dismissDiscount') {
    const entry =
      action.type === 'correctCharge'
        ? chargeCorrectionEntry(state, action)
        : action.type === 'adjustCounterLimit'
          ? counterLimitEntry(state, action)
          : discountDismissedEntry(state, action);
    if (!entry) return state;
    const table = entry.kind === 'chargeCorrected' && entry.named ? withChargeNamed(state, entry.target, entry.named) : state.table;
    return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  if (action.type === 'choosePersonnel') return choosePersonnelState(state, action);
  if (action.type === 'downloadForCharge') return downloadForChargeState(state, action);
  if (action.type === 'useCard') return cardUseState(state, action);
  if (action.type === 'discardForCharge') return discardForChargeState(state, action);
  if (action.type === 'cancelResolving') return cancelResolvingState(state);
  if (action.type === 'missionSpend') return missionSpendState(state, action);
  if (action.type === 'effectStep') return effectStepState(state, action);
  if (action.type === 'effectSkip') return effectSkipState(state);
  if (action.type === 'useOrder') return orderUseState(state, action);
  if (action.type === 'useTrigger') return triggerUseState(state, action);
  if (action.type === 'skipTrigger') return triggerSkipState(state, action);
  if (action.type === 'passTriggers') return triggersPassState(state);
  if (action.type === 'useAttemptAbility') return attemptAbilityUseState(state, action);
  if (action.type === 'resolveDilemma') {
    const later = laterResolveState(state, action);
    if (later) return later;
  }
  if (action.type === 'setNamed') return setNamedState(state, action);
  if (action.type === 'endAttempt') {
    const split = attemptDoneState(state);
    if (split) return split;
  }
  // The turn waits while a "when you play" effect is pending (#1800), as it does for a resolving event, and while
  // an order is (#1866).
  if ((action.type === 'advanceSegment' || action.type === 'nextTurn') && (pendingPlayEffectOf(state) || pendingOrderOf(state) || pendingTriggerOf(state)))
    return state;
  // An end-of-turn offer (#1946, #2188) takes the turn through its discard segment, where it is offered; the page reads
  // the same `endOfTurnOffered` for the button's label.
  if (action.type === 'advanceSegment' && action.endOfTurn === undefined && state.table.segment === 'orders' && endOfTurnOffered(state))
    return gameReducer(state, { ...action, endOfTurn: true });
  if (action.type === 'restore') {
    return {
      table: tableReducer(state.table, action),
      log: 'log' in action ? action.log ?? [] : [],
      undo: 'undo' in action ? action.undo ?? [] : [],
      redo: 'redo' in action ? action.redo ?? [] : [],
    };
  }
  if (action.type === 'reset' || action.type === 'resetWithPiles') {
    return { table: tableReducer(state.table, action), log: [], undo: [], redo: [] };
  }
  if ((action.type === 'botAttempt' || action.type === 'botDrawDilemmas') && action.redrawn) return botRedrawState(state, action);
  const actions = action.type === 'batch' ? action.actions : [action];
  const table = actions.reduce(tableReducer, state.table);
  const entry = withPreventUse(state, action, logEntryFor(state.table, action, table));
  if (table === state.table && !entry) return state;
  if (!entry) return { ...state, table, redo: [] };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Attempt done on a mission that is not completed (#2196), or null for the fail at once: "When you are about to fail a
// mission attempt …" responses come before the stop of 5.c. With one to offer, the attempt is failing (`failAttempt`)
// and its offers stand; while one stands, Attempt done does nothing; once none does, it applies the fail.
function attemptDoneState(state: GameState): GameState | null {
  const attempt = state.table.attempt;
  if (!attempt || state.table.missions[attempt.missionIndex]?.completed) return null;
  if (attempt.failing) return aboutToFailTriggersOf(state).length ? state : null;
  const failing = gameReducer(state, { type: 'failAttempt' });
  return failing !== state && aboutToFailTriggersOf(failing).length ? failing : null;
}

// The action with the result of each shuffle in it (#1401): a `shuffle`, the shuffle of a `batch`
// after its moves, and a `drawCard` that `drawReshuffles`. The page calls this before each dispatch,
// with the table it shows, and the reducer applies the order, so it calls no random function. An
// action that already holds its order keeps it.
function withShuffleOrder(table: TableState, action: TableAction): TableAction {
  if (action.type === 'shuffle' && !action.order) return { ...action, order: shuffledIds(cardsAt(table, action.location)) };
  if (action.type === 'drawCard' && !action.order && drawReshuffles(table, action)) {
    return { ...action, order: shuffledIds(table.dilemmaPile) };
  }
  // Let's Try That Again's fresh roll of the revealed top card (#1847), from the table as it stands.
  if (action.type === 'selectAgain' && !action.picks) {
    const picks = revealPicksOf(table, Math.random);
    return picks ? { ...action, picks } : action;
  }
  // A flip that takes a reveal snapshot of a dilemma that selects at random carries that roll (#1594,
  // #1628), so the snapshot keeps it.
  if (action.type === 'flip' && !action.picks) {
    const next = tableReducer(table, action);
    const picks = next.attempt?.revealSnapshot !== table.attempt?.revealSnapshot ? revealPicksOf(next, Math.random) : undefined;
    if (picks) return { ...action, picks };
  }
  return action;
}

// The kind of a place, for the classifier of costs.
const costPlace = (zone: TableZone): CostPlace => {
  if (typeof zone === 'string') return zone;
  return zone.zone === 'missionPile' ? zone.pile : zone.zone;
};

// Where a card landed, for the cost models (#1702): the mission slot of a ship row or an away team, and
// for a crew the slot of the ship's row and the ship. A card placed on a mission card gives that slot as
// `onMissionIndex` (#1752). The core and a card placed on another card give neither.
const costDestination = (table: TableState, zone: TableZone): CostDestination => {
  if (typeof zone === 'string') return {};
  if (zone.zone === 'on') {
    const onMissionIndex = table.missions.findIndex((slot) => slot.mission?.id === zone.targetId);
    return onMissionIndex >= 0 ? { onMissionIndex } : {};
  }
  if (zone.zone === 'shipRow' || zone.zone === 'missionPile') return { missionIndex: zone.missionIndex };
  if (zone.zone === 'crew') {
    const missionIndex = table.missions.findIndex((slot) => slot.ships.some((ship) => ship.id === zone.shipId));
    return missionIndex >= 0 ? { missionIndex, shipId: zone.shipId } : { shipId: zone.shipId };
  }
  return {};
};

// The action with its charge in it (#1606): a `move` of a card from the hand that landed on the
// table, or from the discard pile where the card's text allows it (#1698), and a `drawCard` from the draw deck, in the play and draw segment, as `moveCharge` and
// `drawCharge` give it. The place a move reads is where the card landed, so a refused move costs
// nothing. The reducer ignores the field and the log reads it. An action that already holds a cost
// keeps it. A move reads the facts of the cost models (#1654) from the table and `turnFacts`, the
// pending discounts of the turn (#1656); a play that uses a discount takes the discount off, so the
// next action of a batch sees it gone. A download makes no play free: it only takes a card into the
// hand. The plays of the turn (#1703) gain each play, so the next action of a batch sees it.
interface TurnFacts {
  pending: PendingDiscount[];
  plays: CostTurnPlay[];
}

const noTurnFacts = (): TurnFacts => ({ pending: [], plays: [] });

const turnFactsOf = (log: LogEntry[], turn: number): TurnFacts => ({
  pending: pendingDiscountsOf(log, turn),
  plays: turnPlaysOf(log, turn),
});

// A play whose charge reveals cards of the opponent's dilemma pile (#1738) comes back with a move of each
// of them to the bottom of that pile, in pile order, so the play, the reveal and the moves are one batch,
// one entry and one undo. A play whose charge discards the top of the draw deck (#1744) comes back the same
// way with a move of each of those cards to the discard pile, top first.
function withCharge(table: TableState, action: TableAction, turnFacts: TurnFacts): TableAction[] {
  const { pending, plays } = turnFacts;
  if (action.type === 'drawCard' && action.cost === undefined) {
    const charge = drawCharge(table.segment, action.from, action.to);
    if (charge && tableReducer(table, action) !== table) return [{ ...action, cost: charge.cost }];
  }
  if (action.type === 'move' && action.cost === undefined) {
    const found = findInstanceAnywhere(table, action.id);
    const next = found ? tableReducer(table, action) : table;
    const landed = next !== table ? findInstanceAnywhere(next, action.id) : null;
    // A card marked removed from the game (#1730) never plays from the discard pile (#1764).
    const removed = found?.instance.removedFromGame === true && costPlace(found.zone) === 'discard';
    const charge =
      found && landed && !removed
        ? moveCharge(
            table.segment,
            costPlace(found.zone),
            costPlace(landed.zone),
            found.instance.card,
            costFactsOf(table, pending, plays),
            action.id,
            costDestination(next, landed.zone)
          )
        : null;
    if (charge?.kind === 'play')
      plays.push(turnPlayOf(found!.instance.card, slotQuadrantOf(next, costDestination(next, landed!.zone).missionIndex)));
    const uses = charge?.kind === 'play' && charge.uses?.length ? { costUses: charge.uses } : {};
    const revealIds = charge?.kind === 'play' && charge.reveal?.ids.length ? charge.reveal.ids : [];
    const discardIds = charge?.kind === 'play' && charge.discard?.ids.length ? charge.discard.ids : [];
    const reveal = { ...(revealIds.length ? { costReveal: revealIds } : {}), ...(discardIds.length ? { costDiscard: discardIds } : {}) };
    const toBottom: TableAction[] = [
      ...revealIds.map((id): TableAction => ({ type: 'move', id, to: 'dilemmaPile', position: 'bottom' })),
      ...discardIds.map((id): TableAction => ({ type: 'move', id, to: 'discard' })),
    ];
    if (charge?.kind === 'play' && charge.source) {
      const discount = charge.source.discount;
      const usedDiscount = discount ? pending.findIndex((d) => sameTarget(d.origin, discount)) : -1;
      if (usedDiscount >= 0) pending.splice(usedDiscount, 1);
      return [{ ...action, cost: charge.cost, costSource: charge.source, ...uses, ...reveal }, ...toBottom];
    }
    if (charge) return [{ ...action, cost: charge.cost, ...uses, ...reveal }, ...toBottom];
  }
  return [action];
}

// The setting "Apply card text to attributes" (#1668) joins every move while it is on, so the reducer
// reads no storage and a redo puts back the range the move used.
const withCardText = (action: TableAction, cardText: boolean): TableAction =>
  cardText && action.type === 'move' && action.cardText === undefined ? { ...action, cardText: true } : action;

// The play rules each action of `actions` breaks (#1821), stamped on it as `ruleWarnings`, while the setting
// "Check uniqueness and limits" is on: a move that changed its place, read from the table before it, a play
// (a charged move) for uniqueness too, and the placement of a resolved dilemma. The actions run in turn, so
// the second of two copies of a batch sees the first.
function withRuleWarnings(table: TableState, actions: TableAction[]): TableAction[] {
  let state = table;
  return actions.map((a) => {
    let out = a;
    if (a.type === 'move' && a.ruleWarnings === undefined) {
      const found = findInstanceAnywhere(state, a.id);
      const next = found ? tableReducer(state, a) : state;
      const landed = next !== state ? findInstanceAnywhere(next, a.id) : null;
      if (found && landed && tableZoneKey(found.zone) !== tableZoneKey(landed.zone)) {
        const warnings = ruleWarningsOf(state, found.instance, landed.zone, typeof a.cost === 'number');
        if (warnings.length) out = { ...a, ruleWarnings: warnings };
      }
    } else if (a.type === 'drawCard' && a.from === 'drawDeck' && typeof a.cost === 'number' && a.ruleWarnings === undefined) {
      // A charged draw (#1916): a spend of counters to draw, which a card in the core may forbid.
      const warnings = drawWarningsOf(state);
      if (warnings.length) out = { ...a, ruleWarnings: warnings };
    } else if ((a.type === 'startAttempt' || a.type === 'botAttempt') && a.ruleWarnings === undefined && !state.attempt) {
      // The attempt rules (#1917), read from the table before the attempt.
      const warnings = attemptWarningsOf(state, a);
      if (warnings.length) out = { ...a, ruleWarnings: warnings };
    } else if (a.type === 'resolveDilemma' && a.move && a.ruleWarnings === undefined) {
      const found = findInstanceAnywhere(state, a.dilemmaId);
      const warnings = found ? ruleWarningsOf(state, found.instance, a.move.to, false) : [];
      if (warnings.length) out = { ...a, ruleWarnings: warnings };
    }
    state = tableReducer(state, out);
    return out;
  });
}

const withOrderAndCharge = (table: TableState, action: TableAction, turnFacts: TurnFacts, cardText: boolean, checkRules: boolean): TableAction[] => {
  const chosen = withCharge(table, withShuffleOrder(table, withCardText(action, cardText)), turnFacts);
  return checkRules ? withRuleWarnings(table, chosen) : chosen;
};

// `log` is the game's log, for the pending discounts of the turn (#1656). With none, no discount waits.
// `cardText` is the setting "Apply card text to attributes" (#1668), off by default. `checkRules` is the
// setting "Check uniqueness and limits" (#1821), off by default: with it off no action carries a warning.
export function withShuffleOrders(
  table: TableState,
  action: GameAction,
  log: LogEntry[] = [],
  cardText = false,
  checkRules = false
): GameAction {
  if (
    action.type === 'undo' ||
    action.type === 'redo' ||
    action.type === 'restore' ||
    action.type === 'correctCharge' ||
    action.type === 'adjustCounterLimit' ||
    action.type === 'dismissDiscount' ||
    action.type === 'choosePersonnel' ||
    action.type === 'useCard' ||
    action.type === 'discardForCharge' ||
    action.type === 'cancelResolving' ||
    action.type === 'effectSkip' ||
    action.type === 'useOrder' ||
    action.type === 'skipTrigger' ||
    action.type === 'passTriggers' ||
    action.type === 'useAttemptAbility'
  ) {
    return action;
  }
  // The stops of the placed dilemmas' 3.g hooks (#2185), rolled before the flip that reveals a bot attempt's dilemma,
  // which applies them before its snapshot, so the roll of the snapshot is made over the group they leave.
  if (action.type === 'flip' && !action.picks && action.hooks === undefined) {
    const next = tableReducer(table, action);
    if (next.attempt?.revealSnapshot && next.attempt.revealSnapshot !== table.attempt?.revealSnapshot) {
      const hooks = faceHooksOf(next, Math.random, revealedPreventionOf({ table: next, log })?.by ?? null);
      if (hooks.length) return withShuffleOrders(table, { ...action, hooks }, log, cardText, checkRules);
    }
  }
  if (action.type === 'useTrigger') {
    // An interrupt's random discard from the hand (#2083, Escape) carries the card rolled here, so an undo, a redo and
    // a reload discard the same one.
    const offer = action.ids ? undefined : offerInWindow({ table, log }, action.target);
    // Archer IV's random personnel involved (#2196) too.
    const candidates =
      offer?.row.useCost?.kind === 'discardRandomFromHand'
        ? randomDiscardsOf(table, offer.source?.id)
        : offer?.row.useCost?.kind === 'randomInvolvedToDeckBottom'
          ? randomInvolvedOf(table, offer.event)
          : [];
    const rolled = candidates.length ? { ...action, ids: [candidates[Math.floor(Math.random() * candidates.length)]] } : action;
    // A prevent that sends a dilemma to its "if you cannot" branch (#2077) carries the roll of the random select the
    // branch reaches, which the reveal never rolled.
    if (rolled.picks) return rolled;
    // A 3.g response (#2185) rolls its random kill, and the kept roll again over the group it leaves.
    const facing = offer?.event.kind === 'aboutToFaceDilemma' ? offer : undefined;
    if (facing) return withFaceRolls(table, log, rolled, facing);
    // A use that shuffles the dilemma pile at once (#2152, Temporal Delineation) carries the order.
    if (!rolled.order && offerInWindow({ table, log }, rolled.target)?.row.steps.some((s) => s.kind === 'shuffle' && s.pile === 'dilemmaPile')) {
      return { ...rolled, order: shuffledIds(table.dilemmaPile) };
    }
    const before = table.attempt?.revealSnapshot?.preventedActions?.length ?? 0;
    const next = gameReducer({ table, log, undo: [], redo: [] }, rolled).table;
    if ((next.attempt?.revealSnapshot?.preventedActions?.length ?? 0) <= before) return rolled;
    const picks = branchPicksOf(next, Math.random, dilemmaPreventionOf({ table: next, log }));
    return picks ? { ...rolled, picks } : rolled;
  }
  if (action.type === 'effectStep') {
    // A stage that shuffles the draw deck (#1863) gets the order of the cards that stay in it.
    const subject = effectSubjectOf({ table, log });
    if (!subject) return action;
    const steps = subject.stage.steps;
    const download = stepOf(steps, 'download');
    let out = action;
    // Not Easily Avoided's search (#2152) shuffles the dilemma pile less the chosen dilemma, which goes on top.
    if (!action.order && steps[0]?.kind === 'searchDilemmaPile') {
      const chosen = Array.isArray(action.ids) ? action.ids : [];
      return { ...action, order: shuffledIds(table.dilemmaPile.filter((c) => !chosen.includes(c.id))) };
    }
    // Krim's and Joachim's stage (#2026) shuffles the bot's dilemma pile, less the cards that leave it.
    const pileStep = steps.find((s) => s.kind === 'takeNamedDilemmas' || s.kind === 'revealRemoveDilemmas');
    if (!action.order && pileStep) {
      const name = typeof action.name === 'string' ? action.name.trim() : '';
      const leaving = new Set(
        (pileStep.kind === 'revealRemoveDilemmas'
          ? revealedDilemmasOf(table).removed
          : completedMissionSlots(table).length
            ? namedDilemmaCopies(table, name)
            : []
        ).map((c) => c.id),
      );
      return { ...action, order: shuffledIds(table.dilemmaPile.filter((c) => !leaving.has(c.id))) };
    }
    if (!action.order && steps.some((s) => s.kind === 'shuffle')) {
      // The cards a `fromDiscardToDeck` step takes (#2015) join the draw deck before its shuffle.
      const joining = stepOf(steps, 'fromDiscardToDeck') && Array.isArray(action.ids) ? table.discard.filter((c) => action.ids!.includes(c.id)) : [];
      // A shuffle of the hand into the draw deck (#2175, Briori Sector) takes the hand in too.
      if (steps.some((s) => s.kind === 'shuffle' && s.withHand)) joining.push(...table.hand);
      const leaving =
        download?.of.kind === 'copyOfCommanded' ? [downloadCopyOf(table, action.personnelId ?? '')?.id] : Array.isArray(action.ids) && !joining.length ? action.ids : [];
      out = { ...out, order: shuffledIds([...table.drawDeck.filter((c) => !leaving.includes(c.id)), ...joining]) };
    }
    // A download played aboard a ship (#1811) is a play, so it checks uniqueness (#1821).
    const card = download && action.shipId && action.ids?.length === 1 ? table.drawDeck.find((c) => c.id === action.ids![0]) : undefined;
    const warnings = checkRules && card && action.shipId && !action.ruleWarnings ? ruleWarningsOf(table, card, { zone: 'crew', shipId: action.shipId }, true) : [];
    return warnings.length ? { ...out, ruleWarnings: warnings } : out;
  }
  if (action.type === 'downloadForCharge') {
    if (action.order) return action;
    return { ...action, order: shuffledIds(table.drawDeck.filter((c) => !action.ids.includes(c.id))) };
  }
  if (action.type === 'missionSpend') {
    // A spend whose steps shuffle the draw deck gets the order of the cards that stay in it.
    const offer = missionSpendOffersOf(table, log).find((o) => o.slot === action.slot);
    if (action.order || !offer?.spend.steps.some((s) => s.kind === 'shuffle')) return action;
    const leaving = action.ids ?? [];
    return { ...action, order: shuffledIds(table.drawDeck.filter((c) => !leaving.includes(c.id))) };
  }
  if (action.type === 'batch') {
    if (!action.actions.some((a) => a.type === 'shuffle' || a.type === 'drawCard' || a.type === 'flip' || a.type === 'move')) {
      return action;
    }
    const turnFacts = turnFactsOf(log, table.turn);
    // The moves of a completion's effect (#1757) are no plays: they take no charge.
    const effect = !!completionOf(action.actions);
    let state = table;
    const actions = action.actions.flatMap((a) => {
      const chosen = effect && a.type === 'move' ? [a] : withOrderAndCharge(state, a, turnFacts, cardText, checkRules);
      state = chosen.reduce(tableReducer, state);
      return chosen;
    });
    return { ...action, actions };
  }
  if ((action.type === 'startAttempt' || action.type === 'botAttempt') && action.downloadId && !action.downloadOrder) {
    // A download as the attempt begins (#1828) shuffles the draw deck in an order the page chooses.
    const { downloadId } = action;
    const ordered = { ...action, downloadOrder: shuffledIds(table.drawDeck.filter((c) => c.id !== downloadId)) };
    return checkRules ? withRuleWarnings(table, [ordered])[0] : ordered;
  }
  const chosen = withOrderAndCharge(table, action, action.type === 'move' ? turnFactsOf(log, table.turn) : noTurnFacts(), cardText, checkRules);
  return chosen.length === 1 ? chosen[0] : { type: 'batch', actions: chosen };
}

// The cards of the opponent's dilemma pile a play of `action` revealed (#1738), from the `costReveal` of
// its moves, or none. The page opens the reveal panel on them.
export function actionReveal(action: GameAction): string[] {
  const actions = action.type === 'batch' ? action.actions : [action];
  return actions.flatMap((a) => (a.type === 'move' && a.costReveal?.length ? a.costReveal : []));
}

// The pending discounts of `turn` (#1656), oldest first: each play of the turn whose card's model makes
// one, less those a later charge used (its source names the play) and those a `discountDismissed`
// entry dismissed. Read from the effective log alone, so an undo, a redo and a reload agree, and the
// next turn has none. A correction of the play that used a discount leaves it used, but a Cancel of it
// (#1728) makes it no play, so the discount it used waits again. A play whose
// choice was taken makes none (#1699): McCoy played at −2 ignores his next ability, the discount, and
// an undo of the choice brings it back. A play that used the discount before the choice keeps its cost.
export function pendingDiscountsOf(log: LogEntry[], turn: number): PendingDiscount[] {
  const open: PendingDiscount[] = [];
  const close = (origin: ChargeTarget) => {
    const i = open.findIndex((d) => sameTarget(d.origin, origin));
    if (i >= 0) open.splice(i, 1);
  };
  effectiveLog(log).forEach((entry, i) => {
    if (entry.turn !== turn) return;
    if (entry.kind === 'discountDismissed') {
      if (entry.target) close(entry.target);
      return;
    }
    if (entry.kind === 'chargeCorrected' && isRevealedCard(entry.revealed)) {
      // The New Resistance (#1763): a revealed Dissident personnel plays from the draw deck at −3, once.
      const revealed = entry.revealed;
      if (revealed.dissident) {
        open.push({
          title: typeof entry.source === 'string' && entry.source ? entry.source : 'a card',
          label: `revealed ${revealed.name}`,
          amount: 3,
          origin: { entry: i },
          applies: (play) => play.id === revealed.id,
          fromDrawDeck: true,
        });
      }
      return;
    }
    if (entry.kind === 'eventsDownloaded') {
      // K'mtar (#1762): one discount per downloaded card, for the play of that card alone. Its origin is the
      // entry and the card's place in it, which no charge has, since the entry charges nothing.
      const discount = downloadDiscountOf(log, entry);
      downloadedCards(entry).forEach((card, c) =>
        open.push({
          title: entry.source,
          label: `downloaded ${card.name}`,
          amount: discount,
          origin: { entry: i, card: c },
          applies: (play) => play.id === card.id,
        })
      );
      return;
    }
    for (const charge of withChoicesTaken(log, chargesOf(entry, i))) {
      if (charge.source?.discount) close(charge.source.discount);
      const made = charge.card && !charge.choiceTaken ? pendingDiscountOf(charge.card, charge.target) : null;
      if (made) open.push(made);
    }
  });
  return open;
}

const NO_TRAITS: CostTurnPlay = { type: '', unique: false, icons: [] };

const isTurnPlay = (play: unknown): play is CostTurnPlay => {
  const p = play as CostTurnPlay | null | undefined;
  const strings = (v: unknown): boolean => v === undefined || (Array.isArray(v) && v.every((i) => typeof i === 'string'));
  return (
    !!p &&
    typeof p.type === 'string' &&
    typeof p.unique === 'boolean' &&
    Array.isArray(p.icons) &&
    p.icons.every((i) => typeof i === 'string') &&
    strings(p.species) &&
    strings(p.skills) &&
    (p.quadrant === undefined || typeof p.quadrant === 'string') &&
    (p.affiliation === undefined || typeof p.affiliation === 'string')
  );
};

// The cards played in `turn` (#1703), oldest first, by the traits a standing rule tests: every card a
// move of the effective log charged as a play, whatever its cost was corrected to. A play of an entry
// from before #1703 has no traits and passes no test. Read from the log alone, so an undo, a redo and a
// reload agree.
export function turnPlaysOf(log: LogEntry[], turn: number): CostTurnPlay[] {
  return effectiveLog(log).flatMap((entry) =>
    entry.turn === turn && entry.kind === 'move'
      ? entry.moves.flatMap((move) => {
          const plays = Array.isArray(move.plays) && move.plays.length === move.cards.length ? move.plays : [];
          return (moveCosts(move) ?? []).flatMap((cost, c) => (cost === null ? [] : [isTurnPlay(plays[c]) ? plays[c] : NO_TRAITS]));
        })
      : []
  );
}

/**
 * The missions of the table's turn (#2189), from the effective log: the slots attempted (an `attemptStarted` or a
 * `botAttempt`), and those whose mission card turned over (a flip of the table, a completion that flipped it, a
 * `flipMission` step of an effect). The log names a mission, so each name finds the slot whose mission bears it now.
 */
export function turnMissionFactsOf(log: LogEntry[], table: TableState): TurnMissionFacts {
  const slotOf = (name: unknown): number[] => {
    const i = typeof name === 'string' ? table.missions.findIndex((m, k) => !!m.mission && missionName(table, k) === name) : -1;
    return i >= 0 ? [i] : [];
  };
  const attempted = new Set<number>();
  const flipped = new Set<number>();
  for (const entry of effectiveLog(log)) {
    if (entry.turn !== table.turn) continue;
    if (entry.kind === 'attemptStarted' || entry.kind === 'botAttempt') slotOf(entry.mission).forEach((i) => attempted.add(i));
    if (entry.kind === 'flipMission' || (entry.kind === 'missionCompleted' && entry.effect?.flipped === true)) slotOf(entry.mission).forEach((i) => flipped.add(i));
    if ((entry.kind === 'triggerUsed' || entry.kind === 'triggerEffect') && isPlayEffectRecord(entry.effect))
      entry.effect.steps.forEach((r) => {
        if (!('skipped' in r) && r.step === 'flipMission') slotOf(r.mission).forEach((i) => flipped.add(i));
      });
  }
  return { attempted: [...attempted], flipped: [...flipped] };
}

// The text of a place, with "the", the same words as the labels of the card list panel.
export function placeText(place: LogPlace): string {
  switch (place.kind) {
    case 'drawDeck':
      return 'the draw deck';
    case 'hand':
      return 'the hand';
    case 'discard':
      return 'the discard pile';
    case 'core':
      return 'the core';
    case 'brig':
      return 'the brig';
    case 'dilemmaPile':
      return 'the dilemma pile';
    case 'dilemmaHand':
      return 'the dilemma hand';
    case 'dilemmaStack':
      return 'the dilemma stack';
    case 'botBrig':
      return "the bot's brig";
    case 'resolving':
      return 'the resolving zone';
    case 'missions':
      return 'the mission row';
    case 'shipRow':
      return place.mission;
    case 'crew':
      return `the crew of ${place.ship}`;
    case 'awayTeam':
      return `the away team at ${place.mission}`;
    case 'underMission':
      return `the pile under ${place.mission}`;
    case 'on':
      return `the cards on ${place.card}`;
  }
}

// "Data", "Data and Worf", "Data, Worf and Riker". The unseen cards come last, as "a card" or
// "2 cards".
export function cardsText(cards: LogCard[]): string {
  const names = cards.filter((c): c is string => c !== null);
  const unseen = cards.length - names.length;
  const parts = [...names, ...(unseen === 1 ? ['a card'] : unseen > 1 ? [`${unseen} cards`] : [])];
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

const destinationText = (move: LogMove): string =>
  move.position ? `the ${move.position} of ${placeText(move.to)}` : placeText(move.to);

// "used range 4, 4 left" or "used range 4, over by 2" (#1634).
const rangeText = (range: LogRange): string =>
  `used range ${range.used}, ${range.left >= 0 ? `${range.left} left` : `over by ${-range.left}`}`;

// " (used range 4, 4 left)" after a ship's move between two ship rows, and for more than one ship
// each ship's own numbers: " (Enterprise used range 4, 4 left; Defiant used range 4, over by 2)".
// Nothing for any other move, an entry from before #1634 too.
// The costs of a move (#1606), each card's number or null, or null for a move from before #1606 or
// one whose costs do not match its cards.
const moveCosts = (move: LogMove): (number | null)[] | null => {
  const costs = Array.isArray(move.costs) ? move.costs.map((c) => (typeof c === 'number' ? c : null)) : null;
  return costs && costs.length === move.cards.length && costs.some((c) => c !== null) ? costs : null;
};

const isCostSource = (source: unknown): source is CostSource =>
  !!source && typeof (source as CostSource).title === 'string' && typeof (source as CostSource).reason === 'string';

// The source of each cost of a move (#1654), or null for one with none: an entry from before #1654,
// a printed cost, or sources that do not match its cards.
const moveSources = (move: LogMove): (CostSource | null)[] => {
  const sources = Array.isArray(move.sources) && move.sources.length === move.cards.length ? move.sources : [];
  return move.cards.map((_, i) => (isCostSource(sources[i]) ? sources[i] : null));
};

// The uses offered for each cost of a move (#1713), an empty list for one with none or a malformed save.
const moveUses = (move: LogMove): CostUse[][] => {
  const uses = Array.isArray(move.uses) && move.uses.length === move.cards.length ? move.uses : [];
  return move.cards.map((_, i) => (Array.isArray(uses[i]) ? uses[i]!.filter(isCostUse) : []));
};

// ", Borg Nanoprobes: you command a Borg" after a cost the table suggested.
const sourceText = (source: CostSource | null): string => (source ? `, ${source.title}: ${source.reason}` : '');

// " (cost 3)" after a play of one card, and for more than one card each played card's own cost:
// " (Data cost 3; Worf cost 2)". A cost of 0 shows too: an interrupt is printed 0.
const movedCostText = (move: LogMove): string => {
  const costs = moveCosts(move);
  if (!costs) return '';
  const sources = moveSources(move);
  if (costs.length === 1) return ` (cost ${costs[0]}${sourceText(sources[0])})`;
  const parts = costs.flatMap((c, i) => (c === null ? [] : [`${move.cards[i] ?? 'a card'} cost ${c}${sourceText(sources[i])}`]));
  return ` (${parts.join('; ')})`;
};

// Where a card was played (#1606): " at Bajor" for a ship row or an away team, " on Data" for a card,
// " to" the crew or the core, and nothing for an event that resolves (#1727).
const playedPlaceText = (place: LogPlace): string => {
  if (place.kind === 'shipRow' || place.kind === 'awayTeam') return ` at ${place.mission}`;
  if (place.kind === 'on') return ` on ${place.card}`;
  if (place.kind === 'resolving') return '';
  return ` to ${placeText(place)}`;
};

// The text of one move, with its verb: "played" when every card of it was a play, and "resolved" for
// the resolving event that goes to the discard pile (#1727) or the core (#1796), or is removed from the game (#1730).
const moveText = (move: LogMove): { verb: 'played' | 'moved' | 'resolved'; text: string } => {
  const costs = moveCosts(move);
  if (costs && costs.every((c) => c !== null)) {
    return {
      verb: 'played',
      text: `${cardsText(move.cards)}${playedPlaceText(move.to)}${movedCostText(move)}${movedNamedText(move)}${movedEffectsText(move)}${warningsText(move.warnings)}`,
    };
  }
  if (move.from.kind === 'resolving' && move.to.kind === 'discard' && move.removedFromGame) {
    return { verb: 'resolved', text: `${cardsText(move.cards)}, and removed it from the game` };
  }
  // A core event with a "When you play this event" clause (#1796) goes to the core once resolved.
  if (move.from.kind === 'resolving' && (move.to.kind === 'discard' || move.to.kind === 'core')) {
    return { verb: 'resolved', text: `${cardsText(move.cards)}, and it went to ${placeText(move.to)}` };
  }
  return {
    verb: 'moved',
    text: `${cardsText(move.cards)} from ${placeText(move.from)} to ${destinationText(move)}${movedRangeText(move)}${movedCostText(move)}${move.removedFromGame ? ', and removed from the game' : ''}${movedNamedText(move)}${movedEffectsText(move)}${warningsText(move.warnings)}`,
  };
};

// The warnings of the play rules a move broke (#1821), "; unique: Data is already in play".
const warningsText = (warnings: unknown): string =>
  ruleWarningsIn(warnings)
    .map((w) => {
      const text = ruleWarningText(w);
      // "Unique: …" reads "unique: …"; a permission's warning starts with its card's title, which keeps its case.
      return `; ${ruleNamedFirst(w) ? text.charAt(0).toLowerCase() : text.charAt(0)}${text.slice(1)}`;
    })
    .join('');

const movedRangeText = (move: LogMove): string => {
  const ranges = Array.isArray(move.range) ? move.range.filter((r) => r && typeof r.used === 'number' && typeof r.left === 'number') : [];
  if (!ranges.length || ranges.length !== move.cards.length) return '';
  if (ranges.length === 1) return ` (${rangeText(ranges[0])})`;
  return ` (${ranges.map((r, i) => `${move.cards[i] ?? 'a card'} ${rangeText(r)}`).join('; ')})`;
};

// The verb of each op of a resolved dilemma (#1587), and the phrase of its "already done" note.
const RESOLVE_OP_TEXT: Record<ResolveOp, string> = {
  stop: 'stopped',
  kill: 'killed',
  remove: 'removed from the game',
  brig: "sent to the bot's brig",
  holdInCore: 'held in the core',
  returnToHand: 'returned to the hand',
  topOfDeck: 'put on top of the draw deck',
};

const resolveNoteText = (note: ResolveNote): string =>
  note.kind === 'alreadyDone'
    ? `${note.done} of ${note.of} already ${RESOLVE_OP_TEXT[note.op]} by hand`
    : `${note.text} goes by the table`;

// "Worf has Integrity, Cunning or Strength > 6", "none has …", or "the selected personnel do not have …",
// the words of the Resolve preview's check (#1628).
const resolveCheckText = (check: ResolveCheck): string => {
  if (check.subject) return `${check.subject} ${check.all ? 'have' : 'do not have'} ${check.text}`;
  if (!check.met.length) return `none has ${check.text}`;
  return `${check.met.join(', ')} ${check.met.length === 1 ? 'has' : 'have'} ${check.text}`;
};

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

// The text of one entry, one sentence with no full stop.
// Every kind of entry, for the check of a saved log (#1400).
export const LOG_ENTRY_KINDS: Record<LogEntry['kind'], true> = {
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
  triggerSkipped: true,
  triggersPassed: true,
  attemptAbilityUsed: true,
};

// A saved entry (#1400) loads only when it is an object with a numeric turn and a kind the log knows.
export const isLogEntry = (entry: unknown): entry is LogEntry =>
  typeof entry === 'object' &&
  entry !== null &&
  typeof (entry as LogEntry).turn === 'number' &&
  Object.hasOwn(LOG_ENTRY_KINDS, (entry as LogEntry).kind);

// The text of a dilemma's Resolve, after `head`: "Resolved Bynars' Password: stopped Data; it goes under …". With no
// nested use (#2069) it reads as before.
function dilemmaResolvedText(entry: DilemmaResolvedFields, head: string): string {
  const opsText = (ops: { op: ResolveOp; cards: string[] }[]) =>
    ops.filter((o) => o.cards.length).map(({ op, cards }) => `${RESOLVE_OP_TEXT[op]} ${cardsText(cards)}`).join(', ');
  const allOps = Array.isArray(entry.ops) ? entry.ops : [];
  const ops = opsText(allOps);
  const modifiers = typeof entry.modifiers === 'string' ? entry.modifiers : '';
  // An overcome over the spend (#1760): "Overcome: Stakoron II raised the cost past the spend".
  const overcome = typeof entry.overcome === 'string' ? `Overcome: ${entry.overcome}` : '';
  // Prevented and overcome (#1761): "prevented and overcome (<the card title>)".
  const prevented = typeof entry.prevented === 'string' ? `prevented and overcome (${entry.prevented})` : '';
  // Named at the mission (#1789): "named by <the card>, no effect".
  const returned = typeof entry.returned === 'string' ? `named by ${entry.returned}, no effect` : '';
  // The player's choice (#2077), before the effects: "chose Data". A dilemma that has applied nothing else reads it alone.
  const chose = isNames(entry.chosen) && entry.chosen.length ? [`chose ${cardsText(entry.chosen)}`] : [];
  const effects = prevented || returned || overcome || [ops, modifiers].filter(Boolean).join('; ') || (chose.length ? '' : 'no effect');
  // The steps of a kept roll (#1629): each selection, then each check, before the effects. An old
  // entry has none.
  const steps = [
    ...(Array.isArray(entry.selected) ? entry.selected.map((names) => `selected ${names.join(', ') || 'no personnel'}`) : []),
    ...(Array.isArray(entry.checks) ? entry.checks.map(resolveCheckText) : []),
  ];
  const went = [
    typeof entry.went === 'string' ? `it ${entry.went}` : '',
    typeof entry.added === 'string' ? `adds ${entry.added} on top of the stack` : '',
    typeof entry.restReturned === 'number' ? 'the rest of the stack returns to the dilemma pile' : '',
    typeof entry.restUnder === 'number' ? `the ${entry.restUnder} after it ${entry.restUnder === 1 ? 'goes' : 'go'} under the mission` : '',
  ]
    .filter(Boolean)
    .map((part) => `; ${part}`)
    .join('');
  const notes = entry.notes?.length ? ` (${entry.notes.map(resolveNoteText).join('; ')})` : '';
  // The use of a prevent that the Resolve took (#2140) reads as "prevented and overcome", not as a part.
  const uses = nestedPartsOf(entry).filter((u) => !(prevented && !isNestedAbilityUse(u)));
  // The uses between its actions (#2069): each segment of selections, checks and ops, then the use made after it.
  const at = (use: NestedAttemptAbilityUse | NestedTriggerUse | null) =>
    !use ? null : use.at && Array.isArray(use.at.ops) && isIndex(use.at.selected) && isIndex(use.at.checks) ? use.at : { ops: [], selected: 0, checks: 0 };
  const parts = uses.length
    ? [
        ...[...uses, null].flatMap((use, i) => {
          const from = at(uses[i - 1] ?? null) ?? { ops: [], selected: 0, checks: 0 };
          const to = at(use);
          const selected = Array.isArray(entry.selected)
            ? entry.selected.slice(from.selected, to?.selected).map((names) => `selected ${names.join(', ') || 'no personnel'}`)
            : [];
          const checked = Array.isArray(entry.checks) ? entry.checks.slice(from.checks, to?.checks).map(resolveCheckText) : [];
          const segment = opsText(allOps.map((o, k) => ({ op: o.op, cards: o.cards.slice(from.ops[k] ?? 0, to ? (to.ops[k] ?? 0) : undefined) })));
          const used = !use ? [] : [isNestedAbilityUse(use) ? attemptAbilityUsedText(use) : triggerUsedText(use)];
          return [...selected, ...checked, ...(segment ? [segment] : []), ...used];
        }),
        ...[prevented || returned || overcome, modifiers].filter(Boolean),
      ]
    : [...steps, effects];
  return `${head}: ${[...chose, ...parts].filter(Boolean).join('; ')}${notes}${went}${warningsText(entry.warnings)}`;
}

export function logEntryText(entry: LogEntry): string {
  switch (entry.kind) {
    case 'draw': {
      const cost = typeof entry.cost === 'number' ? ` (cost ${entry.cost})` : '';
      const drew = `drew a ${entry.from === 'drawDeck' ? 'card' : 'dilemma'} from ${placeText({ kind: entry.from })} into ${placeText({ kind: entry.to })}${cost}${warningsText(entry.warnings)}`;
      return entry.shuffled ? `Shuffled ${placeText({ kind: entry.from })}, then ${drew}` : capitalize(drew);
    }
    case 'move': {
      // Each run of moves of one verb shares it: "Moved A from …; B from …; played C at …".
      const moves = entry.moves.map(moveText).map((m, i, all) => (i > 0 && all[i - 1].verb === m.verb ? m.text : `${m.verb} ${m.text}`));
      const shuffled = entry.shuffled ? `shuffled ${placeText(entry.shuffled)}` : null;
      const effect = entry.effectOf && isPlayEffectRecord(entry.effectOf.effect) ? `${entry.effectOf.card}: ${playEffectText(entry.effectOf.effect)}; ` : '';
      const text = moves.length ? `${effect}${effect ? moves.join('; ') : capitalize(moves.join('; '))}` : '';
      if (!shuffled) return text;
      return text ? `${text}, then ${shuffled}` : capitalize(shuffled);
    }
    case 'selectedAgain':
      return `${entry.card}: ${entry.dilemma} selected again, and ${entry.card} went to the discard pile`;
    case 'pickReplaced':
      return `${entry.card}: replaced ${entry.from} with ${entry.to} in the selection of ${entry.dilemma}, and ${entry.card} went to the discard pile`;
    case 'cardNamed':
      return `${entry.card}${typeof entry.on === 'string' ? ` on ${entry.on}` : ''} named ${entry.named}`;
    case 'flip': {
      const byFace = (['up', 'down'] as const)
        .map((face) => ({ face, names: entry.cards.filter((c) => c.face === face).map((c) => c.name) }))
        .filter(({ names }) => names.length > 0)
        .map(({ face, names }) => `${cardsText(names)} face ${face}`);
      // The placed dilemmas' 3.g stops (#2185): "Turned Chula: Echoes face up; Chula: The Game stopped Data".
      const hooks = Array.isArray(entry.hooks) ? entry.hooks.map((h) => `${h.by} stopped ${cardsText(h.cards)}`) : [];
      return `Turned ${[...byFace, ...hooks].join('; ')}`;
    }
    case 'flipMission':
      return `Flipped ${entry.mission} to its ${entry.flipped ? 'back' : 'front'}`;
    case 'shuffle':
      return `Shuffled ${placeText(entry.place)}`;
    case 'reorder':
      return entry.zone === 'dilemmaStack' ? 'Reordered the dilemma stack' : `Reordered the top of ${placeText({ kind: entry.zone })}`;
    case 'stopped':
      return `${entry.stopped ? 'Stopped' : 'Unstopped'} ${cardsText(entry.cards)}`;
    case 'removedFromGame':
      return `${entry.removedFromGame ? 'Removed' : 'Returned'} ${cardsText(entry.cards)} ${entry.removedFromGame ? 'from' : 'to'} the game`;
    case 'missionCompleted': {
      const marked = `Marked ${entry.mission} ${entry.completed ? 'complete' : 'not complete'}`;
      const effect = entry.effect;
      if (!effect) return marked;
      // Cheron (#1828): "Completed Cheron Aid Planetary Recovery: 4 different species involved; scored 5 points".
      if (typeof effect.species === 'number' && entry.completed) {
        const scored = typeof effect.scored === 'number' && effect.scored > 0 ? `scored ${effect.scored} ${effect.scored === 1 ? 'point' : 'points'}` : 'no points';
        return `Completed ${entry.mission}: ${effect.species} different species involved; ${scored}`;
      }
      // Ba'ku Planet (#1909): "Completed Ba'ku Planet Collect Metaphasic Particles: killed Vina, Kor; scored 10 points".
      if (Array.isArray(effect.killed) && effect.killed.length && entry.completed) {
        const scored = typeof effect.scored === 'number' && effect.scored > 0 ? `; scored ${effect.scored} ${effect.scored === 1 ? 'point' : 'points'}` : '';
        return `Completed ${entry.mission}: killed ${cardsText(effect.killed.filter((n) => typeof n === 'string'))}${scored}`;
      }
      const moves = (effect.moves ?? []).map(moveText).map((m, i, all) => (i > 0 && all[i - 1].verb === m.verb ? m.text : `${m.verb} ${m.text}`));
      const parts = [
        ...(moves.length ? [moves.join('; ')] : []),
        ...(effect.shuffled ? [`shuffled ${placeText(effect.shuffled)}`] : []),
        ...(effect.flipped ? ['flipped it to its back'] : []),
        // A score of another condition (#1908): "Marked Moab IV complete, and scored 5 points".
        ...(typeof effect.scored === 'number' && effect.scored > 0 ? [`scored ${effect.scored} ${effect.scored === 1 ? 'point' : 'points'}`] : []),
      ];
      return parts.length ? `${marked}, and ${parts.join(', then ')}` : marked;
    }
    case 'nextTurn':
      return `Started turn ${entry.turn}`;
    case 'openingHand':
      return `Drew the opening hand (${entry.count} ${entry.count === 1 ? 'card' : 'cards'})${
        Array.isArray(entry.grants) && entry.grants.length ? `; ${entry.grants.map((g) => `${g.title} +${g.amount} counters this turn`).join(', ')}` : ''
      }`;
    case 'segment':
      return `Went to ${entry.to === 'discard' ? 'discard' : 'orders'}`;
    case 'score':
      return `Score ${entry.delta > 0 ? '+' : ''}${entry.delta} (now ${entry.score})`;
    case 'attemptStarted':
      return `Attempted ${entry.mission}${entry.ship ? ` with ${entry.ship}` : ''}: ${attemptNumbersText(entry)}${warningsText(entry.warnings)}`;
    case 'attemptFailing':
      return `About to fail the attempt at ${entry.mission}`;
    case 'attemptEnded': {
      const ended = entry.failed
        ? `Failed the attempt at ${entry.mission}${Array.isArray(entry.stopped) && entry.stopped.length ? `; stopped ${cardsText(entry.stopped)}` : ''}`
        : `Ended the attempt at ${entry.mission}`;
      return entry.moved?.length ? `${ended}, and moved ${cardsText(entry.moved)} under ${entry.mission}` : ended;
    }
    case 'botAttempt': {
      const dilemmas = (n: number) => `${n} ${n === 1 ? 'dilemma' : 'dilemmas'}`;
      const text = `Attempted ${entry.mission}${entry.ship ? ` with ${entry.ship}` : ''}: ${attemptNumbersText(entry)}; the bot drew ${dilemmas(entry.redrew ?? entry.drew)}${
        entry.redrew ? `, used ${redrawTitleOf(entry)} to return them and draw ${entry.drew} more,` : ''
      } and put ${entry.stacked} in the stack${entry.random ? ' at random' : ''}`;
      const returned = Array.isArray(entry.returned) ? entry.returned.length : (entry.returned ?? 0);
      return `${returned ? `${text}, and moved ${dilemmas(returned)} to the bottom of the dilemma pile` : text}${warningsText(entry.warnings)}`;
    }
    case 'botDrew': {
      const dilemmas = (n: number) => `${n} ${n === 1 ? 'dilemma' : 'dilemmas'}`;
      const text = `The bot drew ${dilemmas(entry.redrew ?? entry.drew)} at ${entry.mission} (draw ${entry.draw}, spend ${entry.spend})${
        entry.redrew ? `, used ${redrawTitleOf(entry)} to return them and draw ${entry.drew} more,` : ''
      } and put ${entry.stacked} in the stack${entry.random ? ' at random' : ''}`;
      return entry.returned ? `${text}, and moved ${dilemmas(entry.returned)} to the bottom of the dilemma pile` : text;
    }
    case 'dilemmaResolved':
      return dilemmaResolvedText(entry, `Resolved ${entry.dilemma}`);
    case 'dilemmaContinued':
      return dilemmaResolvedText(entry, `Resolved ${typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'a dilemma'}, continued`);
    case 'attemptPhase': {
      const text =
        entry.phase === 'face'
          ? `Started facing dilemmas at ${entry.mission}`
          : `Went back to the dilemma choice at ${entry.mission}`;
      return entry.returned?.length
        ? `${text}, and moved ${cardsText(entry.returned)} to the bottom of the dilemma pile`
        : text;
    }
    case 'chargeCorrected': {
      const source = typeof entry.source === 'string' && entry.source ? entry.source : '';
      // "Revealed Hogue (The New Resistance): a Dissident" (#1763).
      if (isRevealedCard(entry.revealed)) {
        return `Revealed ${entry.revealed.name}${source ? ` (${source})` : ''}: ${entry.revealed.dissident ? 'a Dissident' : 'not a Dissident'}`;
      }
      // "Destroyed Delivery Boy: charged Machinations 0 counters (was 2)" (#1713).
      if (isUsedCard(entry.used)) {
        return `${USED_VERBS[entry.used.effect]} ${entry.used.name}: charged ${entry.card ?? 'a card'} ${countersText(entry.to)} (was ${entry.from})`;
      }
      // " (Tacking Into the Wind, completed missions of the opponent: 2)" for a counted choice (#1695).
      const what = typeof entry.counted === 'string' && entry.counted ? `, ${entry.counted.toLowerCase()}` : '';
      const counted = source && isIndex(entry.count) ? `${what}: ${entry.count}` : '';
      // "Discarded A, B and C from the top of the draw deck: charged Type III Galor 4 counters (was 6)" (#1744).
      const discarded = Array.isArray(entry.discarded) ? entry.discarded.filter((n) => typeof n === 'string') : [];
      if (discarded.length) {
        return `Discarded ${cardsText(discarded)} from the top of the draw deck: charged ${entry.card ?? 'a card'} ${countersText(entry.to)} (was ${entry.from})${
          source ? ` (${source})` : ''
        }`;
      }
      // ", named Wavefront" for a choice that names a dilemma (#1761).
      const named = typeof entry.named === 'string' && entry.named ? `, named ${entry.named}` : '';
      return `Charged ${entry.draw ? 'a draw' : (entry.card ?? 'a card')} ${countersText(entry.to)} (was ${entry.from})${
        source ? ` (${source}${counted}${named})` : ''
      }`;
    }
    case 'counterLimit': {
      const text = `et this turn's counters to ${entry.limit}${typeof entry.source === 'string' && entry.source ? ` (${entry.source})` : ''}`;
      // "Stopped Data, Kira Nerys (2 affiliations): set this turn's counters to 9 (Common Purpose)" (#1712).
      const stopped = Array.isArray(entry.stopped) ? entry.stopped.filter((n) => typeof n === 'string') : [];
      if (!stopped.length) return `S${text}`;
      const n = isIndex(entry.affiliations) ? entry.affiliations : null;
      return `Stopped ${stopped.join(', ')}${n !== null ? ` (${n} ${n === 1 ? 'affiliation' : 'affiliations'})` : ''}: s${text}`;
    }
    case 'eventsDownloaded': {
      // "Downloaded Ferengi Tradition and At What Cost? (K'mtar), then shuffled the draw deck" (#1762).
      const names = downloadedCards(entry).map((c) => c.name);
      const source = typeof entry.source === 'string' && entry.source ? ` (${entry.source})` : '';
      return `Downloaded ${names.length ? cardsText(names) : 'no card'}${source}, then shuffled the draw deck`;
    }
    case 'discountDismissed':
      return `Dismissed the discount of ${typeof entry.source === 'string' && entry.source ? entry.source : 'a card'}`;
    case 'playCancelled':
      return `Cancelled playing ${typeof entry.card === 'string' && entry.card ? entry.card : 'a card'}${
        entry.returnedTo === 'discard' ? ', and it went back to the discard pile' : ''
      }`;
    case 'resolveDrew': {
      // "Drew 4 cards (These Are The Voyages, Data cost 4)" (#1739).
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'an event';
      const personnel =
        typeof entry.personnel === 'string' && entry.personnel && isIndex(entry.personnelCost)
          ? `, ${entry.personnel} cost ${entry.personnelCost}`
          : '';
      return `Drew ${n} ${n === 1 ? 'card' : 'cards'} (${event}${personnel})`;
    }
    case 'resolveBottom': {
      // "Put 3 cards on the bottom of the draw deck, and These Are The Voyages went to the discard pile".
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      return n > 0
        ? `Put ${n} ${n === 1 ? 'card' : 'cards'} on the bottom of the draw deck, and ${event} ${eventWent(entry)}`
        : `${event} ${eventWent(entry)}`;
    }
    case 'resolveDiscardDraw': {
      // "Discarded Tricorder, drew 2 cards, and Days of Atonement went to the discard pile" (#1745).
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      const discarded = typeof entry.discarded === 'string' && entry.discarded ? entry.discarded : 'a card';
      return `Discarded ${discarded}, drew ${n} ${n === 1 ? 'card' : 'cards'}, and ${event} ${eventWent(entry)}`;
    }
    case 'resolveDownloaded': {
      // "Downloaded Data (Second Edition), shuffled the draw deck, drew 1 card, and Second Edition went to the
      // discard pile" (#1746), with no draw clause for a personnel that is not [AU].
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      const personnel = typeof entry.personnel === 'string' && entry.personnel ? entry.personnel : 'a personnel';
      const drew = n > 0 ? `, drew ${n} ${n === 1 ? 'card' : 'cards'}` : '';
      return `Downloaded ${personnel} (${event}), shuffled the draw deck${drew}, and ${event} ${eventWent(entry)}`;
    }
    case 'resolveExchanged': {
      // "Exchanged Danara Pel for Motura, and Vidiian Organ Bank went to the discard pile" (#1765): the hand's
      // personnel first, the table's second.
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      const fromHand = typeof entry.fromHand === 'string' && entry.fromHand ? entry.fromHand : 'a personnel';
      const fromTable = typeof entry.fromTable === 'string' && entry.fromTable ? entry.fromTable : 'a personnel';
      // The Crossing (#1826): "Replaced Archer with Reed, Archer went to the discard pile, and The Crossing went
      // to the discard pile".
      if (entry.replaced === true) return `Replaced ${fromTable} with ${fromHand}, ${fromTable} went to the discard pile, and ${event} ${eventWent(entry)}`;
      return `Exchanged ${fromHand} for ${fromTable}, and ${event} ${eventWent(entry)}`;
    }
    case 'effectStep':
      return effectStepEntryText(entry);
    case 'missionSpend': {
      // "Spent 1 counter at Invented Planet, and drew 2 cards", "Spent 3 counters at Invented Planet, and downloaded
      // Korrd Obsolete Consul into its away team".
      const spent = `Spent ${countersText(isIndex(entry.cost) ? entry.cost : 0)} at ${entry.mission}`;
      const clauses = missionSpendRecords(entry).flatMap(missionSpendClauses);
      return clauses.length ? `${spent}, and ${clauses.join(', and ')}` : spent;
    }
    case 'orderUsed':
      return orderUsedText(entry);
    case 'orderEffect': {
      const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
      return `${card}'s order: ${isPlayEffectRecord(entry.effect) ? orderStepsText(entry.effect) : 'no effect'}`;
    }
    case 'triggerUsed':
      return triggerUsedText(entry);
    case 'triggerEffect': {
      const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
      return `${card}: ${isPlayEffectRecord(entry.effect) ? playEffectText(entry.effect) : 'no effect'}`;
    }
    case 'attemptAbilityUsed':
      return attemptAbilityUsedText(entry);
    case 'triggerSkipped':
      return `Skipped ${typeof entry.card === 'string' && entry.card ? entry.card : 'a card'}`;
    case 'triggersPassed': {
      const cards = Array.isArray(entry.cards) ? entry.cards.filter((c) => typeof c === 'string' && c) : [];
      return cards.length ? `Passed: ${cards.join(', ')}` : 'Passed';
    }
    case 'playEffect': {
      // "Enabran Tain: discarded Tricorder and Phaser" (#1800).
      const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
      return `${card}: ${isPlayEffectRecord(entry.effect) ? playEffectText(entry.effect) : 'no effect'}`;
    }
  }
}

const USED_VERBS: Record<CostUseEffect, string> = { destroy: 'Destroyed', stop: 'Stopped', revealTop: 'Revealed' };

const isRevealedCard = (revealed: unknown): revealed is { id: string; name: string; dissident: boolean } => {
  const r = revealed as { id?: unknown; name?: unknown; dissident?: unknown } | null | undefined;
  return !!r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.dissident === 'boolean';
};

const isUsedCard = (used: unknown): used is LogUsedCard => {
  const u = used as LogUsedCard | null | undefined;
  return !!u && typeof u.id === 'string' && typeof u.name === 'string' && Object.hasOwn(USED_VERBS, u.effect);
};

// "1 counter", "3 counters".
const countersText = (n: number): string => `${n} ${n === 1 ? 'counter' : 'counters'}`;

// The rulebook names of the segments of a turn (#1605), the headings of the log.
export const TURN_SEGMENT_HEADINGS: Record<TurnSegment, string> = {
  playAndDraw: 'Play and Draw Cards',
  orders: 'Execute Orders',
  discard: 'Discard Excess Cards',
};

// The segment of an entry: play and draw for an entry from before #1605, or one with a value the
// table does not know.
export const entrySegment = (entry: LogEntry): TurnSegment =>
  entry.segment && TURN_SEGMENTS.includes(entry.segment) ? entry.segment : 'playAndDraw';

export interface LogSegmentGroup {
  segment: TurnSegment;
  entries: LogEntry[];
}

// The entries of each turn, oldest first, and within a turn each run of entries of one segment
// (#1605).
export function logByTurn(log: LogEntry[]): { turn: number; entries: LogEntry[]; segments: LogSegmentGroup[] }[] {
  const groups: { turn: number; entries: LogEntry[]; segments: LogSegmentGroup[] }[] = [];
  for (const entry of log) {
    const segment = entrySegment(entry);
    let last = groups[groups.length - 1];
    if (!last || last.turn !== entry.turn) {
      last = { turn: entry.turn, entries: [], segments: [] };
      groups.push(last);
    }
    last.entries.push(entry);
    const run = last.segments[last.segments.length - 1];
    if (run && run.segment === segment) run.entries.push(entry);
    else last.segments.push({ segment, entries: [entry] });
  }
  return groups;
}

export interface SegmentCounters {
  cards: number;
  draws: number;
}

// The counters the entries of one play and draw segment charged (#1606): the printed costs of the
// cards played and the draws at 1. Null when nothing charged, so no total shows. It is derived from
// the entries alone, so an undo, which drops an entry, takes its cost off the total.
export function segmentCounters(entries: LogEntry[]): SegmentCounters | null {
  let cards = 0;
  let draws = 0;
  let charged = false;
  for (const entry of entries) {
    if (entry.kind === 'draw' && typeof entry.cost === 'number') {
      draws += entry.cost;
      charged = true;
    }
    // A mission's spend (#1754): one that draws buys draws, any other a card.
    if (entry.kind === 'missionSpend' && typeof entry.cost === 'number') {
      if (missionSpendRecords(entry).some((s) => s.step === 'draw')) draws += entry.cost;
      else cards += entry.cost;
      charged = true;
    }
    if (entry.kind === 'move') {
      for (const move of entry.moves) {
        for (const cost of moveCosts(move) ?? []) {
          if (cost === null) continue;
          cards += cost;
          charged = true;
        }
      }
    }
  }
  return charged ? { cards, draws } : null;
}

// "7 counters: 6 on cards, 1 on draws".
export const segmentCountersText = ({ cards, draws }: SegmentCounters): string => {
  return `${countersText(cards + draws)}: ${cards} on cards, ${draws} on draws`;
};

// The total line of a segment of the log, only for a play and draw segment that charged counters.
export function segmentTotalText(segment: TurnSegment, entries: LogEntry[]): string | null {
  if (segment !== 'playAndDraw') return null;
  const counters = segmentCounters(entries);
  return counters ? segmentCountersText(counters) : null;
}

export const EMPTY_LOG_TEXT = 'Nothing has happened yet.';

// The whole log as plain text for the clipboard: a "Turn N" line, then under it each segment's
// heading and one line per entry.
export function gameLogText(log: LogEntry[]): string {
  if (log.length === 0) return EMPTY_LOG_TEXT;
  return logByTurn(effectiveLog(log))
    .map(({ turn, segments }) =>
      [
        `Turn ${turn}`,
        ...segments.flatMap(({ segment, entries }) => {
          const total = segmentTotalText(segment, entries);
          return [TURN_SEGMENT_HEADINGS[segment], ...(total ? [total] : []), ...entries.map((e) => `- ${logEntryText(e)}`)];
        }),
      ].join('\n')
    )
    .join('\n\n');
}

// The counters of a turn (#1607): 7, the grants of the cost models (#1655), and the player's changes to the limit.
export const TURN_COUNTER_LIMIT = 7;

const isIndex = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

// The entry `target` names with the charge it sets to `cost`, or null when it names no charge.
function withCorrectedCharge(entry: LogEntry, target: ChargeTarget, cost: number): LogEntry | null {
  if (entry.kind === 'draw' || entry.kind === 'missionSpend') {
    return target.move === undefined && typeof entry.cost === 'number' ? { ...entry, cost } : null;
  }
  if (entry.kind !== 'move' || !isIndex(target.move) || !isIndex(target.card)) return null;
  const move = entry.moves[target.move];
  const costs = move ? moveCosts(move) : null;
  if (!costs || costs[target.card] === null || costs[target.card] === undefined) return null;
  const moves = entry.moves.map((m, i) =>
    i === target.move ? { ...m, costs: costs.map((c, j) => (j === target.card ? cost : c)) } : m
  );
  return { ...entry, moves };
}

// The entry `target` names with that card's play taken out (#1728): its cost null, so no reader counts it
// as a play, and the move reads as a plain move. Null when it names no play.
function withCancelledPlay(entry: LogEntry, target: ChargeTarget): LogEntry | null {
  if (entry.kind !== 'move' || !isIndex(target.move) || !isIndex(target.card)) return null;
  const move = entry.moves[target.move];
  const costs = move ? moveCosts(move) : null;
  if (!costs || costs[target.card] === null || costs[target.card] === undefined) return null;
  const moves = entry.moves.map((m, i) =>
    i === target.move ? { ...m, costs: costs.map((c, j) => (j === target.card ? null : c)) } : m
  );
  return { ...entry, moves };
}

const effectiveCache = new WeakMap<LogEntry[], LogEntry[]>();

// The log with each charge at the cost of the last correction aimed at it (#1607). The play's own
// entry then reads the corrected cost, and the totals count it. A correction made in orders lands in
// the orders group, while its charge sits in play and draw, so this runs over the whole log before
// `logByTurn` groups it. A log with no correction is returned as it is.
// A Cancel of the resolving event (#1728) takes its play out: the counters it spent go back, the
// discount it used waits again, and the standing rules no longer count it.
export function effectiveLog(log: LogEntry[]): LogEntry[] {
  const cached = effectiveCache.get(log);
  if (cached) return cached;
  let result = log;
  log.forEach((entry, i) => {
    if (entry.kind === 'playCancelled') {
      if (!entry.target || !isIndex(entry.target.entry) || entry.target.entry >= i) return;
      const cancelled = withCancelledPlay(result[entry.target.entry], entry.target);
      if (!cancelled) return;
      if (result === log) result = [...log];
      result[entry.target.entry] = cancelled;
      return;
    }
    if (entry.kind !== 'chargeCorrected' || !entry.target || !isIndex(entry.target.entry) || entry.target.entry >= i) return;
    if (typeof entry.to !== 'number' || entry.to < 0) return;
    const corrected = withCorrectedCharge(result[entry.target.entry], entry.target, entry.to);
    if (!corrected) return;
    if (result === log) result = [...log];
    result[entry.target.entry] = corrected;
  });
  effectiveCache.set(log, result);
  return result;
}

// One charge, read from the effective log: its card (null for an unseen card), whether it is a draw,
// and its cost.
export interface LogCharge {
  target: ChargeTarget;
  card: LogCard;
  draw: boolean;
  cost: number;
  // Where the table's cost came from (#1654), and whether the player took its choice: a correction
  // aimed at this charge names the choice's source.
  source?: CostSource;
  choiceTaken?: boolean;
  // The count of a counted choice (#1695): the `count` of the last correction that names the source and
  // aims at this charge, 0 with none.
  choiceCount?: number;
  // The uses the cards on the table offered for this play (#1713), each `used` once a correction aimed
  // at this charge names its card. Absent with none.
  uses?: LogChargeUse[];
}

export interface LogChargeUse extends CostUse {
  used: boolean;
}

// The charges of the entry at `index` of an effective log.
function chargesOf(entry: LogEntry, index: number): LogCharge[] {
  if (entry.kind === 'draw' && typeof entry.cost === 'number') {
    return [{ target: { entry: index }, card: null, draw: true, cost: entry.cost }];
  }
  if (entry.kind === 'missionSpend' && typeof entry.cost === 'number') {
    return [{ target: { entry: index }, card: missionSpendLabel(entry), draw: false, cost: entry.cost }];
  }
  if (entry.kind !== 'move') return [];
  return entry.moves.flatMap((move, m) => {
    const sources = moveSources(move);
    const uses = moveUses(move);
    return (moveCosts(move) ?? []).flatMap((cost, c) =>
      cost === null
        ? []
        : [
            {
              target: { entry: index, move: m, card: c },
              card: move.cards[c] ?? null,
              draw: false,
              cost,
              ...(sources[c] ? { source: sources[c]! } : {}),
              ...(uses[c].length ? { uses: uses[c].map((u) => ({ ...u, used: false })) } : {}),
            },
          ]
    );
  });
}

// The charges with `choiceTaken` set where a correction in `log` took the choice of the charge's source:
// a `chargeCorrected` of its cost, or a `counterLimit` of the turn's limit (#1655), aimed at the charge.
function withChoicesTaken(log: LogEntry[], charges: LogCharge[]): LogCharge[] {
  return charges.map(withUsesTaken(log)).map((charge) => {
    if (isCountedChoice(charge.source?.choice)) return { ...charge, choiceCount: choiceCountOf(log, charge) };
    const taken =
      !!charge.source?.choice &&
      log.some(
        (e) =>
          (e.kind === 'chargeCorrected' || e.kind === 'counterLimit' || e.kind === 'eventsDownloaded') &&
          !(e.kind === 'chargeCorrected' && e.used) &&
          e.source === charge.source!.title &&
          !!e.target &&
          sameTarget(e.target, charge.target)
      );
    return taken ? { ...charge, choiceTaken: true } : charge;
  });
}

// The charge with each use marked `used` where a `chargeCorrected` aimed at it names the use's card (#1713).
const withUsesTaken =
  (log: LogEntry[]) =>
  (charge: LogCharge): LogCharge =>
    charge.uses
      ? {
          ...charge,
          uses: charge.uses.map((use) => ({
            ...use,
            used: log.some(
              (e) => e.kind === 'chargeCorrected' && isUsedCard(e.used) && e.used.id === use.id && !!e.target && sameTarget(e.target, charge.target)
            ),
          })),
        }
      : charge;

// The counters the uses taken on `charge` took off (#1713).
const usedAmount = (charge: LogCharge): number => (charge.uses ?? []).reduce((sum, u) => (u.used ? sum + u.amount : sum), 0);

// The count of a counted choice of `charge` (#1695): the `count` of the last `chargeCorrected` that names
// its source and aims at it, or 0.
function choiceCountOf(log: LogEntry[], charge: LogCharge): number {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (
      e.kind === 'chargeCorrected' &&
      !e.used &&
      e.source === charge.source?.title &&
      !!e.target &&
      sameTarget(e.target, charge.target) &&
      isIndex(e.count)
    ) {
      return e.count;
    }
  }
  return 0;
}

// The charges of the entry at `index` (#1607), corrected.
export const entryCharges = (log: LogEntry[], index: number): LogCharge[] => {
  const entry = effectiveLog(log)[index];
  return entry ? withChoicesTaken(log, chargesOf(entry, index)) : [];
};

// The charges of `turn`, in order: every one of its play and draw segment, corrected.
export const turnCharges = (log: LogEntry[], turn: number): LogCharge[] =>
  withChoicesTaken(
    log,
    effectiveLog(log).flatMap((entry, i) => (entry.turn === turn && entrySegment(entry) === 'playAndDraw' ? chargesOf(entry, i) : []))
  );

// The limit of counters of `turn` before any cap: 7, the `grants` of the cost models (#1655), and the
// turn's changes, never below 0. A new turn starts at 7 and its grants. The grants read the table as it
// stands now, so they belong to the current turn, the one the counter shows.
// The grants the log keeps for `turn` (#1755): those of its opening hand, decided at the Draw 7 tap. A
// malformed grant of an old save is left out.
export const loggedGrantsOf = (log: LogEntry[], turn: number): LimitGrant[] =>
  log.flatMap((e) =>
    e.kind === 'openingHand' && e.turn === turn && Array.isArray(e.grants)
      ? e.grants.filter((g) => !!g && typeof g.title === 'string' && typeof g.reason === 'string' && typeof g.amount === 'number' && Number.isFinite(g.amount))
      : []
  );

export const uncappedTurnCounterLimit = (log: LogEntry[], turn: number, grants: LimitGrant[] = []): number =>
  Math.max(
    0,
    log.reduce(
      (limit, e) => (e.kind === 'counterLimit' && e.turn === turn && typeof e.delta === 'number' ? limit + e.delta : limit),
      [...grants, ...loggedGrantsOf(log, turn)].reduce((sum, g) => sum + g.amount, TURN_COUNTER_LIMIT)
    )
  );

// The limit of counters of `turn`: the uncapped limit, never above the `caps` of the cost models (#1704).
// The changes of the turn keep their deltas against the uncapped limit, so a raise under a cap counts
// once the cap goes.
export const turnCounterLimit = (log: LogEntry[], turn: number, grants: LimitGrant[] = [], caps: LimitCap[] = []): number =>
  cappedLimit(uncappedTurnCounterLimit(log, turn, grants), caps);

// A choice of the turn (#1704) and whether the player took a choice of its model this turn.
export interface TurnChoiceState extends TurnLimitChoice {
  taken: boolean;
}

// Whether the player took a choice of the turn of the model `title` in `turn` (#1704): a `counterLimit`
// of the turn that names it and no charge.
const turnChoiceTaken = (log: LogEntry[], turn: number, title: string): boolean =>
  log.some((e) => e.kind === 'counterLimit' && e.turn === turn && e.source === title && !e.target);

export interface TurnCounters {
  spent: number;
  limit: number;
  // The grants of the cost models to the limit (#1655), "Surprise Party +1".
  grants: LimitGrant[];
  // The caps of the cost models on the limit (#1704), with the limit before them, absent with none.
  caps?: LimitCap[];
  uncapped?: number;
  // The choices of the turn of the cost models (#1704), absent with none.
  choices?: TurnChoiceState[];
}

// What the cost models make of the current turn's limit, from the table as it stands: the grants
// (#1655), the caps and the choices of the turn (#1704).
export interface TableLimits {
  grants: LimitGrant[];
  caps: LimitCap[];
  choices: TurnLimitChoice[];
}

export const tableLimits = (table: TableState): TableLimits => {
  const facts = costFactsOf(table, []);
  return { grants: limitGrantsOf(facts), caps: limitCapsOf(facts), choices: turnChoicesOf(facts) };
};

// The grants of the cost models to the current turn's limit (#1655), from the table as it stands.
export const tableLimitGrants = (table: TableState): LimitGrant[] => limitGrantsOf(costFactsOf(table, []));

// The counters `turn` spent and its limit, derived from the log and the grants, caps and choices of the
// table, so an undo, a redo and a reload agree.
export const turnCounters = (
  log: LogEntry[],
  turn: number,
  grants: LimitGrant[] = [],
  caps: LimitCap[] = [],
  choices: TurnLimitChoice[] = []
): TurnCounters => {
  const uncapped = uncappedTurnCounterLimit(log, turn, grants);
  return {
    spent: turnCharges(log, turn).reduce((sum, c) => sum + c.cost, 0),
    limit: cappedLimit(uncapped, caps),
    grants: [...grants, ...loggedGrantsOf(log, turn)],
    ...(caps.length ? { caps, uncapped } : {}),
    ...(choices.length ? { choices: choices.map((c) => ({ ...c, taken: turnChoiceTaken(log, turn, c.title) })) } : {}),
  };
};

const sameTarget = (a: ChargeTarget, b: ChargeTarget): boolean => a.entry === b.entry && a.move === b.move && a.card === b.card;

// The entry of a correction of a charge, or null when the action names no charge or changes nothing.
// A cost below 0 is 0.
// A counted choice's correction (#1695) names its count, and makes an entry when only the count changes.
function chargeCorrectionEntry(
  state: GameState,
  action: { target: ChargeTarget; cost: number; source?: string; count?: number; named?: string }
): LogEntry | null {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  if (!charge) return null;
  // A choice of the played card's model sets the cost it offered less the uses already taken on the play
  // (#1713), so a use and the choice sum in either order. A plain Free, minus or plus sets what it says.
  const used = action.source && action.source === charge.source?.title ? usedAmount(charge) : 0;
  const to = Math.max(0, Math.round(action.cost) - used);
  if (!Number.isFinite(to)) return null;
  const choice = charge.source?.choice;
  const counted =
    action.source &&
    action.source === charge.source?.title &&
    isCountedChoice(choice) &&
    isIndex(action.count) &&
    action.count <= choice.max
      ? { count: action.count, counted: choice.label }
      : null;
  // A choice not taken yet makes its entry even when the uses already took the cost to where it leads (#1713).
  const takesChoice = !!action.source && action.source === charge.source?.title && !!choice && !isCountedChoice(choice) && !charge.choiceTaken;
  // A choice that names a dilemma (#1761) takes a title, and makes no entry without one.
  const nameDilemma = takesChoice && !!choice && 'nameDilemma' in choice && choice.nameDilemma === true;
  const named = nameDilemma && typeof action.named === 'string' ? action.named.trim() : '';
  if (nameDilemma && !named) return null;
  if (to === charge.cost && !takesChoice && (!counted || counted.count === (charge.choiceCount ?? 0))) return null;
  return {
    kind: 'chargeCorrected',
    target: charge.target,
    ...(charge.draw ? { draw: true as const } : { card: charge.card }),
    from: charge.cost,
    to,
    ...(action.source ? { source: action.source } : {}),
    ...(counted ?? {}),
    ...(named ? { named } : {}),
    turn: state.table.turn,
    segment: state.table.segment,
  };
}

// The table with `named` and the turn kept on the card the play at `target` played (#2141), as it stands now. Unchanged
// when the card is no longer in an away team, a crew, a ship row or on a mission card.
function withChargeNamed(state: GameState, target: ChargeTarget, named: string): TableState {
  const entry = effectiveLog(state.log)[target.entry];
  const move = entry?.kind === 'move' && target.move !== undefined ? entry.moves[target.move] : undefined;
  const name = move && target.card !== undefined ? move.cards[target.card] : null;
  const instance = move && name ? playedCardOnTable(state.table, name, move.to) : null;
  return instance ? tableReducer(state.table, { type: 'setNamed', id: instance.id, named, namedTurn: state.table.turn }) : state.table;
}

// The entry of a change of the current turn's limit, or null at 0 going down. A change by a model's
// choice names its source and the charge that offered it (#1655), or no charge for a choice of the turn
// (#1704), which a model makes once a turn. Under a cap (#1704) a raise still counts, against the uncapped
// limit, and a lowering lowers the limit shown.
function counterLimitEntry(state: GameState, action: { delta: number; source?: string; target?: ChargeTarget }): LogEntry | null {
  const { turn } = state.table;
  if (action.source && !action.target && turnChoiceTaken(state.log, turn, action.source)) return null;
  const { grants, caps } = tableLimits(state.table);
  const uncapped = uncappedTurnCounterLimit(state.log, turn, grants);
  const shown = cappedLimit(uncapped, caps);
  const delta = Math.round(action.delta);
  const from = delta < 0 ? shown : uncapped;
  const next = Math.max(0, from + delta);
  if (!Number.isFinite(next) || next === from) return null;
  return {
    kind: 'counterLimit',
    delta: next - uncapped,
    limit: cappedLimit(next, caps),
    ...(action.source ? { source: action.source } : {}),
    ...(action.source && action.target ? { target: action.target } : {}),
    turn,
    segment: state.table.segment,
  };
}

// A choice of personnel (#1712): the play's charge must offer it, under `source`, and not have taken it.
// The ids are filtered to the unstopped personnel the player commands as the table stands, so a stale,
// stopped or brig id is dropped. The chosen are stopped, and the limit rises by their different
// affiliations, in one `counterLimit` entry whose undo snapshot is the table before the stops. Nobody
// chosen changes nothing.
function choosePersonnelState(state: GameState, action: { ids: string[]; source: string; target: ChargeTarget }): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  if (!charge || charge.choiceTaken || charge.source?.title !== action.source || !isPersonnelChoice(charge.source.choice)) {
    return state;
  }
  const chosen = chosenPersonnel(state.table, action.ids);
  if (!chosen.length) return state;
  const affiliations = personnelChoiceDelta(chosen);
  // One personnel or more give one affiliation or more, so the limit always moves; should it not, the
  // entry still records the stops, with a delta of 0.
  const { turn, segment } = state.table;
  const { grants, caps } = tableLimits(state.table);
  const limit = counterLimitEntry(state, { delta: affiliations, source: action.source, target: charge.target }) ?? {
    kind: 'counterLimit' as const,
    delta: 0,
    limit: turnCounterLimit(state.log, turn, grants, caps),
    source: action.source,
    target: charge.target,
    turn,
    segment,
  };
  const entry = { ...limit, stopped: chosen.map((c) => c.name), affiliations } as LogEntry;
  const table = tableReducer(state.table, { type: 'setStopped', ids: chosen.map((c) => c.id), stopped: true });
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The cards of an `eventsDownloaded` entry (#1762), the malformed ones dropped.
const downloadedCards = (entry: { cards?: unknown }): { id: string; name: string }[] =>
  Array.isArray(entry.cards)
    ? entry.cards.filter((c): c is { id: string; name: string } => !!c && typeof c.id === 'string' && typeof c.name === 'string')
    : [];

// The counters each card of an `eventsDownloaded` entry takes off its own play: the discount of the choice
// of the charge it took, or 0 when that charge is gone or offers no download.
function downloadDiscountOf(log: LogEntry[], entry: { target?: ChargeTarget }): number {
  if (!entry.target || !isIndex(entry.target.entry)) return 0;
  const charge = entryCharges(log, entry.target.entry).find((c) => sameTarget(c.target, entry.target!));
  return isDownloadChoice(charge?.source?.choice) ? charge.source.choice.discount : 0;
}

// A download of the play's charge (#1762, K'mtar): the charge must offer a download choice, under `source`,
// not taken. The ids must be 1 to the choice's most different cards of its type in the draw deck. They go to
// the hand, the draw deck shuffles in the carried `order` (a missing or stale one leaves it as it is), and
// one `eventsDownloaded` entry records them by id, for the discount each leaves (`pendingDiscountsOf`).
function downloadForChargeState(state: GameState, action: { ids: string[]; source: string; target: ChargeTarget; order?: string[] }): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  const choice = charge?.source?.choice;
  if (!charge || charge.choiceTaken || charge.source?.title !== action.source || !isDownloadChoice(choice)) return state;
  const ids = [...new Set(action.ids)];
  if (ids.length !== action.ids.length || ids.length < 1 || ids.length > choice.max) return state;
  const cards = ids.map((id) => state.table.drawDeck.find((c) => c.id === id));
  if (!cards.every((c) => c?.card?.type === choice.download)) return state;
  let table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), state.table);
  table = tableReducer(table, { type: 'shuffle', location: 'drawDeck', order: action.order ?? table.drawDeck.map((c) => c.id) });
  const entry: LogEntry = {
    kind: 'eventsDownloaded',
    target: charge.target,
    source: action.source,
    cards: ids.map((id) => ({ id, name: cardName(state.table, id) })),
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Whether the card of `use` still stands where its effect needs it (#1713): in the core for a destroy, and
// for a stop unstopped in an away team or a crew, never the brig. With the `log`, a use with a `limit` (#1834)
// that its card already took that many times this turn is not available either.
export function costUseAvailable(table: TableState, use: Pick<CostUse, 'id' | 'effect' | 'title' | 'limit'>, log?: LogEntry[]): boolean {
  if (log && !abilityUsable(log, table.turn, { kind: 'tableUse', id: use.id, title: use.title }, use.limit)) return false;
  if (use.effect === 'destroy') return table.core.some((c) => c.id === use.id);
  if (use.effect === 'revealTop') return table.core.some((c) => c.id === use.id) && table.drawDeck.length > 0;
  return table.missions.some((slot) =>
    [...slot.awayTeam, ...slot.ships.flatMap((ship) => ship.crew ?? [])].some((c) => c.id === use.id && c.card?.type === 'personnel' && !c.stopped)
  );
}

// A use of a card on the table (#1713): the play's charge must offer it, not have taken it, and its card
// must still stand where the effect needs it. The card is destroyed (moved to the discard pile) or
// stopped, and the charge goes down by the use's amount, never below 0, in one `chargeCorrected` entry
// whose undo snapshot is the table before the effect.
function cardUseState(state: GameState, action: { target: ChargeTarget; id: string }): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  const use = charge?.uses?.find((u) => u.id === action.id);
  if (!charge || !use || use.used || !costUseAvailable(state.table, use, state.log)) return state;
  if (use.effect === 'revealTop') {
    // The New Resistance (#1763): the top card of the draw deck is revealed, and no card moves; the entry
    // records it and whether it is a Dissident personnel, which lets it play from the draw deck at −3.
    const top = state.table.drawDeck[0];
    const play = costPlayOf(top.card, top.id);
    const entry: LogEntry = {
      kind: 'chargeCorrected',
      target: charge.target,
      card: charge.card,
      from: charge.cost,
      to: charge.cost,
      source: use.title,
      used: { id: use.id, name: cardName(state.table, use.id), effect: use.effect },
      revealed: { id: top.id, name: cardName(state.table, top.id), dissident: play.type === 'personnel' && (play.keywords ?? []).includes('dissident') },
      turn: state.table.turn,
      segment: state.table.segment,
    };
    return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  const table = tableReducer(
    state.table,
    use.effect === 'destroy' ? { type: 'move', id: use.id, to: 'discard' } : { type: 'setStopped', ids: [use.id], stopped: true }
  );
  if (table === state.table) return state;
  const entry: LogEntry = {
    kind: 'chargeCorrected',
    target: charge.target,
    card: charge.card,
    from: charge.cost,
    to: Math.max(0, charge.cost - use.amount),
    source: use.title,
    used: { id: use.id, name: cardName(state.table, use.id), effect: use.effect },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// A `discardTop` choice (#1744): the play's charge must offer it, under `source`, and not have taken it, and
// the draw deck must hold as many cards as it discards. The top cards go to the discard pile, top first, and
// the cost becomes the choice's, in one `chargeCorrected` entry that names them, whose undo snapshot is the
// table before the discard.
function discardForChargeState(state: GameState, action: { target: ChargeTarget; source: string }): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  const choice = charge?.source?.choice;
  const n = choiceDiscardTop(choice);
  if (!charge || charge.choiceTaken || charge.source?.title !== action.source || !n || choice?.cost === undefined) return state;
  const top = state.table.drawDeck.slice(0, n);
  if (top.length < n) return state;
  const correction = chargeCorrectionEntry(state, { target: action.target, cost: choice.cost, source: action.source });
  if (!correction) return state;
  const table = top.reduce((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), state.table);
  const entry = { ...correction, discarded: top.map((c) => cardName(state.table, c.id)) } as LogEntry;
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The entry of a dismiss of a pending discount (#1656), or null when no pending discount of the
// current turn came from the play at `target`.
function discountDismissedEntry(state: GameState, action: { target: ChargeTarget }): LogEntry | null {
  const discount = pendingDiscountsOf(state.log, state.table.turn).find((d) => sameTarget(d.origin, action.target));
  if (!discount) return null;
  return {
    kind: 'discountDismissed',
    target: { ...discount.origin },
    source: discount.title,
    turn: state.table.turn,
    segment: state.table.segment,
  };
}

// The charge of the play that moved the resolving event in (#1728): the last move into the resolving zone
// in the effective log. The zone holds one card and a move is the one way in, and undo drops the later
// entries, so that move is this card's. Null when that move charged nothing, outside play and draw.
function resolvingPlayOf(log: LogEntry[], name: string): ChargeTarget | null {
  return resolvingMoveOf(log, name)?.target ?? null;
}

// The last move into the resolving zone in the effective log (#1764), with its charge, or null with none.
function resolvingMoveOf(log: LogEntry[], name: string): { target: ChargeTarget | null; fromDiscard: boolean } | null {
  const effective = effectiveLog(log);
  for (let i = effective.length - 1; i >= 0; i--) {
    const entry = effective[i];
    if (entry.kind !== 'move') continue;
    for (let m = entry.moves.length - 1; m >= 0; m--) {
      const move = entry.moves[m];
      if (move.to.kind !== 'resolving') continue;
      const c = move.cards.lastIndexOf(name);
      const cost = c >= 0 ? moveCosts(move)?.[c] : null;
      return { target: typeof cost === 'number' ? { entry: i, move: m, card: c } : null, fromDiscard: move.from.kind === 'discard' };
    }
  }
  return null;
}

// Whether the resolving event was recalled (#1764): the play that moved it in, the last move into the
// resolving zone in the effective log, came from the discard pile and was charged. A Recall play is the one
// charged move from the discard pile into the zone, so an undo, a redo and a reload agree.
export function resolvingRecalled(state: { table: TableState; log: LogEntry[] }): boolean {
  const event = state.table.resolving;
  if (!event) return false;
  const move = resolvingMoveOf(state.log, cardName(state.table, event.id));
  return !!move?.fromDiscard && move.target !== null;
}

// The end of a resolve model's last step: the event goes to the discard pile, and a recalled one (#1764) is
// then removed from the game there, as Resolved → Remove from game leaves it.
function finishResolving(table: TableState, id: string, recalled: boolean): TableState {
  const discarded = tableReducer(table, { type: 'move', id, to: 'discard' });
  return recalled && discarded !== table ? tableReducer(discarded, { type: 'setRemovedFromGame', ids: [id], removedFromGame: true }) : discarded;
}

const eventWent = (entry: { removed?: unknown }): string =>
  entry.removed === true ? 'was removed from the game' : 'went to the discard pile';

// A Cancel of the resolving event (#1728): it goes to the end of the hand, uncharged, and the entry names
// its play's charge, which the effective log then reads as no play. Nothing resolving changes nothing.
function cancelResolvingState(state: GameState): GameState {
  const event = state.table.resolving;
  if (!event) return state;
  // A recalled event (#1764) goes back to the end of the discard pile, not marked removed.
  const recalled = resolvingRecalled(state);
  const table = tableReducer(state.table, { type: 'move', id: event.id, to: recalled ? 'discard' : 'hand' });
  if (table === state.table) return state;
  const card = cardName(state.table, event.id);
  const target = resolvingPlayOf(state.log, card);
  const entry: LogEntry = {
    kind: 'playCancelled',
    card,
    ...(target ? { target } : {}),
    ...(recalled ? { returnedTo: 'discard' as const } : {}),
    turn: table.turn,
    segment: table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The stage of the resolving event's resolve model (#1739, #1863), derived from the log so an undo and a reload
// agree: the number of stage records of this event after the latest move of a card into the resolving zone, a
// `resolveDrew` of before #1863 counting as the first of These Are The Voyages' two. Null when nothing resolves,
// the event has no model, or every stage is done.
export function resolveStageOf(state: { table: TableState; log: LogEntry[] }): EffectStage | null {
  const event = state.table.resolving;
  if (!event) return null;
  const name = cardName(state.table, event.id);
  const model = resolveModelOf(name);
  if (!model) return null;
  let done = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'effectStep' || entry.kind === 'resolveDrew') {
      if (entry.event !== name || (entry.kind === 'effectStep' && entry.ended)) break;
      done++;
      continue;
    }
    if (
      entry.kind === 'resolveBottom' ||
      entry.kind === 'resolveDiscardDraw' ||
      entry.kind === 'resolveDownloaded' ||
      entry.kind === 'resolveExchanged' ||
      entry.kind === 'playCancelled'
    )
      break;
    if (entry.kind === 'move' && entry.moves.some((m) => m.to.kind === 'resolving')) break;
  }
  return resolveStagesOf(model)[done] ?? null;
}

// The input of a stage (#1863), the fields of the `effectStep` action.
export interface EffectStepInput {
  count?: number;
  personnelId?: string;
  ids?: string[];
  take?: string[];
  bottom?: string[];
  /** The examined cards an examine puts back on top (#2017), the first on the very top. */
  top?: string[];
  shipId?: string;
  handId?: string;
  tableId?: string;
  order?: string[];
  ruleWarnings?: RuleWarning[];
  /** The skill a `chooseSkill` step records (#1837). */
  skill?: string;
  /** The affiliation a `chooseAffiliation` step picks (#2025), lowercased; absent when none qualifies. */
  affiliation?: string;
  /** The mission slot a `placeShip` step puts the ship at (#2021); absent for a step with no effect. */
  missionIndex?: number;
  /** The card title a `nameCard` step records (#2024). */
  name?: string;
  /** The place of the option a `chooseOne` step picks (#2018). */
  option?: number;
}

// The effect a stage applies to (#1863): the resolving event when one resolves, as the page shows it, otherwise
// a pending ability of a card, and its current stage. The pending abilities are tried in turn
// (`PENDING_ABILITIES`): the order in progress (#1866, the orders segment), then the "when you play" effect (play
// and draw). A new kind of ability, such as a trigger, joins that list with its own `pending` reader.
type EffectSubject =
  | { kind: 'resolving'; event: CardInstance; name: string; stage: EffectStage; last: boolean }
  | { kind: 'play'; pending: PendingPlayEffect; stage: EffectStage }
  | { kind: 'order'; pending: PendingOrder; stage: EffectStage }
  | { kind: 'trigger'; pending: PendingTrigger; stage: EffectStage };

// What `runStage` runs: an effect's stage, or a stage of a mission's spend of counters (#2098) at the mission `slot`.
type StageSubject = EffectSubject | { kind: 'spend'; slot: number; stage: EffectStage };

type PendingSubjectReader = (state: { table: TableState; log: LogEntry[] }) => EffectSubject | null;

const PENDING_ABILITIES: PendingSubjectReader[] = [
  (state) => {
    const pending = pendingOrderOf(state);
    return pending ? { kind: 'order', pending, stage: pending.stage } : null;
  },
  (state) => {
    const pending = pendingPlayEffectOf(state);
    return pending ? { kind: 'play', pending, stage: pending.stage } : null;
  },
  (state) => {
    const pending = pendingTriggerOf(state);
    return pending ? { kind: 'trigger', pending, stage: pending.stage } : null;
  },
];

export function effectSubjectOf(state: { table: TableState; log: LogEntry[] }): EffectSubject | null {
  const event = state.table.resolving;
  if (event) {
    const stage = resolveStageOf(state);
    const model = resolveModelOf(cardName(state.table, event.id));
    if (!stage || !model) return null;
    return { kind: 'resolving', event, name: cardName(state.table, event.id), stage, last: stage.index === resolveStagesOf(model).length - 1 };
  }
  for (const read of PENDING_ABILITIES) {
    const subject = read(state);
    if (subject) return subject;
  }
  return null;
}

/** The name a record gives the stage led by `step` (#1863). */
export const recordStepName = (step: EffectStep): EffectRecordStepName =>
  step.kind === 'discardFromHand' || step.kind === 'discardTop'
    ? 'discard'
    : step.kind === 'bottomFromHand'
      ? 'bottom'
      : step.kind === 'chooseSkill'
        ? 'choose'
        : step.kind === 'chooseAffiliation'
          ? 'affiliation'
        : step.kind === 'nameCard'
          ? 'name'
        : step.kind === 'fromDiscardToDeck'
          ? 'fromDiscard'
        : step.kind === 'destroyEvent'
          ? 'destroy'
        : step.kind === 'removeDilemma'
          ? 'remove'
        : step.kind === 'placeShip'
          ? 'place'
        : step.kind === 'takeNamedDilemmas'
          ? 'takeDilemmas'
        : step.kind === 'revealRemoveDilemmas'
          ? 'revealDilemmas'
        : step.kind === 'chooseOne'
          ? 'option'
        : step.kind === 'changeDraw' || step.kind === 'changeSpend' || step.kind === 'drawToSpend'
          ? 'attemptChange'
        : step.kind === 'overcomeDilemmaToPile'
          ? 'overcomeToPile'
        : step.kind === 'exchangeOvercomeDilemma'
          ? 'exchangeDilemma'
        : step.kind === 'searchDilemmaPile'
          ? 'searchDilemmas'
          : step.kind;

// Whether the player commands a personnel that passes `test`, stopped or not, never the brig (#2152): "If you command a
// [Fut] or [Pa] personnel".
export const commandsPersonnel = (table: TableState, test: DownloadTest[]): boolean =>
  personnelCandidateGroups(table).some((g) => g.cards.some((c) => downloadTakes({ test }, c.card.card)));

// Draws up to `wanted` cards free, as many as the draw deck holds, and gives the real count, 0 included.
function drawFree(table: TableState, wanted: number): { table: TableState; count: number } {
  let count = 0;
  while (count < wanted) {
    const next = tableReducer(table, { type: 'drawCard', from: 'drawDeck', to: 'hand' });
    if (next === table) break;
    table = next;
    count++;
  }
  return { table, count };
}

// Applies the steps of a stage in order (#1863), checked against the table as each per-kind reducer before it
// checked them: null when the input does not fit the stage, so a stale dispatch changes nothing. The first step
// reads the input; the automatic steps after it read only what came before. A download played aboard the played
// ship (#1811) gives its charged move as `played`, which joins the play's entry.
function runStage(
  state: GameState,
  subject: StageSubject,
  input: EffectStepInput
): { table: TableState; record: EffectStepRecord; played?: Extract<TableAction, { type: 'move' }> } | null {
  const start = state.table;
  let table = start;
  let record: EffectStepRecord | null = null;
  let picked: CardInstance | undefined;
  let toTop: string | undefined;
  let played: Extract<TableAction, { type: 'move' }> | undefined;
  // The cards the stage's download took, for a `discardTop` after it (#1904).
  let downloaded: CardInstance[] = [];
  const tail: EffectStepTail = {};
  const completedMissions = start.missions.filter((s) => s.completed === true).length;
  const anyCompleted = completedMissions > 0;
  for (const [i, step] of subject.stage.steps.entries()) {
    const lead = i === 0;
    if (step.kind === 'draw') {
      const count = step.count;
      let wanted: number;
      let personnel: { personnel: string; personnelCost: number } | null = null;
      if (count.kind === 'upTo') {
        if (typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
        wanted = drawUpToCount(count.count, input.count, table.drawDeck.length);
      } else if (count.kind === 'personnelCost') {
        const chosen = personnelCandidateGroups(table)
          .flatMap((g) => g.cards)
          .find((c) => c.id === input.personnelId);
        if (!chosen) return null;
        wanted = printedCost(chosen.card.card);
        picked = chosen.card;
        personnel = { personnel: chosen.name, personnelCost: wanted };
      } else {
        // A count per mission (#2148) reads the missions as the stage starts.
        const reader = count.kind === 'perMission' ? tableViewOf(table) : undefined;
        wanted = drawWanted(count, { anyCompleted, pickedIcons: (icon) => cardHasIcon(picked?.card, icon), reader }) ?? 0;
      }
      const drawn = drawFree(table, wanted);
      table = drawn.table;
      // "Make each player draw a card" (#2175, U.S.S. Oberth): the bot has no hand or draw deck, so its draw has no effect.
      const botNoEffect = step.eachPlayer && table.opponent === 'bot' ? { botNoEffect: true as const } : {};
      if (lead) record = { step: 'draw', count: drawn.count, ...(personnel ?? {}), ...botNoEffect };
      // A draw after a pick of an icon (#1746) names no draw when the pick had none.
      else if (count.kind !== 'ifPickedIcon' || wanted > 0) tail.drew = drawn.count;
      continue;
    }
    if (step.kind === 'revealHand') {
      // Briori Sector (#2175): the solo table has no opponent to see the hand, so the log names it.
      if (lead) record = { step: 'revealHand', cards: table.hand.map((c) => cardName(table, c.id)) };
      continue;
    }
    if (step.kind === 'shuffle') {
      // "If you do not reveal an interrupt, you may shuffle your hand into your deck" (#2175, Briori Sector): refused
      // while the hand holds one, and the player ends the stage.
      if (step.unlessHandHolds && table.hand.some((c) => String(c.card?.type ?? '').toLowerCase() === step.unlessHandHolds)) return null;
      // "Shuffle your hand into your deck" (#2148): the hand joins the draw deck before the shuffle.
      const hand = step.withHand ? table.hand.length : undefined;
      if (step.withHand) table = { ...table, drawDeck: [...table.drawDeck, ...table.hand], hand: [] };
      table = tableReducer(table, { type: 'shuffle', location: step.pile ?? 'drawDeck', ...(input.order ? { order: input.order } : {}) });
      if (step.pile) tail.dilemmaPileShuffled = true;
      // The record of a shuffle with the hand says it.
      else if (!step.withHand) tail.shuffled = true;
      if (lead) record = { step: 'shuffle', ...(hand !== undefined ? { hand } : {}) };
      continue;
    }
    if (step.kind === 'changeDraw' || step.kind === 'changeSpend') {
      // Temporal Delineation (#2152): "If you command a [Fut] or [Pa] personnel, you may also spend one extra": with no
      // such personnel the stage is refused, and the player ends it.
      if (step.kind === 'changeSpend' && step.ifCommands && !commandsPersonnel(table, step.ifCommands)) return null;
      // "plus or minus any modifiers, minimum 0" (Glossary › attempting missions, 2.b, p. 16). With no attempt in
      // progress the step has no effect.
      const attempt = table.attempt;
      if (attempt) {
        const field = step.kind === 'changeDraw' ? 'draw' : 'spend';
        table = { ...table, attempt: { ...attempt, [field]: Math.max(0, attempt[field] + step.n) } };
        if (step.kind === 'changeDraw') tail.drawChange = (tail.drawChange ?? 0) + step.n;
        else tail.spendChange = (tail.spendChange ?? 0) + step.n;
      }
      if (lead) record = { step: 'attemptChange' };
      continue;
    }
    if (step.kind === 'overcomeDilemmaToPile') {
      // Shran In Archer's Debt (#2166): the dilemma the trigger's event named, while it is beneath a mission, "an
      // overcome dilemma" (Glossary › dilemma), to the bottom of the dilemma pile, face up. Elsewhere it stays.
      const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
      const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
      const slot = id === undefined ? -1 : table.missions.findIndex((m) => m.underMission.some((c) => c.id === id));
      const moved = slot >= 0 ? tableReducer(table, { type: 'move', id: id!, to: 'dilemmaPile', position: 'bottom' }) : table;
      const went = moved !== table ? { card: cardName(table, id!), mission: missionName(table, slot) } : {};
      table = moved;
      if (lead) record = { step: 'overcomeToPile', ...went };
      continue;
    }
    if (step.kind === 'exchangeOvercomeDilemma') {
      // The Trial Never Ended (#2170): "exchange that dilemma with the top card of its owner's dilemma pile. (The new
      // dilemma is overcome.)" The faced dilemma the trigger's event named goes on top of the dilemma pile, face down,
      // and the card that was on top beneath the attempted mission, overcome in its place; the faced one is not. The
      // top card is read before either move. In a bot game the Resolve of the faced dilemma ends there: its overcome,
      // and any action after it, never happens, so its reveal snapshot is resolved. The new dilemma gets no "about to
      // be overcome" offer of its own (the owner's answer 5 on #2087): it is beneath the mission at once.
      const used = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
      const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
      const attempt = table.attempt;
      const top = table.dilemmaPile[0];
      let went = {};
      if (attempt && id !== undefined && top && table.dilemmaStack.some((c) => c.id === id)) {
        const under: MoveTarget = { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' };
        const took = tableReducer(table, { type: 'move', id: top.id, to: under });
        const put = tableReducer(took, { type: 'move', id, to: 'dilemmaPile', position: 'top' });
        if (took === table || put === took) return null;
        const snapshot = put.attempt?.revealSnapshot;
        table = snapshot?.dilemmaId === id && !snapshot.resolved ? { ...put, attempt: { ...put.attempt!, revealSnapshot: { ...snapshot, resolved: true } } } : put;
        went = { card: cardName(start, id), took: cardName(start, top.id), mission: missionName(start, attempt.missionIndex) };
      }
      if (lead) record = { step: 'exchangeDilemma', ...went };
      continue;
    }
    if (step.kind === 'unchosenOnThis' || step.kind === 'examineUnchosen') {
      if (!lead || subject.kind !== 'trigger') return null;
      const candidates = unchosenCandidatesOf({ ...state, table }, subject.pending);
      if (step.kind === 'examineUnchosen') {
        // Cold Calculations (#2177): nothing moves, and the record counts the dilemmas the panel showed.
        record = { step: 'examineUnchosen', count: candidates.length };
        continue;
      }
      // Storage Compartment, Heightened Perception (#2177): the picked unchosen dilemmas, from the dilemma pile onto the
      // trigger's card, which must still be in the core.
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const max = step.upTo === 'any' ? candidates.length : step.upTo;
      const source = subject.pending.instance;
      if (ids.length !== input.ids.length || ids.length > max || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
      if (ids.length && (!source || !table.core.some((c) => c.id === source.id))) return null;
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: { zone: 'on', targetId: source!.id } }), table);
      record = { step: 'unchosenOnThis', cards: ids.map((id) => cardName(start, id)) };
      continue;
    }
    if (step.kind === 'discardTop') {
      // Quintessence (#1904): as many as the printed cost of the card the download took, as the draw deck holds.
      const wanted = downloaded.reduce((sum, c) => sum + printedCost(c.card), 0);
      const top = table.drawDeck.slice(0, wanted);
      table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), table);
      tail.discardedTop = top.length;
      continue;
    }
    if (!lead) return null;
    if (step.kind === 'drawToSpend') {
      // I Don't Like to Lose (#2152): k from 0 to `upTo`, capped at the draw, off the draw and onto the spend.
      if (typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
      const attempt = table.attempt;
      const k = attempt ? drawToSpendCount(step.upTo, input.count, attempt.draw) : 0;
      if (attempt && k > 0) {
        table = { ...table, attempt: { ...attempt, draw: attempt.draw - k, spend: attempt.spend + k } };
        tail.drawChange = -k;
        tail.spendChange = k;
      }
      record = { step: 'attemptChange' };
      continue;
    }
    if (step.kind === 'searchDilemmaPile') {
      // Not Easily Avoided (#2152): one dilemma of the pile aside, the rest shuffled in the order the action carries,
      // then the chosen one on top. An empty pile takes no pick.
      const ids = Array.isArray(input.ids) ? input.ids : [];
      const chosen = ids.length === 1 ? table.dilemmaPile.find((c) => c.id === ids[0]) : undefined;
      if (table.dilemmaPile.length ? !chosen : ids.length) return null;
      const order = input.order?.filter((id) => id !== chosen?.id);
      table = tableReducer(table, { type: 'shuffle', location: 'dilemmaPile', ...(order ? { order: chosen ? [chosen.id, ...order] : order } : {}) });
      if (chosen && table.dilemmaPile[0]?.id !== chosen.id) {
        const rest = table.dilemmaPile.filter((c) => c.id !== chosen.id);
        table = { ...table, dilemmaPile: [table.dilemmaPile.find((c) => c.id === chosen.id)!, ...rest] };
      }
      record = { step: 'searchDilemmas', ...(chosen ? { card: cardName(start, chosen.id) } : {}) };
      continue;
    }
    if (step.kind === 'discardFromHand' || step.kind === 'bottomFromHand') {
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      // A discard with a test (#1904, Six of Ten) takes only the cards of the hand that pass it.
      const allowed = step.kind === 'discardFromHand' ? discardableFromHand(step, table.hand) : table.hand;
      const n = handCount(step, allowed.length);
      if (ids.length !== input.ids.length || ids.length !== n || !ids.every((id) => allowed.some((c) => c.id === id))) return null;
      // An empty hand blocks a discard the rest of its stage depends on (#1745): the discard is the cost of the draw.
      if (step.kind === 'discardFromHand' && n === 0 && subject.stage.steps.length > 1) return null;
      // A discard with a test is the cost of the stages after it (#1904, Six of Ten): with no such card, the player skips.
      if (step.kind === 'discardFromHand' && n === 0 && step.test) return null;
      if (step.kind === 'discardFromHand') {
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
        record = { step: 'discard', cards: ids.map((id) => cardName(start, id)) };
      } else {
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), table);
        record = { step: 'bottom', count: n };
      }
      continue;
    }
    if (step.kind === 'examine') {
      // A `'bottomOrdered'` examine takes no `top`, a `'topOrdered'` one no `bottom` (#2017).
      const toTop = input.top ?? [];
      const toBottom = input.bottom ?? (step.rest === 'bottomOrdered' ? undefined : []);
      if (!Array.isArray(input.take) || !Array.isArray(toBottom) || !Array.isArray(toTop)) return null;
      if ((step.rest === 'bottomOrdered' && toTop.length) || (step.rest === 'topOrdered' && toBottom.length)) return null;
      const top = table.drawDeck.slice(0, examineCount(step, table.drawDeck.length));
      const ids = [...input.take, ...toTop, ...toBottom];
      if (new Set(ids).size !== ids.length || ids.length !== top.length || !top.every((c) => ids.includes(c.id))) return null;
      const max = examineTakeMax(step, costFactsOf(table, []));
      const examined = top.map((c) => c.card);
      if (input.take.length > max || input.take.length < examineTakeMin(step, examined, max)) return null;
      const byId = new Map(top.map((c) => [c.id, c]));
      if (!input.take.every((id) => examineTakes(step, byId.get(id)!.card))) return null;
      const taken = input.take.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), table);
      // A move to the top within the draw deck reorders it, so the last of `top` goes first and its first ends on top.
      const onTop = [...toTop].reverse().reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'top' }), taken);
      table = toBottom.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), onTop);
      record = {
        step: 'examine',
        taken: input.take.map((id) => cardName(start, id)),
        bottom: toBottom.length,
        ...(step.rest === 'bottomOrdered' ? {} : { top: toTop.length }),
      };
      continue;
    }
    if (step.kind === 'download') {
      const shuffles = subject.stage.steps.some((s) => s.kind === 'shuffle');
      const unshuffled = shuffles ? {} : { shuffled: false };
      if (step.of.kind === 'copyOfCommanded') {
        // Second Edition (#1746): a personnel the player commands with a copy in the draw deck (`downloadCopyOf`).
        const copy = input.personnelId ? downloadCopyOf(table, input.personnelId) : null;
        if (!copy) return null;
        picked = findInstanceAnywhere(table, input.personnelId!)?.instance;
        const next = tableReducer(table, { type: 'move', id: copy.id, to: 'hand' });
        if (next === table) return null;
        table = next;
        record = { step: 'download', cards: [cardName(start, copy.id)], copyOf: cardName(start, input.personnelId!), ...unshuffled };
        continue;
      }
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const most = step.to.kind === 'hand' || step.to.kind === 'coreAndDiscard' ? downloadMost(step.upTo, { completed: completedMissions }) : 1;
      if (ids.length !== input.ids.length || ids.length === 0 || ids.length > most) return null;
      const byId = new Map(table.drawDeck.map((c) => [c.id, c]));
      const of = step.of;
      if (!ids.every((id) => byId.has(id) && downloadTakes(of, byId.get(id)!.card))) return null;
      const names = ids.map((id) => cardName(start, id));
      downloaded = ids.map((id) => byId.get(id)!);
      if (step.to.kind === 'hand' || step.to.kind === 'drawDeckTop') {
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), table);
        // On top of the draw deck (#1811): after the shuffle of its stage.
        if (step.to.kind === 'drawDeckTop') toTop = ids[0];
        record = { step: 'download', cards: names, ...(step.to.kind === 'drawDeckTop' ? { placed: 'on top of the draw deck' } : {}), ...unshuffled };
        continue;
      }
      if (step.to.kind === 'coreAndDiscard') {
        // Kreetassa (#2175): "Place one in your core and discard the other." The first pick into the core.
        const [kept, other] = ids;
        table = tableReducer(table, { type: 'move', id: kept, to: 'core' });
        if (other) table = tableReducer(table, { type: 'move', id: other, to: 'discard' });
        record = { step: 'download', cards: names, placed: 'in the core', ...(other ? { discarded: names[1] } : {}), ...unshuffled };
        continue;
      }
      if (step.to.kind === 'thisAwayTeam') {
        // A mission's spend (#2098): into the away team of the mission whose spend runs, "place him or her on this planet".
        if (subject.kind !== 'spend') return null;
        const slot = subject.slot;
        table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: { zone: 'missionPile', missionIndex: slot, pile: 'awayTeam' } }), table);
        record = { step: 'download', cards: names, placed: 'into its away team', ...unshuffled };
        continue;
      }
      if (step.to.kind === 'onThis') {
        // NX-Prototype (#2153): placed on the trigger's own card, "download a Damage card and place it on this ship".
        const holder = subject.kind === 'trigger' ? subject.pending.instance : null;
        if (!holder || !findInstanceAnywhere(table, holder.id)) return null;
        const placed = tableReducer(table, { type: 'move', id: ids[0], to: { zone: 'on', targetId: holder.id } });
        if (placed === table) return null;
        table = placed;
        record = { step: 'download', cards: names, placed: `on ${cardName(start, holder.id)}`, ...unshuffled };
        continue;
      }
      if (subject.kind !== 'play') return null;
      const ship = downloadPlaceShipsOf(table, subject.pending, step.to).find((sh) => sh.id === input.shipId);
      if (!ship) return null;
      const cost = downloadPlayCost(step.to, printedCost(byId.get(ids[0])!.card));
      const move: Extract<TableAction, { type: 'move' }> = {
        type: 'move',
        id: ids[0],
        to: { zone: 'crew', shipId: ship.id },
        ...(cost !== null && step.to.kind === 'playAboardThis'
          ? { cost, costSource: { title: subject.pending.model.title, reason: `played aboard this ship at cost −${step.to.discount}` } }
          : {}),
        ...(cost !== null && input.ruleWarnings?.length ? { ruleWarnings: input.ruleWarnings } : {}),
      };
      const boarded = tableReducer(table, move);
      if (boarded === table) return null;
      table = boarded;
      if (cost !== null) played = move;
      record = { step: 'download', cards: names, ...(cost === null ? { placed: `aboard ${cardName(start, ship.id)}` } : {}), ...unshuffled };
      continue;
    }
    if (step.kind === 'fromDiscardToDeck') {
      // Three of Nine Tactician Drone (#2015): 0 to `upTo` cards of the discard pile, each to the draw deck, which the
      // `shuffle` after it shuffles.
      // U.S.S. Phoenix (#2197): into the hand, one of the cards that pass the test while one is there.
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const candidates = fromDiscardCandidates(table, step);
      const allowed = new Set(candidates.map((c) => c.id));
      if (ids.length !== input.ids.length || ids.length > step.upTo || !ids.every((id) => allowed.has(id))) return null;
      if (step.to === 'hand' && !ids.length && candidates.length) return null;
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: step.to === 'hand' ? 'hand' : 'drawDeck' }), table);
      record = { step: 'fromDiscard', cards: ids.map((id) => cardName(start, id)), ...(step.to === 'hand' ? { to: 'hand' as const } : {}) };
      continue;
    }
    if (step.kind === 'chooseSkill') {
      // Renewal Scroll (#1837): one skill of the card the order's cost placed on its card, kept on that card.
      if (subject.kind !== 'order' || typeof input.skill !== 'string') return null;
      if (!chooseSkillOptions(table, subject.pending.id, step).includes(input.skill)) return null;
      table = tableReducer(table, { type: 'setNamed', id: subject.pending.id, named: input.skill });
      record = { step: 'choose', skill: input.skill };
      continue;
    }
    if (step.kind === 'chooseAffiliation') {
      // Mitena Haro Planted Observer (#2025): an affiliation of `chooseAffiliationOptions`, kept on the order's card. With
      // none to pick the step takes no pick, and executing the order again ends the earlier effect.
      if (subject.kind !== 'order') return null;
      const options = chooseAffiliationOptions(table, step);
      if (options.length === 0 ? input.affiliation !== undefined : typeof input.affiliation !== 'string' || !options.includes(input.affiliation)) {
        return null;
      }
      table = tableReducer(table, { type: 'setKeptAffiliation', id: subject.pending.id, ...(input.affiliation ? { affiliation: input.affiliation } : {}) });
      record = { step: 'affiliation', card: cardName(start, subject.pending.id), ...(input.affiliation ? { affiliation: input.affiliation } : {}) };
      continue;
    }
    if (step.kind === 'chooseOne') {
      // Two of Nine Transtator Drone (#2018): the choice changes no card; the option's steps are the stages after it.
      if (subject.kind !== 'order' || !isIndex(input.option)) return null;
      const option = step.options[input.option];
      if (!option) return null;
      record = { step: 'option', option: input.option, text: option.text };
      continue;
    }
    if (step.kind === 'removeDamage') {
      // B'Elanna Torres Straightforward Engineer (#2019): one Damage card on her ship, to the discard pile, a
      // dilemma to the bottom of the dilemma pile, face up (Other Important Rules › Damage, p. 14). With no
      // candidate the step takes no pick and changes nothing: "you may take that action even if it will have no
      // effect" (Glossary › actions › Effects, p. 15). A trigger's ship (#2188) is its source: the ship of the removal
      // of damage at a headquarters, or a ship at Tellarite Cargo Lane's mission. In a bot game the dilemma pile is the
      // bot's, the owner of every dilemma on the table.
      if ((subject.kind !== 'order' && subject.kind !== 'trigger') || !Array.isArray(input.ids)) return null;
      const sourceId = subject.kind === 'order' ? subject.pending.id : subject.pending.target.source;
      const ships = removeDamageShipsOf(table, sourceId, step);
      const candidates = removeDamageCandidates(table, sourceId, step);
      if (candidates.length === 0) {
        if (input.ids.length !== 0) return null;
        record = { step: 'removeDamage', ...(ships.length === 1 ? { ship: cardName(start, ships[0].id) } : {}) };
        continue;
      }
      const card = input.ids.length === 1 ? candidates.find((c) => c.id === input.ids![0]) : undefined;
      if (!card) return null;
      const ship = ships.find((sh) => (sh.placedOn ?? []).some((c) => c.id === card.id));
      const shipName = ship ? { ship: cardName(start, ship.id) } : {};
      const dilemma = String(card.card?.type ?? '').toLowerCase() === 'dilemma';
      const next = tableReducer(table, dilemma ? { type: 'move', id: card.id, to: 'dilemmaPile', position: 'bottom' } : { type: 'move', id: card.id, to: 'discard' });
      if (next === table) return null;
      table = next;
      record = { step: 'removeDamage', card: cardName(start, card.id), ...shipName, to: dilemma ? 'dilemmaPile' : 'discard' };
      continue;
    }
    if (step.kind === 'nameCard') {
      // Data From the City of Rateg, Roger Korby (#2024): a card title, kept on the order's card, or on the played card
      // of a "when you play" effect (#1789). A dilemma, or a dilemma or an event, may be any title, as the named dilemma of a
      // `nameDilemma` cost choice; a commanded personnel must be one of `nameCardTitles`. A trigger's name is kept on its
      // source card, Sendrii System's on the mission card (#2150).
      if ((subject.kind !== 'order' && subject.kind !== 'play' && subject.kind !== 'trigger') || typeof input.name !== 'string') return null;
      const named = input.name.trim();
      if (!named) return null;
      if (step.of.kind === 'commandedPersonnel' && !nameCardTitles(table, step.of).includes(named)) return null;
      const holder = subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
      table = tableReducer(table, { type: 'setNamed', id: holder, named });
      record = { step: 'name', named };
      continue;
    }
    if (step.kind === 'killRandom') {
      // Empok Nor Deadly Salvage (#2185): the personnel the page rolled among those about to face the dilemma
      // (`faceKillCandidatesOf`), to the discard pile. With none to kill the stage kills no one.
      const candidates = faceKillCandidatesOf(table);
      const ids = Array.isArray(input.ids) ? input.ids : [];
      if (candidates.length && (ids.length !== 1 || !candidates.includes(ids[0]))) return null;
      if (candidates.length) table = tableReducer(table, { type: 'move', id: ids[0], to: 'discard' });
      if (lead) record = { step: 'killRandom', cards: candidates.length ? [cardName(start, ids[0])] : [] };
      continue;
    }
    if (step.kind === 'unstop') {
      // Furel Resistance Scout (#2020): from 0 to `upTo` distinct candidates (`unstopCandidates`), unstopped in one
      // `setStopped`. A pick of none is a use that unstops no one.
      // A trigger's (#2197) reads the place its use recorded; `each` takes every candidate, with no pick.
      if (subject.kind !== 'order' && subject.kind !== 'trigger') return null;
      const candidates = subject.kind === 'order' ? unstopCandidates(table, step, subject.pending.id) : triggerUnstopCandidatesOf(state, subject.pending, step);
      const picked = step.each ? candidates.map((c) => c.id) : input.ids;
      if (!Array.isArray(picked)) return null;
      const ids = [...new Set(picked)];
      const allowed = new Map(candidates.map((c) => [c.id, c]));
      const most = step.pairedWith ? step.upTo * 2 : step.each ? candidates.length : step.upTo;
      if (ids.length !== picked.length || ids.length > most || !ids.every((id) => allowed.has(id))) return null;
      if (!pairedPickFits(step, ids.map((id) => allowed.get(id)!.card))) return null;
      if (ids.length) table = tableReducer(table, { type: 'setStopped', ids, stopped: false });
      record = { step: 'unstop', cards: ids.map((id) => cardName(start, id)) };
      continue;
    }
    if (step.kind === 'destroyEvent') {
      // "Destroy an event." (#2014): one event in play to the discard pile, the cards placed on it with it. With no
      // event in play the stage takes no pick and destroys nothing.
      if (!Array.isArray(input.ids)) return null;
      const candidates = destroyEventCandidates(table);
      if (!candidates.length) {
        if (input.ids.length) return null;
        record = { step: 'destroy', cards: [] };
        continue;
      }
      const [id] = input.ids;
      if (input.ids.length !== 1 || !candidates.some((c) => c.id === id)) return null;
      const next = tableReducer(table, { type: 'move', id, to: 'discard' });
      if (next === table) return null;
      table = next;
      record = { step: 'destroy', cards: [cardName(start, id)] };
      continue;
    }
    if (step.kind === 'exchangeTop') {
      // Seven of Nine Efficient Analyst (#2023): the picked hand card on top of the draw deck, the old top card into
      // the hand. The top card is read before either move, so the picked card is not taken straight back. With an
      // empty hand or draw deck the stage takes no pick and changes nothing (Glossary › actions › Effects, p. 15).
      if (table.hand.length === 0 || table.drawDeck.length === 0) {
        if (input.handId !== undefined) return null;
        record = { step: 'exchangeTop' };
        continue;
      }
      const fromHand = table.hand.find((c) => c.id === input.handId);
      if (!fromHand) return null;
      const top = table.drawDeck[0];
      const took = tableReducer(table, { type: 'move', id: top.id, to: 'hand' });
      const put = tableReducer(took, { type: 'move', id: fromHand.id, to: 'drawDeck', position: 'top' });
      if (took === table || put === took) return null;
      table = put;
      record = { step: 'exchangeTop', card: cardName(start, fromHand.id) };
      continue;
    }
    if (step.kind === 'removeDilemma') {
      // Borg Nanoprobes (#2013): one dilemma with no card on it, to the discard pile and then flagged, as the
      // `'remove'` op of `applyResolveChange` does: a move out of the discard pile clears the flag.
      if (!Array.isArray(input.ids) || input.ids.length !== 1) return null;
      const id = input.ids[0];
      if (!removableDilemmasOf(table).some((c) => c.id === id)) return null;
      const moved = tableReducer(table, { type: 'move', id, to: 'discard' });
      if (moved === table) return null;
      table = tableReducer(moved, { type: 'setRemovedFromGame', ids: [id], removedFromGame: true });
      record = { step: 'remove', removed: cardName(start, id) };
      continue;
    }
    if (step.kind === 'placeShip') {
      // Geordi La Forge Battleship Engineer (#2021): the ship the cost recorded, with its crew, to the ship row of a
      // mission of `placeShipMissionsOf`. A placement is no move, so the ship's used Range stays as it was. With no
      // ship or no mission, the stage takes no mission and places nothing.
      if (subject.kind !== 'order') return null;
      const shipId = subject.pending.ship;
      const missions = placeShipMissionsOf(table, step, shipId);
      if (!missions.length || !shipId) {
        if (input.missionIndex !== undefined) return null;
        record = { step: 'place' };
        continue;
      }
      const missionIndex = input.missionIndex;
      if (missionIndex === undefined || !missions.includes(missionIndex)) return null;
      const moved = tableReducer(table, { type: 'move', id: shipId, to: { zone: 'shipRow', missionIndex } });
      if (moved === table) return null;
      const placed: TableState = { ...moved };
      if (table.rangeUsed) placed.rangeUsed = table.rangeUsed;
      else delete placed.rangeUsed;
      table = placed;
      record = { step: 'place', ship: cardName(start, shipId), mission: cardName(start, table.missions[missionIndex].mission!.id) };
      continue;
    }
    if (step.kind === 'takeNamedDilemmas') {
      // Krim Thoughtful Tactician (#2026): a dilemma title, each copy of it in the bot's dilemma pile
      // beneath a completed mission (the player's pick when more than one), then the pile shuffled face down in the
      // order the action carries. With no completed mission no copy moves, and the pile is still shuffled.
      if (subject.kind !== 'order' || typeof input.name !== 'string') return null;
      const named = input.name.trim();
      // Any title is a name, as for `nameCard`'s dilemma: one with no copy in the pile takes none.
      if (!named) return null;
      const missions = completedMissionSlots(table);
      const missionIndex = missions.length === 1 && input.missionIndex === undefined ? missions[0] : input.missionIndex;
      if (missions.length ? missionIndex === undefined || !missions.includes(missionIndex) : input.missionIndex !== undefined) return null;
      const copies = missionIndex === undefined ? [] : namedDilemmaCopies(table, named);
      table = copies.reduce<TableState>(
        (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: missionIndex!, pile: 'underMission' } }),
        table,
      );
      table = tableReducer(table, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
      record = {
        step: 'takeDilemmas',
        named,
        cards: copies.map((c) => cardName(start, c.id)),
        ...(copies.length ? { mission: cardName(start, table.missions[missionIndex!].mission!.id) } : {}),
      };
      continue;
    }
    if (step.kind === 'revealRemoveDilemmas') {
      // Joachim Sensible Challenger (#2026): the reveal of `revealedDilemmasOf`, the matches removed from the game as
      // `removeDilemma` removes one, and the pile shuffled face down in the order the action carries.
      if (subject.kind !== 'order') return null;
      const { revealed, removed } = revealedDilemmasOf(table);
      for (const c of removed) {
        table = tableReducer(tableReducer(table, { type: 'move', id: c.id, to: 'discard' }), { type: 'setRemovedFromGame', ids: [c.id], removedFromGame: true });
      }
      table = tableReducer(table, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
      record = { step: 'revealDilemmas', cards: revealed.map((c) => cardName(start, c.id)), removed: removed.map((c) => cardName(start, c.id)) };
      continue;
    }
    if (step.kind === 'flipMission') {
      // Meridian, Neutral Sector (#2189): the trigger's source is the mission card of its slot, turned over by the same
      // table change as the table's flip of a mission, so the stage is one entry and one undo.
      if (subject.kind !== 'trigger') return null;
      const slot = table.missions.findIndex((m) => m.mission?.id === subject.pending.target.source);
      if (slot < 0) return null;
      table = tableReducer(table, { type: 'flipMission', id: subject.pending.target.source });
      record = { step: 'flipMission', mission: missionName(table, slot), flipped: !!table.missions[slot].mission?.flipped };
      continue;
    }
    if (step.kind === 'score') {
      const next = tableReducer(table, { type: 'adjustScore', delta: step.points });
      record = { step: 'score', points: next.score - table.score };
      table = next;
      continue;
    }
    if (step.kind === 'exchange') {
      // Vidiian Organ Bank (#1765): a personnel of the hand and one the player commands, unstopped, never the brig
      // (`exchangeCandidatesOf`). The table's goes to the hand (The Crossing's, #1826, to the discard pile), the
      // hand's to the end of the away team or crew the other left. No move is charged.
      const { hand, groups } = exchangeCandidatesOf(table, step.affiliation);
      const group = groups.find((g) => g.cards.some((c) => c.id === input.tableId));
      const fromHand = hand.find((c) => c.id === input.handId);
      const onTable = group?.cards.find((c) => c.id === input.tableId);
      if (!group || !fromHand || !onTable || !exchangeMatches(fromHand, onTable.card, step.affiliation)) return null;
      const replaced = step.replacedTo === 'discard';
      const to: MoveTarget = group.key.startsWith('crew-')
        ? { zone: 'crew', shipId: group.key.slice('crew-'.length) }
        : { zone: 'missionPile', missionIndex: Number(group.key.slice('awayTeam-'.length)), pile: 'awayTeam' };
      const left = tableReducer(table, { type: 'move', id: input.tableId!, to: replaced ? 'discard' : 'hand' });
      const joined = tableReducer(left, { type: 'move', id: input.handId!, to });
      if (left === table || joined === left) return null;
      table = joined;
      record = { step: 'exchange', fromHand: cardName(start, input.handId!), fromTable: cardName(start, input.tableId!), ...(replaced ? { replaced: true as const } : {}) };
      continue;
    }
  }
  if (toTop) table = tableReducer(table, { type: 'move', id: toTop, to: 'drawDeck', position: 'top' });
  if (!record) return null;
  const shuffledTail = record.step === 'download' ? {} : tail.shuffled ? { shuffled: true } : {};
  return { table, record: {
      ...record,
      ...(tail.drew !== undefined ? { drew: tail.drew } : {}),
      ...(tail.discardedTop !== undefined ? { discardedTop: tail.discardedTop } : {}),
      ...(tail.drawChange !== undefined ? { drawChange: tail.drawChange } : {}),
      ...(tail.spendChange !== undefined ? { spendChange: tail.spendChange } : {}),
      ...(tail.dilemmaPileShuffled ? { dilemmaPileShuffled: true as const } : {}),
      ...shuffledTail,
    }, ...(played ? { played } : {}) };
}

// The next stage of the effect being resolved (#1863). A resolving event's stage is one `effectStep` entry, and
// after its last stage the event goes to the discard pile (a recalled one, #1764, removed from the game). A
// "when you play" stage amends the play's entry (`withPlayEffectSteps`); a play aboard the played ship (#1811)
// adds its charged move to the play's entry, or after a correction of the charge is one move entry of its own
// whose `effectOf` holds the stage.
function effectStepState(state: GameState, input: EffectStepInput): GameState {
  const subject = effectSubjectOf(state);
  if (!subject) return state;
  const ran = runStage(state, subject, input);
  if (!ran) return state;
  if (subject.kind === 'resolving') {
    const recalled = subject.last && resolvingRecalled(state);
    const table = subject.last ? finishResolving(ran.table, subject.event.id, recalled) : ran.table;
    if (subject.last && table === ran.table) return state;
    const entry: LogEntry = {
      kind: 'effectStep',
      event: subject.name,
      step: ran.record,
      ...(subject.last ? { ended: true as const } : {}),
      ...(recalled ? { removed: true as const } : {}),
      turn: table.turn,
      segment: table.segment,
    };
    return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  if (subject.kind === 'order') return withOrderSteps(state, subject.pending, [ran.record], ran.table);
  if (subject.kind === 'trigger') return withTriggerSteps(state, subject.pending, [ran.record], ran.table);
  const { pending } = subject;
  if (!ran.played) return withPlayEffectSteps(state, pending, [ran.record], ran.table);
  const moves = moveEntry(state.table, [ran.played], false);
  const last = state.log[state.log.length - 1];
  // The play's own entry gains the move of the second play.
  if (pending.target.entry === state.log.length - 1 && last?.kind === 'move') {
    const amended = withPlayEffectSteps(state, pending, [ran.record], ran.table);
    const entry = amended.log[amended.log.length - 1];
    if (entry?.kind !== 'move') return state;
    return { ...amended, log: [...amended.log.slice(0, -1), { ...entry, moves: [...entry.moves, ...moves] }] };
  }
  // After a correction of the charge, one move entry of the second play holds the stage too.
  const condition = pending.steps.length === 0 && pending.condition ? { condition: pending.condition.status } : {};
  const entry: LogEntry = {
    kind: 'move',
    moves,
    effectOf: { target: { ...pending.target }, card: pending.name, effect: { ...condition, steps: [ran.record] } },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table: ran.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Whether an action carries a charge of the table (#1607), so the page shows its chip.
export function actionCharged(action: GameAction): boolean {
  if (action.type === 'missionSpend') return true;
  const actions = action.type === 'batch' ? action.actions : [action];
  return actions.some((a) => (a.type === 'move' || a.type === 'drawCard') && typeof a.cost === 'number');
}

// Whether an action carries a warning of the play rules (#1821), so the page shows its chip.
export function actionWarned(action: GameAction): boolean {
  if (action.type === 'effectStep') return !!action.ruleWarnings?.length;
  const actions = action.type === 'batch' ? action.actions : [action];
  return actions.some((a) => (a.type === 'move' || a.type === 'resolveDilemma' || a.type === 'drawCard') && !!a.ruleWarnings?.length);
}

// The warnings of the play rules an entry recorded (#1821), from its moves or its resolved dilemma's
// placement, malformed ones left out.
export function entryRuleWarnings(entry: LogEntry | undefined): RuleWarning[] {
  if (entry?.kind === 'move') return entry.moves.flatMap((m) => ruleWarningsIn(m.warnings));
  if (entry?.kind === 'dilemmaResolved' || entry?.kind === 'dilemmaContinued') return ruleWarningsIn(entry.warnings);
  if (entry?.kind === 'draw') return ruleWarningsIn(entry.warnings);
  return [];
}

// The records of a mission's spend (#2098), malformed ones left out.
const missionSpendRecords = (entry: Extract<LogEntry, { kind: 'missionSpend' }>): EffectStepRecord[] =>
  Array.isArray(entry.steps) ? entry.steps.filter(isEffectStepRecord) : [];

// The words of one record of a mission's spend, after "Spent 1 counter at …, and": "drew 2 cards", "downloaded Korrd
// Obsolete Consul into its away team". Its shuffle and a skipped stage add none.
function missionSpendClauses(s: EffectStepRecord): string[] {
  if ('skipped' in s) return [];
  if (s.step === 'draw') return [`drew ${cardsCountText(s.count)}`];
  if (s.step === 'download') return [`downloaded ${s.cards.length ? cardsText(s.cards) : 'a card'}${typeof s.placed === 'string' && s.placed ? ` ${s.placed}` : ''}`];
  if (s.step === 'shuffle') return [];
  return effectStageClauses(s);
}

// The label of a mission's spend in the chip and the list (#1754), "Invented Planet: draw 2", or the
// card a download took.
export const missionSpendLabel = (entry: Extract<LogEntry, { kind: 'missionSpend' }>): string => {
  const parts = missionSpendRecords(entry).flatMap((s) => ('skipped' in s ? [] : s.step === 'draw' ? [`draw ${s.count}`] : s.step === 'download' ? s.cards : []));
  return `${entry.mission}: ${parts.join(', ') || 'spend'}`;
};

/**
 * An offer of a mission's spend of counters (#1754, #2098): the slot of the mission, its name, its `spend` row, the
 * entries of this turn's plays that enabled it (for the charge chip; none for another condition), and, when a step
 * needs the player's choice, the cards it may pick.
 */
export interface SpendOffer {
  slot: number;
  mission: string;
  spend: MissionSpendModel;
  entries: number[];
  candidates?: SpendCandidate[];
}

// The entries of this turn's plays of a card that passes `play` into the away team of the mission `mission` or onto
// its mission card, never into a crew there, in the effective log `log`, so a cancelled play enables nothing.
function playsHereThisTurn(table: TableState, log: LogEntry[], mission: string, play: PlayTest): number[] {
  const here = (to: LogPlace): boolean => (to.kind === 'awayTeam' && to.mission === mission) || (to.kind === 'on' && to.card === mission);
  return log.flatMap((e, i) =>
    e.turn === table.turn &&
    entrySegment(e) === 'playAndDraw' &&
    e.kind === 'move' &&
    e.moves.some((m) => {
      const costs = moveCosts(m);
      return here(m.to) && !!costs && costs.some((c, j) => typeof c === 'number' && playPasses(m.plays?.[j], play));
    })
      ? [i]
      : []
  );
}

/**
 * The spends of counters the missions allow now (#1754, #2098), one offer for each row of the mission registry with a
 * `spend` ability, at the first slot whose mission has its title. Only in play and draw, while its condition holds,
 * its `limit` allows another use (#1834), and its steps can do something: a draw needs a card in the draw deck, a
 * download a card that passes its test.
 */
export function missionSpendOffersOf(table: TableState, log: LogEntry[]): SpendOffer[] {
  if (table.segment !== 'playAndDraw') return [];
  const effective = effectiveLog(log);
  return missionModelsWith('spend').flatMap(({ model, ability: { spend } }) => {
    const slot = slotsTitled(table, model.title)[0];
    if (slot === undefined) return [];
    const mission = missionName(table, slot);
    if (!abilityUsable(effective, table.turn, { kind: 'missionSpend', mission }, spend.limit)) return [];
    const condition = spend.condition;
    const entries = condition.kind === 'playedHereThisTurn' ? playsHereThisTurn(table, effective, mission, condition.play) : [];
    if (condition.kind === 'playedHereThisTurn' ? !entries.length : commandsMissionTitled(table, condition.title)) return [];
    if (spend.steps.some((s) => s.kind === 'draw') && table.drawDeck.length === 0) return [];
    const choice = spendChoiceStep(spend.steps);
    const candidates = choice ? spendCandidatesOf(table, choice) : undefined;
    if (candidates && !candidates.length) return [];
    return [{ slot, mission, spend, entries, ...(candidates ? { candidates } : {}) }];
  });
}

// A mission's spend (#1754, #2098), checked again against `missionSpendOffersOf`, so a stale dispatch changes
// nothing: the stages of its `spend` row, each run by `runStage` with the action as its input. One entry, the table
// before it its undo.
function missionSpendState(state: GameState, action: { slot: number; ids?: string[]; order?: string[] }): GameState {
  const offer = missionSpendOffersOf(state.table, state.log).find((o) => o.slot === action.slot);
  if (!offer) return state;
  let table = state.table;
  const steps: EffectStepRecord[] = [];
  for (const stage of stagesOf(offer.spend.steps)) {
    const ran = runStage({ ...state, table }, { kind: 'spend', slot: offer.slot, stage }, { ids: action.ids, order: action.order });
    if (!ran) return state;
    table = ran.table;
    steps.push(ran.record);
  }
  if (table === state.table) return state;
  const entry: LogEntry = { kind: 'missionSpend', mission: offer.mission, cost: offer.spend.counters, steps, turn: table.turn, segment: table.segment };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

const EFFECT_RECORD_STEP_NAMES: ReadonlySet<string> = new Set<EffectRecordStepName>(['draw', 'discard', 'bottom', 'examine', 'download', 'shuffle', 'score', 'exchange', 'choose', 'affiliation', 'name', 'removeDamage', 'unstop', 'fromDiscard', 'destroy', 'remove', 'option', 'exchangeTop', 'place', 'takeDilemmas', 'revealDilemmas', 'attemptChange', 'searchDilemmas', 'overcomeToPile', 'unchosenOnThis', 'examineUnchosen', 'revealHand', 'exchangeDilemma', 'flipMission', 'killRandom']);

const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.every((c) => typeof c === 'string');

const isEffectStepRecord = (step: unknown): step is EffectStepRecord => {
  const s = step as Record<string, unknown> | null | undefined;
  if (!s || typeof s.step !== 'string' || !EFFECT_RECORD_STEP_NAMES.has(s.step)) return false;
  if (s.skipped === true) return true;
  if (s.drew !== undefined && !isIndex(s.drew)) return false;
  if (s.discardedTop !== undefined && !isIndex(s.discardedTop)) return false;
  if (s.drawChange !== undefined && !Number.isInteger(s.drawChange)) return false;
  if (s.spendChange !== undefined && !Number.isInteger(s.spendChange)) return false;
  if (s.dilemmaPileShuffled !== undefined && s.dilemmaPileShuffled !== true) return false;
  if (s.step === 'attemptChange') return true;
  if (s.step === 'overcomeToPile') return s.card === undefined ? s.mission === undefined : typeof s.card === 'string' && typeof s.mission === 'string';
  if (s.step === 'exchangeDilemma') {
    return s.card === undefined ? s.took === undefined && s.mission === undefined : typeof s.card === 'string' && typeof s.took === 'string' && typeof s.mission === 'string';
  }
  if (s.step === 'examineUnchosen') return isIndex(s.count);
  if (s.step === 'searchDilemmas') return s.card === undefined || (typeof s.card === 'string' && s.card !== '');
  if (s.step === 'draw' || s.step === 'bottom') return isIndex(s.count);
  if (s.step === 'revealHand') return isNames(s.cards);
  if (s.step === 'score') return Number.isInteger(s.points);
  if (s.step === 'flipMission') return typeof s.mission === 'string' && s.mission !== '' && typeof s.flipped === 'boolean';
  if (s.step === 'shuffle') return s.hand === undefined || isIndex(s.hand);
  if (s.step === 'examine') return isIndex(s.bottom) && isNames(s.taken) && (s.top === undefined || isIndex(s.top));
  if (s.step === 'exchange') return typeof s.fromHand === 'string' && typeof s.fromTable === 'string';
  if (s.step === 'choose') return typeof s.skill === 'string' && s.skill !== '';
  if (s.step === 'affiliation') return typeof s.card === 'string' && s.card !== '' && (s.affiliation === undefined || (typeof s.affiliation === 'string' && s.affiliation !== ''));
  if (s.step === 'removeDamage') {
    if (s.ship !== undefined && (typeof s.ship !== 'string' || s.ship === '')) return false;
    if (s.card === undefined) return s.to === undefined;
    return typeof s.card === 'string' && s.card !== '' && typeof s.ship === 'string' && (s.to === 'discard' || s.to === 'dilemmaPile');
  }
  if (s.step === 'name') return typeof s.named === 'string' && s.named !== '';
  if (s.step === 'remove') return typeof s.removed === 'string' && s.removed !== '';
  if (s.step === 'takeDilemmas')
    return typeof s.named === 'string' && s.named !== '' && isNames(s.cards) && (s.mission === undefined ? s.cards.length === 0 : typeof s.mission === 'string' && s.mission !== '');
  if (s.step === 'revealDilemmas') return isNames(s.cards) && isNames(s.removed) && s.removed.every((r) => (s.cards as string[]).includes(r));
  if (s.step === 'place') return s.ship === undefined ? s.mission === undefined : typeof s.ship === 'string' && typeof s.mission === 'string';
  if (s.step === 'option') return isIndex(s.option) && typeof s.text === 'string' && s.text !== '';
  if (s.step === 'exchangeTop') return s.card === undefined || (typeof s.card === 'string' && s.card !== '');
  return isNames(s.cards);
};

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
const moveEffects = (move: LogMove): (PlayEffectRecord | null)[] => {
  const effects = Array.isArray(move.effects) && move.effects.length === move.cards.length ? move.effects : [];
  return move.cards.map((_, i) => (isPlayEffectRecord(effects[i]) ? effects[i]! : null));
};

const cardsCountText = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;

// An examine that puts the cards back (#2017): "examined 2 cards, put 2 back on top", "examined 1 card, placed it on
// the bottom", "examined no card".
function examineReplaceClauses(examined: number, top: number, bottom: number): string[] {
  const back = (n: number) => (examined === 1 ? 'it' : `${n}`);
  return [
    `examined ${examined ? cardsCountText(examined) : 'no card'}`,
    ...(top ? [`put ${back(top)} back on top`] : []),
    ...(bottom ? [`placed ${back(bottom)} on the bottom`] : []),
  ];
}

// The text of one stage of an effect (#1863), its clauses in order: the stage's own, then its tail. `event` names
// the resolving event whose stage it is, for the words of its entries, "Drew 4 cards (Miracle Working)".
function effectStageClauses(s: EffectStepRecord, event?: string): string[] {
  if ('skipped' in s) return [`skipped the ${s.step}`];
  const shuffled = s.step === 'download' ? s.shuffled !== false : s.shuffled === true;
  const own: string[] = (() => {
    switch (s.step) {
      case 'draw': {
        const personnel = typeof s.personnel === 'string' && s.personnel && isIndex(s.personnelCost) ? `${s.personnel} cost ${s.personnelCost}` : '';
        const why = event ? ` (${event}${personnel ? `, ${personnel}` : ''})` : personnel ? ` (${personnel})` : '';
        return [`drew ${cardsCountText(s.count)}${why}`, ...(s.botNoEffect === true ? ["the bot's draw has no effect"] : [])];
      }
      case 'discard':
        return [`discarded ${s.cards.length ? cardsText(s.cards) : 'no card'}`];
      case 'bottom':
        return s.count > 0 ? [`put ${cardsCountText(s.count)} on the bottom of the draw deck`] : [];
      case 'examine':
        return isIndex(s.top) ? examineReplaceClauses(s.taken.length + s.top + s.bottom, s.top, s.bottom) : [`took ${s.taken.length ? cardsText(s.taken) : 'no card'}, placed ${s.bottom} on the bottom`];
      case 'download': {
        const what = typeof s.copyOf === 'string' && s.copyOf ? s.copyOf : s.cards.length ? cardsText(s.cards) : 'no card';
        // Kreetassa (#2175): "placed Ritual A in the core, discarded Ritual B".
        const discarded = typeof s.discarded === 'string' && s.discarded ? s.discarded : '';
        const placed = typeof s.placed === 'string' && s.placed ? `placed ${discarded ? s.cards[0] : 'it'} ${s.placed}` : '';
        return [
          `downloaded ${what}${event ? ` (${event})` : ''}`,
          ...(shuffled ? ['shuffled the draw deck'] : []),
          ...(placed ? [placed] : []),
          ...(discarded ? [`discarded ${discarded}`] : []),
        ];
      }
      case 'revealHand':
        return [s.cards.length ? `revealed the hand: ${cardsText(s.cards)}` : 'revealed an empty hand'];
      case 'shuffle':
        return isIndex(s.hand) ? [`shuffled ${cardsCountText(s.hand)} of the hand into the draw deck`] : [];
      case 'score': {
        const n = Math.abs(s.points);
        return [`${s.points < 0 ? 'lost' : 'scored'} ${n} ${n === 1 ? 'point' : 'points'}`];
      }
      case 'flipMission':
        return [`flipped ${s.mission} to its ${s.flipped ? 'back' : 'front'}`];
      case 'exchange':
        // The Crossing (#1826): "Replaced Archer with Reed, Archer went to the discard pile".
        return s.replaced === true
          ? [`replaced ${s.fromTable} with ${s.fromHand}`, `${s.fromTable} went to the discard pile`]
          : [`exchanged ${s.fromHand} for ${s.fromTable}`];
      case 'choose':
        return [`chose ${s.skill}`];
      case 'affiliation':
        // "Mitena Haro Planted Observer became Bajoran", or, with none to pick, her printed affiliation again.
        return [s.affiliation ? `${s.card} became ${affiliationLabel(s.affiliation)}` : `${s.card} became no other affiliation`];
      case 'removeDamage':
        // "removed Crippling Attack from U.S.S. Voyager to the bottom of the dilemma pile"
        if (s.card)
          return [`removed ${s.card} from ${s.ship} to ${s.to === 'dilemmaPile' ? 'the bottom of the dilemma pile' : 'the discard pile'}`];
        return [s.ship ? `found no Damage card on ${s.ship}` : 'removed no Damage card (not aboard a ship)'];
      case 'name':
        return [`named ${s.named}`];
      case 'unstop':
        return [`unstopped ${s.cards.length ? cardsText(s.cards) : 'no one'}`];
      case 'killRandom':
        return [`killed ${s.cards.length ? cardsText(s.cards) : 'no one'} at random`];
      case 'fromDiscard':
        return [`took ${s.cards.length ? cardsText(s.cards) : 'no card'} from the discard pile into ${s.to === 'hand' ? 'hand' : 'the draw deck'}`];
      case 'destroy':
        return [`destroyed ${s.cards.length ? cardsText(s.cards) : 'no event'}`];
      case 'remove':
        return [`removed ${s.removed} from the game`];
      case 'place':
        return [s.ship ? `placed ${s.ship} at ${s.mission}` : 'placed no ship'];
      case 'takeDilemmas':
        return [
          `named ${s.named}`,
          s.cards.length ? `placed ${cardsText(s.cards)} beneath ${s.mission}` : 'took no copy',
          "shuffled the bot's dilemma pile",
        ];
      case 'revealDilemmas':
        return [
          s.cards.length ? `revealed ${cardsText(s.cards)}` : 'revealed no dilemma',
          ...(s.removed.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
          "shuffled the bot's dilemma pile",
        ];
      case 'option':
        return [`chose to ${s.text}`];
      case 'exchangeTop':
        return [s.card ? `put ${s.card} on top of the draw deck and took the top card into hand` : 'exchanged no card'];
      case 'attemptChange':
        return s.drawChange === undefined && s.spendChange === undefined ? ['changed no attempt'] : [];
      case 'exchangeDilemma':
        // "exchanged Command Decisions with Pinned Down from the top of the dilemma pile; Pinned Down is overcome beneath Bilana System"
        return [
          s.card
            ? `exchanged ${s.card} with ${s.took} from the top of the dilemma pile; ${s.took} is overcome beneath ${s.mission}`
            : 'exchanged no dilemma',
        ];
      case 'overcomeToPile':
        // "placed Command Decisions from beneath Bilana System on the bottom of the dilemma pile, face up"
        return [s.card ? `placed ${s.card} from beneath ${s.mission} on the bottom of the dilemma pile, face up` : 'found no overcome dilemma'];
      case 'unchosenOnThis':
        return [s.cards.length ? `placed ${cardsText(s.cards)} on this event instead of beneath the dilemma pile` : 'placed no dilemma on this event'];
      case 'examineUnchosen':
        return [`examined ${s.count === 1 ? 'the unchosen dilemma' : `${s.count} unchosen dilemmas`}`];
      case 'searchDilemmas':
        return s.card ? [`chose ${s.card}`, 'shuffled the dilemma pile', `placed ${s.card} on top`] : ['found no dilemma', 'shuffled the dilemma pile'];
    }
  })();
  // "draw −1", "spend +1", as `attemptChangeText` writes a mission's change.
  const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
  return [
    ...own,
    ...(isIndex(s.discardedTop) ? [`discarded ${cardsCountText(s.discardedTop)} from the top of the draw deck`] : []),
    ...(s.step !== 'download' && shuffled ? ['shuffled the draw deck'] : []),
    ...(s.dilemmaPileShuffled === true ? ['shuffled the dilemma pile'] : []),
    ...(isIndex(s.drew) ? [`drew ${cardsCountText(s.drew)}`] : []),
    ...(Number.isInteger(s.drawChange) ? [`draw ${signed(s.drawChange!)}`] : []),
    ...(Number.isInteger(s.spendChange) ? [`spend ${signed(s.spendChange!)}`] : []),
  ];
}

// "drew 7 cards, then discarded Tricorder and Phaser", "skipped its play text", "drew 3 cards, then skipped the
// discard", with " (condition not met)" when its condition did not hold (#1800).
export function playEffectText(record: PlayEffectRecord): string {
  const taken = record.steps.filter((s) => !('skipped' in s));
  const skipped = record.steps.filter((s) => 'skipped' in s);
  const parts = record.steps.map((s) => effectStageClauses(s).join(', '));
  const text = !taken.length && skipped.length ? 'skipped its play text' : parts.join(', then ');
  return `${text}${record.condition === 'notMet' ? ' (condition not met)' : record.condition === 'unchecked' ? ' (condition not checked)' : ''}`;
}

// The text of a stage of a resolving event (#1863), in the words of the entries before it: "Discarded Tricorder,
// drew 2 cards, and Days of Atonement went to the discard pile", "Drew 4 cards (These Are The Voyages, Data cost 4)".
function effectStepEntryText(entry: Extract<LogEntry, { kind: 'effectStep' }>): string {
  const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
  const clauses = isEffectStepRecord(entry.step) ? effectStageClauses(entry.step, event) : [];
  const text = entry.ended === true ? (clauses.length ? `${clauses.join(', ')}, and ${event} ${eventWent(entry)}` : `${event} ${eventWent(entry)}`) : clauses.join(', ');
  return capitalize(text);
}

// "; drew 7 cards, then discarded Tricorder and Phaser" after a play whose effect has a record (#1800), each
// card's own for a move of more than one card.
// ", naming Wavefront" after the placement of a card that named a card, in a save from before #2114 (#1789).
const movedNamedText = (move: LogMove): string => (typeof move.named === 'string' && move.named ? `, naming ${move.named}` : '');

const movedEffectsText = (move: LogMove): string =>
  moveEffects(move)
    .map((record, i) =>
      record && record.steps.length ? `; ${move.cards.length > 1 ? `${move.cards[i] ?? 'a card'}: ` : ''}${playEffectText(record)}` : ''
    )
    .join('');

// A "when you play" effect waiting for the player (#1800): the play at `target`, its card `id` where it stands
// on the table, its model, its condition, the steps the record holds and the step that comes next.
export interface PendingPlayEffect {
  target: ChargeTarget;
  id: string;
  instance: CardInstance;
  name: string;
  model: PlayModel;
  condition: PlayConditionState | null;
  steps: PlayEffectStepRecord[];
  /** The stage that comes next (#1863). */
  stage: EffectStage;
}

// The steps the log holds for the play at `target` (#1800): its move's record, then each `playEffect` entry
// that names it, in order; the condition of the first that has one.
function playEffectRecordOf(log: LogEntry[], target: ChargeTarget): PlayEffectRecord {
  const entry = log[target.entry];
  const move = entry?.kind === 'move' && isIndex(target.move) ? entry.moves[target.move] : undefined;
  const own = move && isIndex(target.card) ? moveEffects(move)[target.card] : null;
  const later = log
    .slice(target.entry + 1)
    .flatMap((e) =>
      e.kind === 'playEffect' && !!e.target && sameTarget(e.target, target) && isPlayEffectRecord(e.effect)
        ? [e.effect]
        : e.kind === 'move' && e.effectOf?.target && sameTarget(e.effectOf.target, target) && isPlayEffectRecord(e.effectOf.effect)
          ? [e.effectOf.effect]
          : []
    );
  const records = [...(own ? [own] : []), ...later];
  const condition = records.find((r) => r.condition !== undefined)?.condition;
  return { ...(condition ? { condition } : {}), steps: records.flatMap((r) => r.steps) };
}

// The played card on the table (#1800): in an away team, a crew or a ship row, or placed on a mission card (#1789), by
// its name, the one at the place the play logged first.
function playedCardOnTable(table: TableState, name: string, to: LogPlace): CardInstance | null {
  const found: { instance: CardInstance; here: boolean }[] = [];
  table.missions.forEach((slot, i) => {
    const mission = missionName(table, i);
    const named = (c: CardInstance) => !!c.card && cardDisplayName(c.card) === name;
    const missionCard = slot.mission?.card ? cardDisplayName(slot.mission.card) : '';
    (slot.mission?.placedOn ?? []).filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'on' && to.card === missionCard }));
    slot.awayTeam.filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'awayTeam' && to.mission === mission }));
    slot.ships.forEach((ship) => {
      if (named(ship)) found.push({ instance: ship, here: to.kind === 'shipRow' && to.mission === mission });
      const shipName = ship.card ? cardDisplayName(ship.card) : '';
      (ship.crew ?? []).filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'crew' && to.ship === shipName }));
    });
  });
  return (found.find((f) => f.here) ?? found[0])?.instance ?? null;
}

// The pending "when you play" effect (#1800), derived from the effective log so an undo, a redo and a reload
// agree: the latest play of the current turn's play and draw, when its card has a model, its record does not
// hold every step yet, and the card still stands in an away team, a crew or a ship row, or on a mission card. A later play, the end
// of the segment, the card leaving the table and a Cancel of the play (`effectiveLog`) end it. Null otherwise.
export function pendingPlayEffectOf(state: { table: TableState; log: LogEntry[] }): PendingPlayEffect | null {
  const { table } = state;
  if (table.segment !== 'playAndDraw') return null;
  const log = effectiveLog(state.log);
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn) return null;
    if (entrySegment(entry) !== 'playAndDraw') return null;
    if (entry.kind !== 'move') continue;
    for (let m = entry.moves.length - 1; m >= 0; m--) {
      const move = entry.moves[m];
      const costs = moveCosts(move);
      if (!costs) continue;
      for (let c = costs.length - 1; c >= 0; c--) {
        if (costs[c] === null) continue;
        const name = move.cards[c];
        const model = name ? playModelOf(name) : undefined;
        if (!name || !model) return null;
        const target = { entry: i, move: m, card: c };
        // The Enterprise's "play at cost -4 to ignore its next ability" (#1811): the choice taken ignores the effect.
        if (
          model.ignoredByCostChoice &&
          entryCharges(state.log, i).some((ch) => ch.target.move === m && ch.target.card === c && ch.choiceTaken)
        )
          return null;
        const record = playEffectRecordOf(log, target);
        const stage = playStagesOf(model)[record.steps.length];
        if (!stage) return null;
        const instance = playedCardOnTable(table, name, move.to);
        if (!instance) return null;
        const missionIndex = table.missions.findIndex(
          (slot) =>
            slot.awayTeam.includes(instance) ||
            slot.ships.some((ship) => ship === instance || (ship.crew ?? []).includes(instance)) ||
            (slot.mission?.placedOn ?? []).includes(instance)
        );
        const live = playConditionOf(model, costFactsOf(table, []), { id: instance.id, ...(missionIndex >= 0 ? { missionIndex } : {}) });
        const condition = live && record.condition ? { ...live, status: record.condition } : live;
        return { target, id: instance.id, instance, name, model, condition, steps: record.steps, stage };
      }
    }
  }
  return null;
}

// Adds `steps` to the record of the pending effect (#1800), with the table they left. While the play's entry is
// the last of the log, the steps amend its move and the undo snapshot stays the table from before the play, so
// one undo takes back the play and every step. After a correction of a charge the steps go into one
// `playEffect` entry of their own, which later steps amend, and whose undo takes back the effect only.
function withPlayEffectSteps(state: GameState, pending: PendingPlayEffect, steps: PlayEffectStepRecord[], table: TableState): GameState {
  const last = state.log.length - 1;
  const condition = pending.steps.length === 0 && pending.condition ? { condition: pending.condition.status } : {};
  const entry = state.log[last];
  const { target } = pending;
  if (target.entry === last && entry?.kind === 'move' && isIndex(target.move) && isIndex(target.card)) {
    const moves = entry.moves.map((move, m) => {
      if (m !== target.move) return move;
      const effects = moveEffects(move);
      const own = effects[target.card!];
      effects[target.card!] = { ...(own?.condition ? { condition: own.condition } : condition), steps: [...(own?.steps ?? []), ...steps] };
      return { ...move, effects };
    });
    return { table, log: [...state.log.slice(0, -1), { ...entry, moves }], undo: state.undo, redo: [] };
  }
  if (entry?.kind === 'playEffect' && entry.target && sameTarget(entry.target, target) && isPlayEffectRecord(entry.effect)) {
    const amended: LogEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: LogEntry = {
    kind: 'playEffect',
    target: { ...target },
    card: pending.name,
    effect: { ...condition, steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}

// The ships of the player as destinations of a download to a place (#1811), in slot order.
const downloadShipsOf = (table: TableState) =>
  table.missions.flatMap((slot, missionIndex) =>
    slot.ships.map((ship) => ({ id: ship.id, affiliation: String(inPlayRowOf(ship)?.affiliation ?? ''), missionIndex, instance: ship }))
  );

/** The ships a pending download to a place `to` may put its card aboard (#1811), the played card's mission first. */
export function downloadPlaceShipsOf(table: TableState, pending: PendingPlayEffect, to: DownloadTo): CardInstance[] {
  const missionIndex = table.missions.findIndex(
    (slot) => slot.awayTeam.includes(pending.instance) || slot.ships.some((ship) => ship === pending.instance || (ship.crew ?? []).includes(pending.instance))
  );
  return downloadPlaceShips(to, downloadShipsOf(table), { id: pending.id, ...(missionIndex >= 0 ? { missionIndex } : {}) }).map((s) => s.instance);
}

// Skip and Done of the pending effect (#1800): every stage left is recorded as skipped, so the panel does not
// open again on a reload. The table does not change. A first stage that is no "may" (#1808, a discard from hand)
// is not skipped while the hand holds a card; with an empty hand, Done records that it discarded no card.
function effectSkipState(state: GameState): GameState {
  if (state.table.resolving) return state;
  // An order (#1866): every stage left is recorded as skipped. The player chose to use it, so no stage holds it.
  const order = pendingOrderOf(state);
  if (order) {
    const left = orderStagesOf(order.model, orderChoicesOf(order.steps)).slice(order.steps.length);
    return withOrderSteps(state, order, left.map((s): EffectStepRecord => ({ step: recordStepName(s.lead), skipped: true })), state.table);
  }
  // A taken trigger (#1904): as a "when you play" effect, a first stage that is no "may" (Li Nalas's discard) is not
  // skipped while the hand holds a card; with an empty hand Done records that it discarded no card.
  const trigger = pendingTriggerOf(state);
  if (trigger) {
    const handEmpty = state.table.hand.length === 0;
    if (trigger.steps.length === 0 && !trigger.stage.may && !handEmpty) return state;
    const left = stagesOf(triggerPlayerSteps(trigger.row)).slice(trigger.steps.length);
    const steps = left.map((s, i): EffectStepRecord =>
      i === 0 && !s.may && s.lead.kind === 'discardFromHand' && handEmpty && trigger.steps.length === 0
        ? { step: 'discard', cards: [] }
        : { step: recordStepName(s.lead), skipped: true }
    );
    return withTriggerSteps(state, trigger, steps, state.table);
  }
  const pending = pendingPlayEffectOf(state);
  if (!pending) return state;
  const handEmpty = state.table.hand.length === 0;
  if (pending.steps.length === 0 && !pending.stage.may && !handEmpty) return state;
  const left = playStagesOf(pending.model).slice(pending.steps.length);
  const steps = left.map((s, i): EffectStepRecord =>
    i === 0 && !s.may && s.lead.kind === 'discardFromHand' && handEmpty && pending.steps.length === 0
      ? { step: 'discard', cards: [] }
      : { step: recordStepName(s.lead), skipped: true }
  );
  return withPlayEffectSteps(state, pending, steps, state.table);
}

// A card names a card again (#1789), from its badge in a card list panel: a `cardNamed` entry of its own, whose undo
// takes back the name only. The first name is the `nameCard` step of the card's play (#2114), recorded in the play's
// effect. Nothing writes `LogMove.named` any more; an old save's still reads.
function setNamedState(state: GameState, action: { id: string; named?: string }): GameState {
  const table = tableReducer(state.table, { type: 'setNamed', id: action.id, ...(action.named ? { named: action.named } : {}) });
  if (table === state.table || !action.named) return table === state.table ? state : { ...state, table, redo: [] };
  const found = findInstanceAnywhere(table, action.id);
  if (!found) return state;
  const name = cardName(table, action.id);
  const on = typeof found.zone === 'object' && found.zone.zone === 'on' ? cardName(table, found.zone.targetId) : undefined;
  const entry: LogEntry = {
    kind: 'cardNamed',
    card: name,
    named: action.named,
    ...(on ? { on } : {}),
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// An order in progress (#1866): the `orderUsed` entry at `entry`, its card where it is now (on the table, or
// wherever its cost sent it), the order, its condition, the stages the record holds and the stage that comes next.
export interface PendingOrder {
  entry: number;
  id: string;
  instance: CardInstance;
  name: string;
  model: OrderModel;
  condition: PlayConditionState | null;
  steps: EffectStepRecord[];
  stage: EffectStage;
  /** The ship the card was aboard when its `returnThisToHand` cost was paid (#2021), by instance id. */
  ship?: string;
}

// The ship a `returnThisToHand` cost recorded (#2021), in a one-part record or any part of a list.
function costRecordAboard(record: unknown): string | undefined {
  const of = (r: unknown): string | undefined => {
    const aboard = r && typeof r === 'object' ? (r as OrderCostRecord).aboard : undefined;
    return typeof aboard === 'string' && aboard ? aboard : undefined;
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return of(record) ?? (Array.isArray(parts) ? parts.map(of).find(Boolean) : undefined);
}

const isOrderUsed = (entry: LogEntry): entry is Extract<LogEntry, { kind: 'orderUsed' }> =>
  entry.kind === 'orderUsed' && typeof entry.id === 'string' && typeof entry.card === 'string' && isIndex(entry.order) && isPlayEffectRecord(entry.effect);

// The stages the log holds for the order at `entry`: its own record, then each `orderEffect` entry that names it.
function orderRecordOf(log: LogEntry[], entry: number): EffectStepRecord[] {
  const own = log[entry];
  if (!own || !isOrderUsed(own)) return [];
  const later = log
    .slice(entry + 1)
    .flatMap((e) => (e.kind === 'orderEffect' && e.target === entry && isPlayEffectRecord(e.effect) ? e.effect.steps : []));
  return [...own.effect.steps, ...later];
}

// The options the `chooseOne` stages of an order's record picked (#2018), in order, for `orderStagesOf`.
const orderChoicesOf = (steps: EffectStepRecord[]): number[] =>
  steps.flatMap((s) => (s.step === 'option' && !('skipped' in s) ? [s.option] : []));

// The order in progress (#1866), derived from the log so an undo, a redo and a reload agree: the latest
// `orderUsed` of the current turn's orders segment, while its record lacks a stage. Its card need not be on the
// table: a cost may have sent it to the bottom of the draw deck (Four of Nine). The end of the segment ends it, and
// an unknown or malformed entry is no order. Null otherwise.
export function pendingOrderOf(state: { table: TableState; log: LogEntry[] }): PendingOrder | null {
  const { table, log } = state;
  if (table.segment !== 'orders') return null;
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn || entrySegment(entry) !== 'orders') return null;
    if (entry.kind !== 'orderUsed') continue;
    if (!isOrderUsed(entry)) return null;
    const model = orderModelOf(entry.card, entry.order);
    if (!model) return null;
    const steps = orderRecordOf(log, i);
    const stage = orderStagesOf(model, orderChoicesOf(steps))[steps.length];
    const instance = stage ? findInstanceAnywhere(table, entry.id)?.instance : undefined;
    if (!stage || !instance) return null;
    const live = playConditionOf(model, costFactsOf(table, []), { id: instance.id });
    const condition = live && entry.effect.condition ? { ...live, status: entry.effect.condition } : live;
    const ship = costRecordAboard(entry.cost);
    return { entry: i, id: entry.id, instance, name: entry.card, model, condition, steps, stage, ...(ship ? { ship } : {}) };
  }
  return null;
}

/**
 * An ability whose uses `abilityUsesThisTurn` counts (#1834): by card instance and ability index for an order
 * (`orderUsed`), a trigger row (`triggerUsed`) and a table use of a play cost (a `chargeCorrected` with `used`, by
 * the use's model `title`); by mission name for a mission spend (`missionSpend`) and by mission name and
 * preventing card for a reveal's prevention (`dilemmaResolved` with `prevented`), since those entries name no instance.
 */
export type AbilityKey =
  | { kind: 'order'; id: string; index: number }
  // A `botDeck` row (#2113), which has no card instance: by its card title and its index among the card's `botDeck` rows.
  | { kind: 'botDeck'; title: string; index: number }
  // A trigger row; `rule` (#2188) for a rule of the table's, whose `id` is the card it acts on, not a card of its title.
  | { kind: 'trigger'; id: string; index: number; rule?: true }
  | { kind: 'tableUse'; id: string; title: string }
  | { kind: 'missionSpend'; mission: string }
  | { kind: 'prevent'; mission: string; prevented: string }
  | { kind: 'attemptAbility'; id: string; index: number };

/**
 * The attempt ability uses of an entry (#2069): an `attemptAbilityUsed` entry itself, and the uses nested in a
 * dilemma's `dilemmaResolved` entry or its continuation, in order. A malformed nested use of a save is left out.
 */
export function attemptAbilityUsesOf(entry: LogEntry): AttemptAbilityUse[] {
  if (entry.kind === 'attemptAbilityUsed') return [entry];
  if (entry.kind !== 'dilemmaResolved' && entry.kind !== 'dilemmaContinued') return [];
  return nestedUsesOf(entry);
}

const isNestedAbilityUse = (u: unknown): u is NestedAttemptAbilityUse => {
  const x = u as Partial<NestedAttemptAbilityUse> | null;
  return !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.card === 'string' && isIndex(x.ability);
};
const isNestedTriggerUse = (u: unknown): u is NestedTriggerUse => {
  const x = u as Partial<NestedTriggerUse> | null;
  return !!x && typeof x === 'object' && isTriggerTarget(x.target) && typeof x.card === 'string' && isPlayEffectRecord(x.effect);
};
const nestedUsesOf = (entry: DilemmaResolvedFields): NestedAttemptAbilityUse[] => (Array.isArray(entry.uses) ? entry.uses.filter(isNestedAbilityUse) : []);
// Every use nested in a dilemma's entry, in order: the attempt abilities and the trigger uses (#2076).
const nestedPartsOf = (entry: DilemmaResolvedFields): (NestedAttemptAbilityUse | NestedTriggerUse)[] =>
  Array.isArray(entry.uses) ? entry.uses.filter((u) => isNestedAbilityUse(u) || isNestedTriggerUse(u)) : [];

/** The trigger uses `entry` is or holds (#2076): a `triggerUsed` entry, or the uses nested in a dilemma's entry. */
export function triggerUsesOf(entry: LogEntry): TriggerUse[] {
  if (entry.kind === 'triggerUsed') return [entry];
  if (entry.kind !== 'dilemmaResolved' && entry.kind !== 'dilemmaContinued') return [];
  return Array.isArray(entry.uses) ? entry.uses.filter(isNestedTriggerUse) : [];
}

// Whether the offer at `target` is of the trigger row `key`: its source, its row, and whether it is a rule's (#2188).
const sameTriggerKey = (target: TriggerTarget, key: Extract<AbilityKey, { kind: 'trigger' }>): boolean =>
  target.source === key.id && target.row === key.index && !!target.rule === !!key.rule;

// How many uses of the ability `key` `entry` is or holds; with `dilemmaId`, only the uses made while that dilemma was
// faced (#2075), as the entry records it: a trigger's `triggerUsed`, an attempt ability's own entry or a use nested in
// a dilemma's entry. Another kind of use records no dilemma, so it counts none.
function usesOf(entry: LogEntry, key: AbilityKey, dilemmaId?: string): number {
  if (key.kind === 'attemptAbility')
    return attemptAbilityUsesOf(entry).filter((u) => u.id === key.id && u.ability === key.index && (dilemmaId === undefined || u.dilemmaId === dilemmaId)).length;
  if (key.kind === 'trigger')
    return triggerUsesOf(entry).filter(
      (u) => !!u.target && sameTriggerKey(u.target, key) && (dilemmaId === undefined || u.dilemmaId === dilemmaId),
    ).length;
  if (dilemmaId !== undefined) return 0;
  return isUseOf(entry, key) ? 1 : 0;
}

// Whether `entry` is one use of the ability `key`.
function isUseOf(entry: LogEntry, key: AbilityKey): boolean {
  switch (key.kind) {
    case 'order':
      return entry.kind === 'orderUsed' && entry.id === key.id && entry.order === key.index;
    case 'trigger':
      return entry.kind === 'triggerUsed' && !!entry.target && sameTriggerKey(entry.target, key);
    case 'tableUse':
      return entry.kind === 'chargeCorrected' && isUsedCard(entry.used) && entry.used.id === key.id && entry.source === key.title;
    case 'missionSpend':
      return entry.kind === 'missionSpend' && entry.mission === key.mission;
    case 'attemptAbility':
      return entry.kind === 'attemptAbilityUsed' && entry.id === key.id && entry.ability === key.index;
    case 'prevent':
      // An entry since #2140 that holds the use of a prevent row is counted by the row's `trigger` key instead.
      return (
        entry.kind === 'dilemmaResolved' &&
        entry.prevented === key.prevented &&
        typeof entry.went === 'string' &&
        entry.went.includes(key.mission) &&
        !triggerUsesOf(entry).length
      );
    case 'botDeck': {
      if ((entry.kind !== 'botAttempt' && entry.kind !== 'botDrew') || !entry.redrew) return false;
      if (isBotDeckUse(entry.trigger)) return entry.trigger.title.toLowerCase() === key.title.toLowerCase() && entry.trigger.row === key.index;
      // An entry from before #2113: a use of the row on `dilemmasDrawn`.
      return botDeckRowsOf(key.title)[key.index]?.event.kind === 'dilemmasDrawn';
    }
  }
}

/**
 * The uses of the ability `key` in the whole game (#2113), from the effective log: an undo, which takes the entry out,
 * gives the use back.
 */
export function abilityUsesThisGame(log: LogEntry[], key: AbilityKey): number {
  return effectiveLog(log).reduce((n, e) => n + usesOf(e, key), 0);
}

/**
 * The uses of the ability `key` in the turn `turn` (#1834), from the effective log: an undo, which takes the entry
 * out, gives the use back, a cancelled play's corrections no longer count, and the next turn starts at 0.
 */
export function abilityUsesThisTurn(log: LogEntry[], turn: number, key: AbilityKey): number {
  return effectiveLog(log)
    .filter((e) => e.turn === turn)
    .reduce((n, e) => n + usesOf(e, key), 0);
}

/**
 * The uses of the ability `key` on the dilemma `dilemmaId` (#2075), in the turn `turn`, from the effective log, the
 * nested uses of a dilemma's entry too: an undo gives the use back, and the next dilemma starts at 0.
 */
export function abilityUsesOnDilemma(log: LogEntry[], turn: number, key: AbilityKey, dilemmaId: string): number {
  return effectiveLog(log)
    .filter((e) => e.turn === turn)
    .reduce((n, e) => n + usesOf(e, key, dilemmaId), 0);
}

/**
 * Whether the ability `key`, with `limit`, may be used again (#1834): this turn, or, for a `per: 'dilemma'` limit, on
 * the faced dilemma `dilemmaId` (#2075), which no faced dilemma never limits, or, for a `per: 'game'` limit, in the
 * game (#2113). Always with no limit.
 */
export const abilityUsable = (log: LogEntry[], turn: number, key: AbilityKey, limit: UseLimit | undefined, dilemmaId?: string): boolean =>
  !limit ||
  (limit.per === 'dilemma'
    ? dilemmaId === undefined || withinUseLimit(limit, abilityUsesOnDilemma(log, turn, key, dilemmaId))
    : limit.per === 'game'
      ? withinUseLimit(limit, abilityUsesThisGame(log, key))
      : withinUseLimit(limit, abilityUsesThisTurn(log, turn, key)));

/** A use of a `botDeck` row (#2113): the row's card title and its index among the card's `botDeck` rows. */
export interface BotDeckUse {
  title: string;
  row: number;
}

const isBotDeckUse = (u: unknown): u is BotDeckUse => {
  const x = u as Partial<BotDeckUse> | null | undefined;
  return !!x && typeof x === 'object' && typeof x.title === 'string' && isIndex(x.row);
};

/**
 * The `botDeck` row on `dilemmasDrawn` the bot may use to redraw its dilemmas now (#1563, #2113), with its use, or
 * null: the first row of its pile's trigger titles whose `limit` the uses in the log leave open. `botRedraws` takes
 * its `botPolicy`, and `gameReducer` refuses a `botAttempt` with `redrawn` when there is none.
 */
export function botRedrawUseOf(state: { table: TableState; log: LogEntry[] }): { row: TriggerRow; use: BotDeckUse } | null {
  for (const row of botTriggerRowsFor(botPileTriggerTitles(state.table.botPile), 'dilemmasDrawn')) {
    const use = { title: row.title, row: botDeckRowsOf(row.title).indexOf(row) };
    if (abilityUsable(state.log, state.table.turn, { kind: 'botDeck', title: use.title, index: use.row }, row.limit)) return { row, use };
  }
  return null;
}

// The title of the card a `botAttempt` entry's redraw used: its `trigger`, or, for an entry from before #2113, the
// title of the `botDeck` row on `dilemmasDrawn`.
const redrawTitleOf = (entry: { trigger?: unknown }): string =>
  isBotDeckUse(entry.trigger) ? entry.trigger.title : (triggerRowsFor('dilemmasDrawn').find((r) => r.source === 'botDeck')?.title ?? 'a card');

// A bot attempt with a redraw (#2113): refused when no `botDeck` row is left to use, else applied as any table action,
// and its entry records the use.
function botRedrawState(state: GameState, action: Extract<TableAction, { type: 'botAttempt' | 'botDrawDilemmas' }>): GameState {
  const found = botRedrawUseOf(state);
  if (!found) return state;
  const table = tableReducer(state.table, action);
  const entry = logEntryFor(state.table, action, table);
  if (table === state.table || !entry || (entry.kind !== 'botAttempt' && entry.kind !== 'botDrew')) return state;
  return { table, log: [...state.log, { ...entry, trigger: found.use }], undo: [...state.undo, state.table], redo: [] };
}

/**
 * The orders the table offers (#1866): in the orders segment, with no attempt in progress, nothing resolving and
 * no effect or order pending, each order of a card in its own place, less an order used this turn as often as its
 * `limit` allows (#1834), less one whose cost cannot be paid on this table (`costPayable`, #2020), and less the
 * orders of a stopped card (#2034): "You may use only unstopped personnel and ships to execute orders; a stopped card
 * cannot execute any further orders." (Rulebook v4, Turn Sequence › Execute Orders, p. 10). The use of an order checks
 * this list before its cost, so a card that its own cost stops ("stop this personnel") still pays it once; the reads
 * after the cost go through `orderCardsOf`, which keeps it.
 */
export function availableOrdersOf(state: { table: TableState; log: LogEntry[] }): OrderCard[] {
  const { table, log } = state;
  if (table.segment !== 'orders' || table.attempt || table.resolving || pendingOrderOf(state) || pendingPlayEffectOf(state)) return [];
  return orderCardsOf(table).filter(
    (o) =>
      !o.instance.stopped &&
      abilityUsable(log, table.turn, { kind: 'order', id: o.instance.id, index: o.model.index }, o.model.limit) &&
      costPayable(table, o.model.cost, o.instance.id),
  );
}

// The payment of the cost `cost` of the ability of the card `sourceId`, named `sourceName`, for an order or an
// attempt ability (#1957). The parts are paid in their order (#2012), each on the table the parts before it left, its
// candidates read there with `groupOf` of that table, the source's group. Each part that takes a pick takes the next
// of `picks`, one per such part, or `ids` for a cost with one; a payment with a wrong pick, a part that cannot be
// paid, or a part that changes nothing is refused whole (null), so the state stays unchanged: "You cannot play these
// cards unless you pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8). The new table and what the
// cost did, for the log: a one-part cost's record as before, a list's with the record of each part. `action.option` is
// the option of a part with options (#2016).
function costPaid(
  start: TableState,
  cost: OrderCost,
  sourceId: string,
  sourceName: string,
  groupOf: (table: TableState) => CardInstance[] | undefined,
  action: { ids?: string[]; picks?: string[][]; option?: number },
): { table: TableState; record?: OrderCostRecord } | null {
  const parts = costPartsOf(cost);
  const pickCount = parts.filter(partNeedsPick).length;
  const picks: unknown[] = Array.isArray(action.picks) ? action.picks : action.ids !== undefined ? [action.ids] : [];
  if (pickCount > 0 && picks.length !== pickCount) return null;
  let table = start;
  let next = 0;
  const records: OrderCostRecord[] = [];
  for (const part of parts) {
    const pick = partNeedsPick(part) ? picks[next++] : undefined;
    const paid = costPartPaid(table, part, sourceId, sourceName, groupOf(table), Array.isArray(pick) ? pick : undefined, action.option);
    if (!paid) return null;
    table = paid.table;
    if (paid.record) records.push(paid.record);
  }
  const record = Array.isArray(cost) ? { parts: records } : records[0];
  return { table, ...(record ? { record } : {}) };
}

// The payment of one part of a cost on `start`: the pick `ids` must be `costPickCount` distinct cards of the part's
// candidates, or it is refused (null), and a payment that changes nothing is refused too. A part with options (#2016)
// needs `option`, an index of its options: the pick is then the count of that option, all of its candidates, so a
// pick that mixes the options, or has the other option's count, is refused.
function costPartPaid(
  start: TableState,
  cost: OrderCostPart,
  sourceId: string,
  sourceName: string,
  group: CardInstance[] | undefined,
  pick: string[] | undefined,
  option: number | undefined,
): { table: TableState; record?: OrderCostRecord } | null {
  let table = start;
  if (partNeedsPick(cost)) {
    const chosen = cost.kind === 'discardFromHandChoice' ? (isIndex(option) ? cost.options[option] : undefined) : undefined;
    if (cost.kind === 'discardFromHandChoice' && !chosen) return null;
    const ids = Array.isArray(pick) ? [...new Set(pick)] : [];
    const allowed = new Set(costCandidates(start, cost, sourceId, group, option).map((c) => c.id));
    const count = costPickCount(cost, option);
    if (count < 1 || ids.length !== count || ids.length !== (pick?.length ?? 0) || !ids.every((id) => allowed.has(id))) return null;
    const names = ids.map((id) => cardName(start, id));
    let record: OrderCostRecord;
    if (cost.kind === 'discardFromHand' || cost.kind === 'discardFromHandChoice') {
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
      record = { discarded: names, ...(chosen ? { option: chosen.text } : {}) };
    } else if (cost.kind === 'stopPersonnel') {
      table = tableReducer(table, { type: 'setStopped', ids, stopped: true });
      record = { stopped: names };
    } else if (cost.kind === 'placeFromDiscardOnThis' || cost.kind === 'placeFromHandOnThis') {
      // A card placed on an event from the discard pile or the hand is not in play: the `move` sets its
      // `notInPlay` (#1943).
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: { zone: 'on', targetId: sourceId } }), table);
      record = { placedOnThis: names };
    } else {
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), table);
      record = { placed: names };
    }
    return table === start ? null : { table, record };
  }
  if (cost.kind === 'placeThisOnBottom') {
    table = tableReducer(table, { type: 'move', id: sourceId, to: 'drawDeck', position: 'bottom' });
    return table === start ? null : { table, record: { placed: [sourceName] } };
  }
  if (cost.kind === 'destroyThis') {
    // Borg Nanoprobes (#2013): the source to the discard pile, the core destroy of `CostUseEffect` `'destroy'`.
    table = tableReducer(table, { type: 'move', id: sourceId, to: 'discard' });
    return table === start ? null : { table, record: { destroyed: [sourceName] } };
  }
  if (cost.kind === 'stopThis') {
    // Krim Thoughtful Tactician (#2026): "stop this personnel", refused when the card is already stopped, as the
    // trigger cost `stopSelf` is.
    if (findInstanceAnywhere(start, sourceId)?.instance.stopped) return null;
    table = tableReducer(table, { type: 'setStopped', ids: [sourceId], stopped: true });
    return table === start ? null : { table, record: { stopped: [sourceName] } };
  }
  if (cost.kind === 'returnThisToHand') {
    // "return him to his owner's hand" (#2021): the source to the hand, and the ship it was aboard, for "that ship".
    const ship = shipAboardOf(start, sourceId);
    table = tableReducer(table, { type: 'move', id: sourceId, to: 'hand' });
    return table === start ? null : { table, record: { returned: [sourceName], ...(ship ? { aboard: ship.id } : {}) } };
  }
  // "Discard four cards from the top of your deck" (#2012): the whole count, or not at all; the same move as a
  // `discardTop` step's.
  if (cost.kind === 'discardTop') {
    const top = start.drawDeck.slice(0, cost.count);
    if (cost.count < 1 || top.length < cost.count) return null;
    table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), table);
    return table === start ? null : { table, record: { discardedTop: top.map((c) => cardName(start, c.id)) } };
  }
  // "Lose 5 points" (#2020): refused at a score of 0, "you must have points to lose to pay this cost" (Play and Draw
  // Cards › Paying Costs, p. 8); a lower score pays it and falls to 0.
  if (cost.kind === 'losePoints') {
    if (cost.count < 1 || start.score < 1) return null;
    table = tableReducer(table, { type: 'adjustScore', delta: -cost.count });
    const lost = start.score - table.score;
    return lost > 0 ? { table, record: { lostPoints: lost } } : null;
  }
  return { table };
}

// The use of an order (#1866): the order must be one the table offers, and the pick must fit its cost, or nothing
// changes. The cost is paid at once, and the order's one `orderUsed` entry is written, with no step yet. It is no
// charge: it spends no counter.
function orderUseState(state: GameState, action: { id: string; order: number; ids?: string[]; picks?: string[][]; option?: number }): GameState {
  const order = availableOrdersOf(state).find((o) => o.instance.id === action.id && o.model.index === action.order);
  if (!order || orderCardOf(state.table, action.id, action.order) === null) return state;
  const { cost } = order.model;
  const start = state.table;
  const paid = costPaid(start, cost, action.id, order.name, (t) => orderCardOf(t, action.id, action.order)?.group ?? order.group, action);
  if (!paid) return state;
  const { table, record } = paid;
  const condition = playConditionOf(order.model, costFactsOf(start, []), { id: action.id });
  const entry: LogEntry = {
    kind: 'orderUsed',
    id: action.id,
    card: order.name,
    order: action.order,
    ...(record ? { cost: record } : {}),
    effect: { ...(condition ? { condition: condition.status } : {}), steps: [] },
    turn: table.turn,
    segment: table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Adds `steps` to the record of the order in progress (#1866), with the table they left. While its entry is the
// last of the log, the steps amend it and the undo snapshot stays the table from before the use, so one undo takes
// back the cost and every step. Otherwise they go into one `orderEffect` entry, which later steps amend.
function withOrderSteps(state: GameState, pending: PendingOrder, steps: EffectStepRecord[], table: TableState): GameState {
  const last = state.log.length - 1;
  const entry = state.log[last];
  if (pending.entry === last && entry && isOrderUsed(entry)) {
    const amended: LogEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  if (entry?.kind === 'orderEffect' && entry.target === pending.entry && isPlayEffectRecord(entry.effect)) {
    const amended: LogEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: LogEntry = {
    kind: 'orderEffect',
    target: pending.entry,
    card: pending.name,
    effect: { steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}

// "drew 3 cards", "drew 1 card, then discarded Tricorder", "skipped the draw".
function orderStepsText(record: PlayEffectRecord): string {
  return record.steps.map((s) => effectStageClauses(s).join(', ')).join(', then ');
}

// The words of what a cost did, for an order or an attempt ability (#1957): "discarded Hideki Class", "placed Tasha
// Yar on it".
// A cost of several parts (#2012) names each part in the order it was paid, "placed Three of Nine on the bottom of
// the draw deck, discarded A, B, C and D from the top of the draw deck".
function costRecordParts(record: OrderCostRecord | undefined): string[] {
  const cost = record && typeof record === 'object' ? record : {};
  if (Array.isArray(cost.parts)) return cost.parts.flatMap((p) => costPartRecordParts(p));
  return costPartRecordParts(cost);
}

// The option of a part with options (#2016) follows its discard: "discarded Leeta and Modern Galor (two [TN] cards)".
function costPartRecordParts(record: OrderCostRecord | undefined): string[] {
  const cost = record && typeof record === 'object' ? record : {};
  const option = typeof cost.option === 'string' && cost.option ? ` (${cost.option})` : '';
  return [
    ...(isNames(cost.discarded) && cost.discarded.length ? [`discarded ${cardsText(cost.discarded)}${option}`] : []),
    ...(isNames(cost.stopped) && cost.stopped.length ? [`stopped ${cardsText(cost.stopped)}`] : []),
    ...(isNames(cost.placed) && cost.placed.length ? [`placed ${cardsText(cost.placed)} on the bottom of the draw deck`] : []),
    ...(isNames(cost.placedOnThis) && cost.placedOnThis.length ? [`placed ${cardsText(cost.placedOnThis)} on it`] : []),
    ...(isNames(cost.destroyed) && cost.destroyed.length ? [`destroyed ${cardsText(cost.destroyed)}`] : []),
    ...(isNames(cost.returned) && cost.returned.length ? [`returned ${cardsText(cost.returned)} to hand`] : []),
    ...(isNames(cost.discardedTop) && cost.discardedTop.length ? [`discarded ${cardsText(cost.discardedTop)} from the top of the draw deck`] : []),
    ...(isIndex(cost.lostPoints) && cost.lostPoints > 0 ? [`lost ${cost.lostPoints} ${cost.lostPoints === 1 ? 'point' : 'points'}`] : []),
  ];
}

// "Used Damar Ambitious Glinn's order: discarded Hideki Class, drew 3 cards" (#1866).
function orderUsedText(entry: Extract<LogEntry, { kind: 'orderUsed' }>): string {
  const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
  const costParts = costRecordParts(entry.cost);
  const steps = isPlayEffectRecord(entry.effect) ? orderStepsText(entry.effect) : '';
  const parts = [...costParts, ...(steps ? [steps] : [])];
  const condition = isPlayEffectRecord(entry.effect)
    ? entry.effect.condition === 'notMet'
      ? ' (condition not met)'
      : entry.effect.condition === 'unchecked'
        ? ' (condition not checked)'
        : ''
    : '';
  return `Used ${card}'s order${parts.length ? `: ${parts.join(', ')}` : ''}${condition}`;
}

// A trigger taken (#1904): the `triggerUsed` entry at `entry`, its offer's address, its row, its card's name and
// instance (null for the bot's deck, or a card no longer anywhere), the stages the log holds and the stage that
// comes next.
export interface PendingTrigger {
  entry: number;
  target: TriggerTarget;
  row: TriggerRow;
  name: string;
  instance: CardInstance | null;
  steps: EffectStepRecord[];
  stage: EffectStage;
}

/**
 * The stopped personnel an `unstop` stage of a trigger in progress may pick (#2197): those of the place its
 * `triggerUsed` entry recorded (`unstopScope`), still stopped, that pass the step's tests.
 */
export function triggerUnstopCandidatesOf(state: { table: TableState; log: LogEntry[] }, pending: Pick<PendingTrigger, 'entry'>, step: UnstopStep): CardInstance[] {
  const used = state.log[pending.entry];
  const scope = used?.kind === 'triggerUsed' && isNames(used.unstopScope) ? used.unstopScope : step.at || step.present ? [] : undefined;
  return scopedUnstopCandidates(state.table, step, scope);
}

/**
 * The unchosen dilemmas of the `dilemmasChosen` event a trigger in progress was taken on (#2177), the ids its
 * `triggerUsed` entry recorded, each still on the dilemma pile, in the pile's order. An `unchosenOnThis` stage keeps
 * only those of its types. A card moved off the pile since is none of them.
 */
export function unchosenCandidatesOf(state: { table: TableState; log: LogEntry[] }, pending: Pick<PendingTrigger, 'entry' | 'stage'>): CardInstance[] {
  const used = state.log[pending.entry];
  const ids = used?.kind === 'triggerUsed' && Array.isArray(used.eventUnchosen) ? used.eventUnchosen : [];
  const lead = pending.stage.lead;
  return state.table.dilemmaPile.filter((c) => ids.includes(c.id) && (lead.kind !== 'unchosenOnThis' || unchosenTypeTakes(lead, c.card)));
}

const isTriggerTarget = (t: unknown): t is TriggerTarget => {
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

const isTriggerUsed = (entry: LogEntry): entry is Extract<LogEntry, { kind: 'triggerUsed' }> =>
  entry.kind === 'triggerUsed' && isTriggerTarget(entry.target) && typeof entry.card === 'string' && isPlayEffectRecord(entry.effect);

// The stages the log holds for the trigger taken at `entry`: its own record, then each `triggerEffect` entry that names
// its offer.
function triggerRecordOf(log: LogEntry[], entry: number): EffectStepRecord[] {
  const own = log[entry];
  if (!own || !isTriggerUsed(own)) return [];
  const later = log
    .slice(entry + 1)
    .flatMap((e) => (e.kind === 'triggerEffect' && isTriggerTarget(e.target) && sameTriggerTarget(e.target, own.target) && isPlayEffectRecord(e.effect) ? e.effect.steps : []));
  return [...own.effect.steps, ...later];
}

/** The steps of a trigger row the player runs: a `botDeck` row's bot-only step (#1906) is never one. */
const triggerPlayerSteps = (row: TriggerRow): EffectStep[] =>
  row.steps.filter((s): s is EffectStep => s.kind !== 'botRedrawDilemmas' && s.kind !== 'selectAgain' && s.kind !== 'replacePick');

/**
 * The trigger in progress (#1904), derived from the log so an undo, a redo and a reload agree: the latest
 * `triggerUsed` of the current turn while its record lacks a stage of its row. Its card need not be on the table: a
 * use cost may have destroyed it, and "this personnel is killed" left it in the discard pile. Null otherwise.
 */
export function pendingTriggerOf(state: { table: TableState; log: LogEntry[] }): PendingTrigger | null {
  const { table, log } = state;
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn) return null;
    if (entry.kind !== 'triggerUsed') continue;
    if (!isTriggerUsed(entry)) return null;
    const row = triggerRowsOf(entry.card)[entry.target.row];
    if (!row) return null;
    const steps = triggerRecordOf(log, i);
    const stage = stagesOf(triggerPlayerSteps(row))[steps.length];
    if (!stage) return null;
    const instance = entry.target.source === 'botDeck' ? null : (findInstanceAnywhere(table, entry.target.source)?.instance ?? null);
    return { entry: i, target: entry.target, row, name: entry.card, instance, steps, stage };
  }
  return null;
}

// Whether a stage runs with no input of the player (#1904): a score, a fixed draw, or a change of the attempt's draw or
// spend (#2099). A take runs these at once.
const stageNeedsNoInput = (stage: EffectStage): boolean =>
  stage.lead.kind === 'score' ||
  stage.lead.kind === 'overcomeDilemmaToPile' ||
  stage.lead.kind === 'exchangeOvercomeDilemma' ||
  stage.lead.kind === 'flipMission' ||
  stage.lead.kind === 'changeDraw' ||
  (stage.lead.kind === 'changeSpend' && !stage.lead.may) ||
  // A shuffle of the dilemma pile (#2152, Temporal Delineation) in the order the `useTrigger` action carries.
  (stage.lead.kind === 'shuffle' && stage.lead.pile === 'dilemmaPile') ||
  // The hand into the draw deck (#2148, Obrist Temporal Tactician), unless the player may skip it (#2175, Briori Sector).
  (stage.lead.kind === 'shuffle' && stage.lead.withHand === true && !stage.lead.may) ||
  // The reveal of the hand (#2175, Briori Sector).
  stage.lead.kind === 'revealHand' ||
  // "Unstop each of …" (#2197, Savar Alien Pawn): every candidate.
  (stage.lead.kind === 'unstop' && stage.lead.each === true) ||
  // A random kill (#2185, Empok Nor), with the personnel the `useTrigger` action carries.
  stage.lead.kind === 'killRandom' ||
  (stage.lead.kind === 'draw' && (stage.lead.count.kind === 'fixed' || stage.lead.count.kind === 'perMission'));

// The take of a trigger offer (#1904): the offer must be one the table lists, and the pick must fit its use cost, or
// nothing changes. The cost is paid, the `triggerUsed` entry is written, and each stage that needs no input runs at
// once into that entry, so one undo takes back the cost and those stages.
function triggerUseState(
  state: GameState,
  action: { target: TriggerTarget; ids?: string[]; picks?: string[][]; subject?: string; subjects?: string[]; option?: number; order?: string[] }
): GameState {
  const offer = offerInWindow(state, action.target);
  if (!offer) return state;
  // A prevent for some personnel (#2082, #2083) names one to its count of those its filter accepts, or, named none,
  // takes them all when they are no more than its count.
  let subjects: string[] | undefined;
  const count = preventCountOf(offer.row);
  if (count) {
    const candidates = preventableSubjectsOf(offer, state.table);
    const named: unknown[] = Array.isArray(action.subjects)
      ? action.subjects
      : action.subject !== undefined
        ? [action.subject]
        : candidates.length <= count
          ? candidates
          : [];
    const distinct = [...new Set(named)];
    if (!distinct.length || distinct.length !== named.length || distinct.length > count || !distinct.every((id) => typeof id === 'string' && candidates.includes(id))) {
      return state;
    }
    subjects = distinct as string[];
  }
  const start = state.table;
  let table = start;
  let cost: TriggerCostRecord | undefined;
  // The place an `unstop` stage reads (#2197), before a cost that moves the source.
  const unstopStep = triggerPlayerSteps(offer.row).find((st): st is UnstopStep => st.kind === 'unstop');
  const unstopScope = unstopStep ? triggerUnstopScopeOf(start, unstopStep, eventMissionIndex(offer.event), offer.source?.id) : undefined;
  const useCost = offer.row.useCost;
  if (useCost) {
    const source = offer.source;
    if (useCost.kind === 'discardFromHand' || useCost.kind === 'discardFromHandChoice') {
      // A choice of discards (#2152) pays the option the action names.
      const part = useCost.kind === 'discardFromHand' ? useCost : isIndex(action.option) ? useCost.options[action.option] : undefined;
      if (!part) return state;
      const ids = Array.isArray(action.ids) ? [...new Set(action.ids)] : [];
      const allowed = discardableFromHand(part, start.hand);
      if (ids.length !== part.count || ids.length !== (action.ids?.length ?? 0) || !ids.every((id) => allowed.some((c) => c.id === id))) return state;
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
      cost = { discarded: ids.map((id) => cardName(start, id)) };
    } else if (useCost.kind === 'discardSelf' && useCost.topOfDeck) {
      // Surprise Snag (#2152): the interrupt to the discard pile, and the top of the draw deck after it.
      if (!source || start.drawDeck.length < useCost.topOfDeck) return state;
      const top = start.drawDeck.slice(0, useCost.topOfDeck);
      table = [source.id, ...top.map((c) => c.id)].reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
      cost = { destroyed: true, discardedTop: top.map((c) => cardName(start, c.id)) };
    } else if (useCost.kind === 'discardRandomFromHand') {
      // The card the page rolled; the reducer rolls nothing.
      const id = Array.isArray(action.ids) && action.ids.length === 1 ? action.ids[0] : undefined;
      if (typeof id !== 'string' || !randomDiscardsOf(start, source?.id).includes(id)) return state;
      table = tableReducer(table, { type: 'move', id, to: 'discard' });
      cost = { discarded: [cardName(start, id)] };
    } else if (useCost.kind === 'randomInvolvedToDeckBottom') {
      // The personnel the page rolled (#2196); the reducer rolls nothing.
      const id = Array.isArray(action.ids) && action.ids.length === 1 ? action.ids[0] : undefined;
      if (typeof id !== 'string' || !randomInvolvedOf(start, offer.event).includes(id)) return state;
      table = tableReducer(table, { type: 'move', id, to: 'drawDeck', position: 'bottom' });
      cost = { bottomOfDeck: [cardName(start, id)] };
    } else if (useCost.kind === 'discardTop') {
      const top = start.drawDeck.slice(0, useCost.count);
      if (top.length < useCost.count) return state;
      table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), table);
      cost = { discardedTop: top.map((c) => cardName(start, c.id)) };
    } else if (useCost.kind === 'removeSelf') {
      // Fel Hands-on (#2197): "remove him from the game", to the discard pile and set apart there.
      if (!source) return state;
      table = tableReducer(table, { type: 'move', id: source.id, to: 'discard' });
      table = tableReducer(table, { type: 'setRemovedFromGame', ids: [source.id], removedFromGame: true });
      cost = { removed: true };
    } else if (useCost.kind === 'revealSelf') {
      // U.S.S. Oberth (#2175): "reveal this card from hand". The card stays in the hand; only the entry changes.
      if (!source || !start.hand.some((c) => c.id === source.id)) return state;
      cost = { revealed: cardName(start, source.id) };
    } else if (useCost.kind === 'stopPersonnelAboard') {
      const ids = Array.isArray(action.ids) ? [...new Set(action.ids)] : [];
      const allowed = stopAboardCandidatesOf(offer, start);
      if (ids.length !== 1 || action.ids?.length !== 1 || !allowed.some((c) => c.id === ids[0])) return state;
      table = tableReducer(table, { type: 'setStopped', ids, stopped: true });
      cost = { stoppedPersonnel: ids.map((id) => cardName(start, id)) };
    } else {
      if (!source) return state;
      table =
        useCost.kind === 'stopSelf'
          ? tableReducer(table, { type: 'setStopped', ids: [source.id], stopped: true })
          : tableReducer(table, { type: 'move', id: source.id, to: 'discard' });
      // A card of the hand other than an interrupt is discarded, not destroyed (#2148, Levin's "discard this card from
      // hand"); an interrupt is destroyed: "which you destroy (place in your discard pile)" (Types of Cards › Interrupt, p. 5).
      // A personnel placed in the discard pile by its own text (#2195, Raakin) is discarded too, not destroyed.
      const discardedFromHand =
        useCost.kind === 'discardSelf' &&
        ((start.hand.some((c) => c.id === source.id) && String(source.card?.type ?? '') !== 'interrupt') || String(source.card?.type ?? '').toLowerCase() === 'personnel');
      cost =
        useCost.kind === 'stopSelf'
          ? { stopped: true }
          : useCost.kind === 'killSelf'
            ? { killed: true }
            : discardedFromHand
              ? { discarded: [cardName(start, source.id)] }
              : { destroyed: true };
    }
    if (table === start && useCost.kind !== 'revealSelf') return state;
  }
  // An interrupt's use plays it from the hand (#2083): "An interrupt is a card representing an important occurrence,
  // which you destroy (place in your discard pile) after you play it. Interrupts have no cost." (Types of Cards ›
  // Interrupt, p. 5) Or it is removed from the game: "do not place it in any discard pile" (Glossary › remove from the
  // game, p. 19). A cost that already moved it, Dessert Disaster's `discardSelf`, leaves nothing to play.
  // A revealed card (#2175, U.S.S. Oberth) is no interrupt, and stays in the hand.
  const interrupt =
    offer.row.source === 'hand' && useCost?.kind !== 'revealSelf' && offer.source && table.hand.some((c) => c.id === offer.source!.id) ? offer.source : null;
  if (interrupt) {
    const charge = moveCharge(table.segment, 'hand', 'discard', interrupt.card);
    table = tableReducer(table, { type: 'move', id: interrupt.id, to: 'discard', ...(charge?.kind === 'play' ? { cost: charge.cost } : {}) });
    if (offer.row.removeFromGame) table = tableReducer(table, { type: 'setRemovedFromGame', ids: [interrupt.id], removedFromGame: true });
    cost = { ...cost, played: offer.row.removeFromGame ? 'removed' : 'discarded' };
  }
  const faced = facedDilemmaOf(start);
  // A prevent of a dilemma's pending action (#2076) records the action on the Resolve's progress, so the re-play skips
  // it and the rest of the dilemma goes on. "In the case of dilemmas, "prevent" response actions can be taken before or
  // after any action of the dilemma" (Rulebook v4, Glossary › actions › Response actions, p. 15). The use cost is paid
  // above and nothing refunds it: "any costs of the prevented action remain paid" (p. 15). A "this personnel" row
  // prevents the action for its own card, a `preventsOne` row for the personnel it names (#2082); any other prevents it
  // whole.
  const preventing = offer.event.kind === 'aboutTo' && responseOfRow(offer.row).kind === 'prevent' ? offer.event : null;
  let prevented: { op: ResolveOp; cards: string[]; instead?: 'stop' } | undefined;
  if (preventing && table.attempt?.revealSnapshot) {
    const ids =
      subjects !== undefined
        ? subjects
        : offer.row.event.self && offer.source
          ? [offer.source.id]
          : preventing.cards.flatMap((c) => (c.id ? [c.id] : []));
    const snapshot = table.attempt.revealSnapshot;
    const instead = offer.row.instead ? { instead: offer.row.instead } : {};
    const record = { index: preventing.action, op: preventing.op, ids, ...instead };
    // The roll of the "if you cannot" branch the prevent reaches (#2077), which the action carries.
    const picks = Array.isArray(action.picks) && action.picks.every(isNames) ? { picks: action.picks.map((p) => [...p]) } : {};
    table = { ...table, attempt: { ...table.attempt, revealSnapshot: { ...snapshot, preventedActions: [...(snapshot.preventedActions ?? []), record], ...picks } } };
    // Escape's "Those personnel are stopped instead." (#2083): the prevent stops them at once, in the action's place, as
    // the card's effect and not the dilemma's (`byDilemma: false`), so the re-play leaves them untouched. The prevented
    // action still counts as not performed: "Only the word "prevent" will prevent a dilemma effect from occurring in the
    // first place" (Glossary › instead, p. 17).
    if (offer.row.instead === 'stop') table = tableReducer(table, { type: 'setStopped', ids, stopped: true });
    prevented = { op: preventing.op, cards: ids.map((id) => cardName(start, id)), ...instead };
  }
  // A prevent of the pending stop of a failing attempt (#2196) takes its personnel out of the stop, on the attempt's
  // failing state: a "this personnel" row its own card, any other row every personnel of the stop. "When you fail a
  // mission attempt involving this personnel, he is not stopped." The fail goes on.
  const failingAttempt = table.attempt;
  if (offer.event.kind === 'aboutToFail' && responseOfRow(offer.row).kind === 'prevent' && failingAttempt?.failing) {
    const ids = subjects ?? (offer.row.event.self && offer.source ? [offer.source.id] : offer.event.cards.flatMap((c) => (c.id ? [c.id] : [])));
    const notStopped = [...new Set([...(failingAttempt.failing.notStopped ?? []), ...ids])];
    table = { ...table, attempt: { ...failingAttempt, failing: { ...failingAttempt.failing, notStopped } } };
    prevented = { op: 'stop', cards: ids.map((id) => cardName(start, id)) };
  }
  // A prevent of the whole revealed dilemma (#2140, `preventRevealed`) records its source on the reveal snapshot: the
  // Resolve then overcomes the dilemma with no effect (`revealedPreventionOf`).
  const revealing = table.attempt;
  const revealSnapshot = revealing?.revealSnapshot;
  if (revealing && revealSnapshot && offer.event.kind === 'dilemmaRevealed' && preventsRevealedDilemma(offer.row) && revealSnapshot.dilemmaId === offer.event.dilemma.id) {
    table = { ...table, attempt: { ...revealing, revealSnapshot: { ...revealSnapshot, preventedBy: preventerOf(offer.source, offer.row) } } };
  }
  // The dilemma the event names (#2166), for a step that acts on it.
  const e = offer.event;
  const eventDilemma =
    e.kind === 'stopped' || e.kind === 'killed' || e.kind === 'brigged' ? e.dilemma?.id : e.kind === 'aboutToOvercome' ? e.dilemma.id : undefined;
  // The unchosen dilemmas of step 2.e (#2177), for a step that moves or examines them.
  const eventUnchosen = e.kind === 'dilemmasChosen' ? e.unchosen.map((c) => c.id).filter((id): id is string => typeof id === 'string') : undefined;
  const entry: Extract<LogEntry, { kind: 'triggerUsed' }> = {
    kind: 'triggerUsed',
    target: { ...action.target },
    card: offerCardOf(offer),
    ...(cost ? { cost } : {}),
    ...(faced ? { dilemmaId: faced.id } : {}),
    effect: { steps: [] },
    ...(prevented ? { prevented } : {}),
    ...(eventDilemma ? { eventDilemma } : {}),
    ...(eventUnchosen ? { eventUnchosen } : {}),
    ...(unstopScope ? { unstopScope } : {}),
    turn: table.turn,
    segment: table.segment,
  };
  // Between the actions of a dilemma in progress, a prevent with no steps of its own nests in the dilemma's entry, as an
  // attempt ability's use does, so the dilemma keeps one entry. Before its first action it keeps its own entry.
  const snapshot = start.attempt?.revealSnapshot;
  if (preventing && !triggerPlayerSteps(offer.row).length && snapshot?.applied?.length) {
    const { kind: _kind, turn: _turn, segment: _segment, ...use } = entry;
    const nested = withDilemmaPart(state, snapshot.dilemmaId, table, (e) => ({
      ...e,
      uses: [
        ...(e.uses ?? []),
        { ...use, at: { ops: (Array.isArray(e.ops) ? e.ops : []).map((o) => o.cards.length), selected: e.selected?.length ?? 0, checks: e.checks?.length ?? 0 } },
      ],
    }));
    if (nested) return nested;
  }
  let next: GameState = { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  // The stages that need no input, in order, each amending the entry.
  for (;;) {
    const pending = pendingTriggerOf(next);
    if (!pending || pending.entry !== next.log.length - 1 || !stageNeedsNoInput(pending.stage)) break;
    const input = pending.stage.lead.kind === 'shuffle' && action.order ? { order: action.order } : pending.stage.lead.kind === 'killRandom' && action.ids ? { ids: action.ids } : {};
    const ran = runStage(next, { kind: 'trigger', pending, stage: pending.stage }, input);
    if (!ran) break;
    next = withTriggerSteps(next, pending, [ran.record], ran.table);
  }
  // A 3.g response (#2185) that stopped or killed personnel about to face the dilemma: they do not face it, so the
  // reveal snapshot takes the group it leaves, with the roll the page made again over it (`withFaceRolls`).
  if (offer.event.kind === 'aboutToFaceDilemma') next = { ...next, table: withFacingGroup(next.table, action.picks) };
  return next;
}

/**
 * The table with its reveal snapshot's group taken again from the attempting row (#2185), after a 3.g response stopped
 * or killed some of it, and `picks`, the roll the page made over the group left (`withFaceRolls`), in place of the
 * reveal's. The label, the kept roll and the Resolve then read the group after 3.g. The table as it is when the group
 * did not change.
 */
function withFacingGroup(table: TableState, picks: string[][] | undefined): TableState {
  const attempt = table.attempt;
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || !snapshot || snapshot.resolved) return table;
  const personnel = revealSnapshotOf(table, snapshot.dilemmaId).personnel;
  const same = personnel.length === snapshot.personnel.length && personnel.every((p, i) => p.id === snapshot.personnel[i].id && p.stopped === snapshot.personnel[i].stopped);
  if (same) return table;
  const { picks: _rolled, ...rest } = snapshot;
  const kept = Array.isArray(picks) && picks.every(isNames) ? { picks: picks.map((p) => [...p]) } : {};
  return { ...table, attempt: { ...attempt, revealSnapshot: { ...rest, personnel, ...kept } } };
}

// The rolls of a 3.g response (#2185), made here so the reducer rolls nothing: the personnel a random kill takes
// (`faceKillCandidatesOf`), and the kept roll of the dilemma again over the group the response leaves.
function withFaceRolls(table: TableState, log: LogEntry[], action: Extract<GameAction, { type: 'useTrigger' }>, offer: TriggerOffer): GameAction {
  let out = action;
  if (!out.ids && offer.row.steps.some((s) => s.kind === 'killRandom')) {
    const candidates = faceKillCandidatesOf(table);
    if (candidates.length) out = { ...out, ids: [candidates[Math.floor(Math.random() * candidates.length)]] };
  }
  const next = gameReducer({ table, log, undo: [], redo: [] }, out).table;
  const snapshot = next.attempt?.revealSnapshot;
  if (!snapshot || snapshot.personnel === table.attempt?.revealSnapshot?.personnel) return out;
  const picks = revealPicksOf(next, Math.random);
  return picks ? { ...out, picks } : out;
}

// The skip of a trigger offer (#1904): one `triggerSkipped` entry, which changes no card. Since #2006 only an offer of
// the response window (`offerInWindow`) is used or skipped: an optional one waits for the mandatory ones.
function triggerSkipState(state: GameState, action: { target: TriggerTarget }): GameState {
  const offer = offerInWindow(state, action.target);
  if (!offer || !offerSkippable(offer)) return state;
  const entry: LogEntry = { kind: 'triggerSkipped', target: { ...action.target }, card: offerCardOf(offer), turn: state.table.turn, segment: state.table.segment };
  return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// A Pass (#2006): the window's optional offers, skipped in one `triggersPassed` entry, which one undo takes back.
// Refused while a mandatory response stands, or with no offer.
function triggersPassState(state: GameState): GameState {
  const pass = triggerWindowOf(state)?.pass ?? [];
  if (!pass.length) return state;
  const entry: LogEntry = {
    kind: 'triggersPassed',
    targets: pass.map((o) => ({ ...o.target })),
    cards: pass.map(offerCardOf),
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The use of an attempt ability (#1835): its change goes on `Attempt.timed`, for the rest of the attempt, in one
// `attemptAbilityUsed` entry, which one undo takes back. Refused unless the table offers it. A use in the
// `facingDilemma` window (#1956) keys its change to the faced dilemma, so the change ends with that dilemma. A
// `gainSkill` use (#1958) needs a skill among `gainSkillOptionsOf` of its target, and its change holds that skill.
// A `modify` step `by: 'discardedCost'` (#2085) multiplies its numbers by the printed cost of the cards the cost moved
// from the hand to the discard pile. A `replace` use (#2085) needs a `replacementId` among `replaceOptionsOf`, and
// changes the table with `replacedTable`, after the cost.
function attemptAbilityUseState(
  state: GameState,
  action: { id: string; index: number; targetId?: string; skill?: string; ids?: string[]; picks?: string[][]; option?: number; replacementId?: string },
): GameState {
  const offer = attemptAbilitiesOf(state).find(
    (o) =>
      o.id === action.id &&
      o.ability.index === action.index &&
      (action.targetId !== undefined ? o.targetId === action.targetId : !targetsChosenPersonnel(o.ability)),
  );
  const attempt = state.table.attempt;
  if (!offer || !attempt) return state;
  const gains = gainsSkill(offer.ability);
  if (gains !== (action.skill !== undefined)) return state;
  if (gains && !gainSkillOptionsOf(state.table, offer.targetId).includes(action.skill!)) return state;
  const replace = replaceStepOf(offer.ability);
  if (!!replace !== (action.replacementId !== undefined)) return state;
  const replacement = replace ? replaceOptionsOf(state.table, replace).find((c) => c.id === action.replacementId) : undefined;
  if (replace && !replacement) return state;
  // The cost (#1957) is paid first, on the table the entry's one undo snapshot covers.
  const cost = offer.ability.cost ?? { kind: 'none' as const };
  const paid = costPaid(state.table, cost, offer.id, offer.name, (t) => attemptingGroupOf(t)?.cards, action);
  if (!paid || !paid.table.attempt) return state;
  const faced = windowOf(offer.ability) === 'facingDilemma' ? facedDilemmaOf(state.table) : undefined;
  const step = modifyStepOf(offer.ability);
  const changes = step?.by === 'discardedCost' ? timesDiscardedCost(step.changes, state.table, paid.table) : (step?.changes ?? {});
  const skills = gains ? [action.skill!] : [];
  const timed =
    Object.keys(changes).length || skills.length
      ? [
          ...(paid.table.attempt.timed ?? []),
          {
            title: offer.ability.title,
            sourceId: offer.id,
            targetId: offer.targetId,
            changes: { ...changes },
            ...(skills.length ? { skills } : {}),
            ...(faced ? { untilDilemma: faced.id } : {}),
          },
        ]
      : paid.table.attempt.timed;
  const changed: TableState = { ...paid.table, attempt: { ...paid.table.attempt, ...(timed ? { timed } : {}) } };
  const table = replacement ? replacedTable(changed, offer.targetId, replacement.id) : changed;
  if (!table) return state;
  const entry: Extract<LogEntry, { kind: 'attemptAbilityUsed' }> = {
    kind: 'attemptAbilityUsed',
    id: offer.id,
    card: offer.name,
    ability: offer.ability.index,
    target: offer.targetName,
    changes: { ...changes },
    ...(gains ? { skill: action.skill! } : {}),
    ...(killsAtEndOfTurn(offer.ability) ? { killAtEndOfTurn: true as const } : {}),
    ...(faced ? { dilemmaId: faced.id, dilemma: faced.card ? cardDisplayName(faced.card) : faced.id } : {}),
    ...(paid.record ? { cost: paid.record } : {}),
    ...(replacement ? { replacement: replacement.card ? cardDisplayName(replacement.card) : replacement.id } : {}),
    turn: table.turn,
    segment: table.segment,
  };
  // A use between the actions of a dilemma in progress (#2069) nests in its entry, with the place it fell at. A use
  // before the first action, or outside a bot Resolve, keeps its own entry.
  const snapshot = state.table.attempt?.revealSnapshot;
  if (snapshot?.applied?.length && resolvableSnapshot(state.table, snapshot.dilemmaId)) {
    const { kind: _kind, turn: _turn, segment: _segment, ...use } = entry;
    const nested = withDilemmaPart(state, snapshot.dilemmaId, table, (e) => ({
      ...e,
      uses: [
        ...(e.uses ?? []),
        { ...use, at: { ops: (Array.isArray(e.ops) ? e.ops : []).map((o) => o.cards.length), selected: e.selected?.length ?? 0, checks: e.checks?.length ?? 0 } },
      ],
    }));
    if (nested) return nested;
  }
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The numbers of `changes` times the printed cost of the cards that went from the hand of `before` to the discard pile
// of `after` (#2085): Mardel Overseer's "discard a personnel from hand to add his or her cost". The printed cost, with
// no modifier: none applies to a card in hand.
function timesDiscardedCost(changes: Partial<Record<AmountQuantity, number>>, before: TableState, after: TableState): Partial<Record<AmountQuantity, number>> {
  const discarded = new Set(after.discard.map((c) => c.id));
  const cost = before.hand.filter((c) => discarded.has(c.id)).reduce((n, c) => n + printedCostOf(c), 0);
  return Object.fromEntries(Object.entries(changes).map(([q, d]) => [q, (d ?? 0) * cost]));
}

// A `replace` (#2085): the card `replacementId` leaves the discard pile and takes the place of `replacedId` in its away
// team or crew, unstopped, and `replacedId` goes to the discard pile. "Any effects that were about to happen to the
// original card are transferred to the replacement" (Glossary › replace, p. 19): every pending reference of the
// revealed dilemma's snapshot names the replacement, so the rest of its Resolve acts on it. Null when `replacedId` is
// in no group.
function replacedTable(table: TableState, replacedId: string, replacementId: string): TableState | null {
  const replacement = table.discard.find((c) => c.id === replacementId);
  if (!replacement) return null;
  const { notInPlay: _notInPlay, ...card } = { ...replacement, stopped: false };
  let found = false;
  // The replacement goes in right after the replaced card, which the `move` then takes out: its place.
  const joined = (cards: CardInstance[]): CardInstance[] =>
    cards.flatMap((c) => {
      if (c.id !== replacedId) return [c];
      found = true;
      return [c, { ...card, face: c.face }];
    });
  const missions = table.missions.map((slot) => ({
    ...slot,
    awayTeam: joined(slot.awayTeam),
    ships: slot.ships.map((ship) => (ship.crew ? { ...ship, crew: joined(ship.crew) } : ship)),
  }));
  if (!found) return null;
  const moved = tableReducer({ ...table, missions, discard: table.discard.filter((c) => c.id !== replacementId) }, { type: 'move', id: replacedId, to: 'discard' });
  const snapshot = moved.attempt?.revealSnapshot;
  if (!snapshot || !moved.attempt) return moved;
  const rename = <T,>(value: T): T =>
    (Array.isArray(value)
      ? value.map(rename)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rename(v)]))
        : value === replacedId
          ? replacementId
          : value) as T;
  const revealSnapshot = {
    ...snapshot,
    personnel: rename(snapshot.personnel),
    ...(snapshot.picks ? { picks: rename(snapshot.picks) } : {}),
    ...(snapshot.chosen ? { chosen: rename(snapshot.chosen) } : {}),
    ...(snapshot.applied ? { applied: rename(snapshot.applied) } : {}),
    ...(snapshot.preventedActions ? { preventedActions: rename(snapshot.preventedActions) } : {}),
  };
  return { ...moved, attempt: { ...moved.attempt, revealSnapshot } };
}

// The `dilemmaResolved` entry of the dilemma `dilemmaId` while it is in progress (#2069): the index of the latest one
// with a `progress`, or -1.
function resolvingEntryOf(log: LogEntry[], dilemmaId: string): number {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.kind === 'dilemmaResolved' && e.dilemmaId === dilemmaId && e.progress) return i;
  }
  return -1;
}

// Adds a part to the record of the dilemma in progress (#2069), with the table it left. While its `dilemmaResolved`
// entry, or that entry's continuation, is the last of the log, `amend` changes it and the undo snapshot stays, so one
// undo takes back every part since the entry began. Otherwise the part goes into a new `dilemmaContinued` entry, with
// its own undo snapshot, which later parts amend. Null when the log holds no entry of the dilemma in progress.
function withDilemmaPart(
  state: GameState,
  dilemmaId: string,
  table: TableState,
  amend: <T extends DilemmaResolvedFields>(entry: T) => T,
): GameState | null {
  const target = resolvingEntryOf(state.log, dilemmaId);
  const resolved = state.log[target];
  if (!resolved || resolved.kind !== 'dilemmaResolved') return null;
  const last = state.log.length - 1;
  const entry = state.log[last];
  if (last === target) return { table, log: [...state.log.slice(0, -1), amend(resolved)], undo: state.undo, redo: [] };
  if (entry.kind === 'dilemmaContinued' && entry.target === target) {
    return { table, log: [...state.log.slice(0, -1), amend(entry)], undo: state.undo, redo: [] };
  }
  const added: LogEntry = amend({
    kind: 'dilemmaContinued' as const,
    target,
    dilemma: resolved.dilemma,
    dilemmaId,
    ...(resolved.progress ? { progress: resolved.progress } : {}),
    ops: [],
    turn: state.table.turn,
    segment: state.table.segment,
  });
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}

// The Resolve of a dilemma that a mandatory whole-dilemma prevent offer prevents (#2140, `revealedPreventionOf`) takes
// the offer: its use nests in the dilemma's entry, so the row's limit counts it and one undo takes back both.
function withPreventUse(state: GameState, action: GameAction, entry: LogEntry | null): LogEntry | null {
  if (action.type !== 'resolveDilemma' || !action.prevented || entry?.kind !== 'dilemmaResolved') return entry;
  const offer = revealedPreventionOf(state)?.offer;
  if (!offer) return entry;
  const use: NestedTriggerUse = {
    target: { ...offer.target },
    card: offer.name,
    dilemmaId: action.dilemmaId,
    effect: { steps: [] },
    at: { ops: [], selected: 0, checks: 0 },
  };
  return { ...entry, uses: [...(entry.uses ?? []), use] };
}

// The fields a dispatch sets only once the dilemma is resolved, with its last action (#2069).
const RESOLVE_END_FIELDS = ['modifiers', 'went', 'added', 'restReturned', 'overcome', 'restUnder', 'prevented', 'returned', 'warnings'] as const;

// `entry` with the record of a later dispatch (#2069): its ops merged by op, in order, its selections, checks and
// notes after the entry's, its progress, or none once it completes the dilemma, and its end fields.
function withResolvePart<T extends DilemmaResolvedFields>(entry: T, part: DilemmaResolvedFields): T {
  const ops = (Array.isArray(entry.ops) ? entry.ops : []).map((o) => ({ op: o.op, cards: [...o.cards] }));
  for (const { op, cards } of part.ops) {
    const same = ops.find((o) => o.op === op);
    if (same) same.cards.push(...cards);
    else ops.push({ op, cards: [...cards] });
  }
  const selected = [...(entry.selected ?? []), ...(part.selected ?? [])];
  const checks = [...(entry.checks ?? []), ...(part.checks ?? [])];
  const notes = [...(entry.notes ?? []), ...(part.notes ?? [])];
  const { progress: _progress, ...rest } = entry;
  const end = Object.fromEntries(RESOLVE_END_FIELDS.filter((k) => part[k] !== undefined).map((k) => [k, part[k]]));
  return {
    ...rest,
    ...(part.progress ? { progress: part.progress } : {}),
    ...(selected.length ? { selected } : {}),
    ...(checks.length ? { checks } : {}),
    ops,
    ...(notes.length ? { notes } : {}),
    ...end,
  } as T;
}

// A later dispatch of a dilemma resolved in several (#2069): one whose snapshot already applied actions. Its record
// goes into the dilemma's entry (`withDilemmaPart`), so the dilemma keeps one `dilemmaResolved` entry and one undo.
// Null for a first dispatch, which `logEntryFor` logs as a new entry, and when the log holds no entry in progress.
function laterResolveState(state: GameState, action: Extract<TableAction, { type: 'resolveDilemma' }>): GameState | null {
  const snapshot = state.table.attempt?.revealSnapshot;
  // A press after a recorded choice (#2077) is a later one too: the choice opened the dilemma's entry.
  if (!action.actions || !(snapshot?.applied?.length || snapshot?.chosen)) return null;
  const table = tableReducer(state.table, action);
  const part = logEntryFor(state.table, action, table);
  if (!part || part.kind !== 'dilemmaResolved') return null;
  return withDilemmaPart(state, action.dilemmaId, table, (entry) => withResolvePart(entry, part));
}

// "Storil Courageous Captain: made U.S.S. Saratoga Weapons +5 until the end of this mission attempt; it is killed at
// the end of this turn" (#1835); "Security Drills: made Tasha Yar gain Security until the end of Ancient Computer"
// (#1958); a cost first (#1957), "Security Drills: placed Data on it, made …".
function attemptAbilityUsedText(entry: AttemptAbilityUse): string {
  const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
  const target = typeof entry.target === 'string' && entry.target ? entry.target : 'a card';
  const changes = entry.changes && typeof entry.changes === 'object' ? changesText(entry.changes) : '';
  const gain = typeof entry.skill === 'string' && entry.skill ? `gain ${entry.skill}` : '';
  const what = [changes, gain].filter(Boolean).join(' and ');
  const until = typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'this mission attempt';
  const replaced = typeof entry.replacement === 'string' && entry.replacement ? `replaced ${target} with ${entry.replacement}` : '';
  const made = what ? `made ${target === card ? 'itself' : target} ${what} until the end of ${until}` : replaced || 'used';
  const paid = costRecordParts(entry.cost).join(', ');
  return `${card}: ${paid ? `${paid}, ` : ''}${made}${entry.killAtEndOfTurn === true ? '; it is killed at the end of this turn' : ''}`;
}

// Adds `steps` to the record of the trigger in progress (#1904), with the table they left. While its entry is the last
// of the log, the steps amend it and the undo snapshot stays the table from before the take, so one undo takes back
// the cost and every step. Otherwise they go into one `triggerEffect` entry, which later steps amend.
function withTriggerSteps(state: GameState, pending: PendingTrigger, steps: EffectStepRecord[], table: TableState): GameState {
  const last = state.log.length - 1;
  const entry = state.log[last];
  if (pending.entry === last && entry && isTriggerUsed(entry)) {
    const amended: LogEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  if (entry?.kind === 'triggerEffect' && isTriggerTarget(entry.target) && sameTriggerTarget(entry.target, pending.target) && isPlayEffectRecord(entry.effect)) {
    const amended: LogEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: LogEntry = {
    kind: 'triggerEffect',
    target: { ...pending.target },
    card: pending.name,
    effect: { steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}

// "Distant Exploration: scored 5 points", "Hurried Departure: destroyed it, then scored 10 points" (#1904).
function triggerUsedText(entry: TriggerUse): string {
  const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
  const cost = entry.cost ?? {};
  const costParts = [
    ...(cost.destroyed === true ? ['destroyed it'] : []),
    ...(cost.killed === true ? ['killed it'] : []),
    ...(cost.removed === true ? ['removed it from the game'] : []),
    ...(cost.stopped === true ? ['stopped it'] : []),
    ...(isNames(cost.discarded) && cost.discarded.length ? [`discarded ${cardsText(cost.discarded)}`] : []),
    ...(isNames(cost.discardedTop) && cost.discardedTop.length ? [`discarded ${cardsText(cost.discardedTop)} from the top of the draw deck`] : []),
    ...(isNames(cost.stoppedPersonnel) && cost.stoppedPersonnel.length ? [`stopped ${cardsText(cost.stoppedPersonnel)}`] : []),
    ...(typeof cost.revealed === 'string' && cost.revealed ? [`revealed ${cost.revealed} from the hand`] : []),
    ...(isNames(cost.bottomOfDeck) && cost.bottomOfDeck.length ? [`placed ${cardsText(cost.bottomOfDeck)} on the bottom of the draw deck`] : []),
  ];
  const steps = isPlayEffectRecord(entry.effect) && entry.effect.steps.length ? playEffectText(entry.effect) : '';
  // A prevent of a dilemma's pending action (#2076): "prevented Data from being stopped".
  const prevented =
    entry.prevented && isNames(entry.prevented.cards) && Object.hasOwn(RESOLVE_OP_TEXT, entry.prevented.op)
      ? `prevented ${cardsText(entry.prevented.cards)} from being ${RESOLVE_OP_TEXT[entry.prevented.op]}${entry.prevented.instead === 'stop' ? ', stopped instead' : ''}`
      : '';
  // An interrupt played by its use (#2083): "then discarded Escape", "then removed The Central Command from the game".
  const played = cost.played === 'removed' ? `removed ${card} from the game` : cost.played === 'discarded' ? `discarded ${card}` : '';
  const parts = [...costParts, ...(steps ? [steps] : []), ...(prevented ? [prevented] : []), ...(played ? [played] : [])];
  return `${card}: ${parts.length ? parts.join(', then ') : 'used'}`;
}
