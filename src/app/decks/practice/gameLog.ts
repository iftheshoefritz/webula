// The game log of the practice table (#1065): a readable record of the actions that changed the
// game, grouped by turn. It lives next to the table state and not inside it. The saved game (#976)
// holds its entries (#1400), so a reload keeps the log, and a restore brings it back. A new deal
// and a reset each start an empty log.
//
// The entries are structured data. `logEntryText` and `gameLogText` in `gameLogText.ts` turn them
// into text, so the wording can change without a change to the stored entries. An entry holds only what the text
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
import { CardInstance, cardsAt, drawReshuffles, shuffledIds, facedDilemmaOf, findInstanceAnywhere, MoveTarget, ResolveOp, resolvableSnapshot, revealSnapshotOf, TableAction, TableState, TableZone, tableReducer } from './tableReducer';
import { attemptWarningsOf } from './attemptRules';
import { drawWarningsOf, ruleWarningsOf, type RuleWarning } from './playRules';
import { branchPicksOf, faceHooksOf, revealPicksOf } from './attempt';
import { printedCostOf, tableViewOf } from './tableView';
import { CostPlace, costPlayOf, drawCharge, moveCharge, printedCost } from '../../../lib/playCost';
import { resolveModelOf, resolveStagesOf } from '../../../lib/resolveModels';
import { PlayConditionState, PlayModel, playConditionOf, playModelOf, playStagesOf } from '../../../lib/playModels';
import { costPartsOf, costPickCount, OrderCost, OrderCostPart, OrderModel, orderModelOf, orderStagesOf, partNeedsPick } from '../../../lib/orderModels';
import { inPlayRowOf } from './keptAffiliation';
import { chooseAffiliationOptions, chooseSkillOptions, nameCardTitles, costCandidates, costPayable, discardPileCards, destroyEventCandidates, placeShipMissionsOf, removableDilemmasOf, completedMissionSlots, namedDilemmaCopies, revealedDilemmasOf, orderCardOf, orderCardsOf, OrderCard, removeDamageCandidates, removeDamageShipsOf, shipAboardOf, unstopCandidates } from './orders';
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
  type DownloadTest,
} from '../../../lib/effectSteps';
import { botDeckRowsOf, botTriggerRowsFor, preventCountOf, responseOfRow, triggerRowsOf, type TriggerRow } from '../../../lib/triggers';
import { botPileTriggerTitles } from '../../../lib/dilemmaBot/botPiles';
import { aboutToFailTriggersOf, dilemmaPreventionOf, endOfTurnOffered, faceKillCandidatesOf, offerCardOf, offerInWindow, offerSkippable, preventableSubjectsOf, randomDiscardsOf, randomInvolvedOf, preventerOf, preventsRevealedDilemma, revealedPreventionOf, sameTriggerTarget, stopAboardCandidatesOf, triggerWindowOf, type TriggerOffer } from './triggers';
import { attemptAbilitiesOf, attemptingGroupOf, gainSkillOptionsOf, modifyStepOf, replaceOptionsOf, targetsChosenPersonnel } from './attemptAbilities';
import { gainsSkill, killsAtEndOfTurn, replaceStepOf, windowOf } from '../../../lib/attemptAbilities';
import type { AmountQuantity } from '../../../lib/modifiers/model';
import { choiceDiscardTop, isCountedChoice, isDownloadChoice, isPersonnelChoice } from '../../../lib/costModels/model';
import { cardHasIcon, chosenPersonnel, downloadCopyOf, exchangeCandidatesOf, exchangeMatches, personnelCandidateGroups, personnelChoiceDelta } from './personnelChoice';
import type { CostTurnPlay, CostUse, PendingDiscount } from '../../../lib/costModels/model';
import { cappedLimit } from '../../../lib/costModels/registry';
import { costFactsOf, slotQuadrantOf, turnPlayOf } from './costFacts';
import { playPasses, type PlayTest } from '../../../lib/tableView';
import { missionModelsWith, type MissionSpendModel } from '../../../lib/missionModels';
import { commandsMissionTitled, slotsTitled, spendCandidatesOf, spendChoiceStep, type SpendCandidate } from './missionSpends';
import { type BotDeckUse, type ChargeTarget, type DilemmaResolvedFields, type EffectRecordStepName, type EffectStepRecord, type EffectStepTail, type RecordEntry, type RecordPlace, type NestedTriggerUse, type OrderCostRecord, type PlayEffectRecord, type PlayEffectStepRecord, type TriggerCostRecord, type TriggerTarget, entrySegment, isIndex, isNames, isPlayEffectRecord, isTriggerTarget, moveCosts, moveEffects, sameTarget } from './game/record/entries';
import { cardName, completionOf, costDestination, recordEntryFor, missionName, moveEntry, tableZoneKey, type BatchAction } from './game/record/entryFor';
import { type RecordCharge, abilityUsable, effectiveRecord, entryCharges, pendingDiscountsOf, tableLimits, turnChoiceTaken, turnCounterLimit, turnPlaysOf, uncappedTurnCounterLimit } from './game/record/facts';

// `batch` (`BatchAction`): several table actions that are one player action (#1065).
// `undo` (#1194) takes back the player action of the last log entry, and makes no entry of its own.
// `redo` (#1403) does again the last action that undo took back.
export type GameAction =
  | TableAction
  | BatchAction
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
  | { type: 'restore'; state: TableState; log?: RecordEntry[]; undo?: TableState[]; redo?: RedoStep[] };

export interface GameState {
  table: TableState;
  log: RecordEntry[];
  // The table from just before the action of each of the last entries of `log`, in the same order.
  // A restored log (#1400) has no snapshots, so `undo` can be shorter than `log`: its last snapshot
  // belongs to the last entry, and undo goes back to it.
  undo: TableState[];
  // The steps undo took back, the last undone last: each its entry and the table its action left.
  // Redo puts that table back, and never runs the action again, so a redone shuffle keeps its order.
  redo: RedoStep[];
}

export interface RedoStep {
  entry: RecordEntry;
  table: TableState;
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
  const entry = withPreventUse(state, action, recordEntryFor(state.table, action, table));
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

const turnFactsOf = (log: RecordEntry[], turn: number): TurnFacts => ({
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
  log: RecordEntry[] = [],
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

// The counters the uses taken on `charge` took off (#1713).
const usedAmount = (charge: RecordCharge): number => (charge.uses ?? []).reduce((sum, u) => (u.used ? sum + u.amount : sum), 0);

// The entry of a correction of a charge, or null when the action names no charge or changes nothing.
// A cost below 0 is 0.
// A counted choice's correction (#1695) names its count, and makes an entry when only the count changes.
function chargeCorrectionEntry(
  state: GameState,
  action: { target: ChargeTarget; cost: number; source?: string; count?: number; named?: string }
): RecordEntry | null {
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
  const entry = effectiveRecord(state.log)[target.entry];
  const move = entry?.kind === 'move' && target.move !== undefined ? entry.moves[target.move] : undefined;
  const name = move && target.card !== undefined ? move.cards[target.card] : null;
  const instance = move && name ? playedCardOnTable(state.table, name, move.to) : null;
  return instance ? tableReducer(state.table, { type: 'setNamed', id: instance.id, named, namedTurn: state.table.turn }) : state.table;
}

// The entry of a change of the current turn's limit, or null at 0 going down. A change by a model's
// choice names its source and the charge that offered it (#1655), or no charge for a choice of the turn
// (#1704), which a model makes once a turn. Under a cap (#1704) a raise still counts, against the uncapped
// limit, and a lowering lowers the limit shown.
function counterLimitEntry(state: GameState, action: { delta: number; source?: string; target?: ChargeTarget }): RecordEntry | null {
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
  const entry = { ...limit, stopped: chosen.map((c) => c.name), affiliations } as RecordEntry;
  const table = tableReducer(state.table, { type: 'setStopped', ids: chosen.map((c) => c.id), stopped: true });
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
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
  const entry: RecordEntry = {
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
export function costUseAvailable(table: TableState, use: Pick<CostUse, 'id' | 'effect' | 'title' | 'limit'>, log?: RecordEntry[]): boolean {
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
    const entry: RecordEntry = {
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
  const entry: RecordEntry = {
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
  const entry = { ...correction, discarded: top.map((c) => cardName(state.table, c.id)) } as RecordEntry;
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The entry of a dismiss of a pending discount (#1656), or null when no pending discount of the
// current turn came from the play at `target`.
function discountDismissedEntry(state: GameState, action: { target: ChargeTarget }): RecordEntry | null {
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
function resolvingPlayOf(log: RecordEntry[], name: string): ChargeTarget | null {
  return resolvingMoveOf(log, name)?.target ?? null;
}

// The last move into the resolving zone in the effective log (#1764), with its charge, or null with none.
function resolvingMoveOf(log: RecordEntry[], name: string): { target: ChargeTarget | null; fromDiscard: boolean } | null {
  const effective = effectiveRecord(log);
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
export function resolvingRecalled(state: { table: TableState; log: RecordEntry[] }): boolean {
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
  const entry: RecordEntry = {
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
export function resolveStageOf(state: { table: TableState; log: RecordEntry[] }): EffectStage | null {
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

type PendingSubjectReader = (state: { table: TableState; log: RecordEntry[] }) => EffectSubject | null;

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

export function effectSubjectOf(state: { table: TableState; log: RecordEntry[] }): EffectSubject | null {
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
      if (!Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const allowed = new Set(discardPileCards(table).map((c) => c.id));
      if (ids.length !== input.ids.length || ids.length > step.upTo || !ids.every((id) => allowed.has(id))) return null;
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck' }), table);
      record = { step: 'fromDiscard', cards: ids.map((id) => cardName(start, id)) };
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
      if (subject.kind !== 'order' || !Array.isArray(input.ids)) return null;
      const ids = [...new Set(input.ids)];
      const allowed = new Set(unstopCandidates(table, step, subject.pending.id).map((c) => c.id));
      if (ids.length !== input.ids.length || ids.length > step.upTo || !ids.every((id) => allowed.has(id))) return null;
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
    const entry: RecordEntry = {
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
  const entry: RecordEntry = {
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
function playsHereThisTurn(table: TableState, log: RecordEntry[], mission: string, play: PlayTest): number[] {
  const here = (to: RecordPlace): boolean => (to.kind === 'awayTeam' && to.mission === mission) || (to.kind === 'on' && to.card === mission);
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
export function missionSpendOffersOf(table: TableState, log: RecordEntry[]): SpendOffer[] {
  if (table.segment !== 'playAndDraw') return [];
  const effective = effectiveRecord(log);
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
  const entry: RecordEntry = { kind: 'missionSpend', mission: offer.mission, cost: offer.spend.counters, steps, turn: table.turn, segment: table.segment };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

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
function playEffectRecordOf(log: RecordEntry[], target: ChargeTarget): PlayEffectRecord {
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
function playedCardOnTable(table: TableState, name: string, to: RecordPlace): CardInstance | null {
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
// of the segment, the card leaving the table and a Cancel of the play (`effectiveRecord`) end it. Null otherwise.
export function pendingPlayEffectOf(state: { table: TableState; log: RecordEntry[] }): PendingPlayEffect | null {
  const { table } = state;
  if (table.segment !== 'playAndDraw') return null;
  const log = effectiveRecord(state.log);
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
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: RecordEntry = {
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
// effect. Nothing writes `RecordMove.named` any more; an old save's still reads.
function setNamedState(state: GameState, action: { id: string; named?: string }): GameState {
  const table = tableReducer(state.table, { type: 'setNamed', id: action.id, ...(action.named ? { named: action.named } : {}) });
  if (table === state.table || !action.named) return table === state.table ? state : { ...state, table, redo: [] };
  const found = findInstanceAnywhere(table, action.id);
  if (!found) return state;
  const name = cardName(table, action.id);
  const on = typeof found.zone === 'object' && found.zone.zone === 'on' ? cardName(table, found.zone.targetId) : undefined;
  const entry: RecordEntry = {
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

const isOrderUsed = (entry: RecordEntry): entry is Extract<RecordEntry, { kind: 'orderUsed' }> =>
  entry.kind === 'orderUsed' && typeof entry.id === 'string' && typeof entry.card === 'string' && isIndex(entry.order) && isPlayEffectRecord(entry.effect);

// The stages the log holds for the order at `entry`: its own record, then each `orderEffect` entry that names it.
function orderRecordOf(log: RecordEntry[], entry: number): EffectStepRecord[] {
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
export function pendingOrderOf(state: { table: TableState; log: RecordEntry[] }): PendingOrder | null {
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
 * The `botDeck` row on `dilemmasDrawn` the bot may use to redraw its dilemmas now (#1563, #2113), with its use, or
 * null: the first row of its pile's trigger titles whose `limit` the uses in the log leave open. `botRedraws` takes
 * its `botPolicy`, and `gameReducer` refuses a `botAttempt` with `redrawn` when there is none.
 */
export function botRedrawUseOf(state: { table: TableState; log: RecordEntry[] }): { row: TriggerRow; use: BotDeckUse } | null {
  for (const row of botTriggerRowsFor(botPileTriggerTitles(state.table.botPile), 'dilemmasDrawn')) {
    const use = { title: row.title, row: botDeckRowsOf(row.title).indexOf(row) };
    if (abilityUsable(state.log, state.table.turn, { kind: 'botDeck', title: use.title, index: use.row }, row.limit)) return { row, use };
  }
  return null;
}

// A bot attempt with a redraw (#2113): refused when no `botDeck` row is left to use, else applied as any table action,
// and its entry records the use.
function botRedrawState(state: GameState, action: Extract<TableAction, { type: 'botAttempt' | 'botDrawDilemmas' }>): GameState {
  const found = botRedrawUseOf(state);
  if (!found) return state;
  const table = tableReducer(state.table, action);
  const entry = recordEntryFor(state.table, action, table);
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
export function availableOrdersOf(state: { table: TableState; log: RecordEntry[] }): OrderCard[] {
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
  const entry: RecordEntry = {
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
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  if (entry?.kind === 'orderEffect' && entry.target === pending.entry && isPlayEffectRecord(entry.effect)) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: RecordEntry = {
    kind: 'orderEffect',
    target: pending.entry,
    card: pending.name,
    effect: { steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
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
 * The unchosen dilemmas of the `dilemmasChosen` event a trigger in progress was taken on (#2177), the ids its
 * `triggerUsed` entry recorded, each still on the dilemma pile, in the pile's order. An `unchosenOnThis` stage keeps
 * only those of its types. A card moved off the pile since is none of them.
 */
export function unchosenCandidatesOf(state: { table: TableState; log: RecordEntry[] }, pending: Pick<PendingTrigger, 'entry' | 'stage'>): CardInstance[] {
  const used = state.log[pending.entry];
  const ids = used?.kind === 'triggerUsed' && Array.isArray(used.eventUnchosen) ? used.eventUnchosen : [];
  const lead = pending.stage.lead;
  return state.table.dilemmaPile.filter((c) => ids.includes(c.id) && (lead.kind !== 'unchosenOnThis' || unchosenTypeTakes(lead, c.card)));
}

const isTriggerUsed = (entry: RecordEntry): entry is Extract<RecordEntry, { kind: 'triggerUsed' }> =>
  entry.kind === 'triggerUsed' && isTriggerTarget(entry.target) && typeof entry.card === 'string' && isPlayEffectRecord(entry.effect);

// The stages the log holds for the trigger taken at `entry`: its own record, then each `triggerEffect` entry that names
// its offer.
function triggerRecordOf(log: RecordEntry[], entry: number): EffectStepRecord[] {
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
export function pendingTriggerOf(state: { table: TableState; log: RecordEntry[] }): PendingTrigger | null {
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
  const entry: Extract<RecordEntry, { kind: 'triggerUsed' }> = {
    kind: 'triggerUsed',
    target: { ...action.target },
    card: offerCardOf(offer),
    ...(cost ? { cost } : {}),
    ...(faced ? { dilemmaId: faced.id } : {}),
    effect: { steps: [] },
    ...(prevented ? { prevented } : {}),
    ...(eventDilemma ? { eventDilemma } : {}),
    ...(eventUnchosen ? { eventUnchosen } : {}),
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
function withFaceRolls(table: TableState, log: RecordEntry[], action: Extract<GameAction, { type: 'useTrigger' }>, offer: TriggerOffer): GameAction {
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
  const entry: RecordEntry = { kind: 'triggerSkipped', target: { ...action.target }, card: offerCardOf(offer), turn: state.table.turn, segment: state.table.segment };
  return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// A Pass (#2006): the window's optional offers, skipped in one `triggersPassed` entry, which one undo takes back.
// Refused while a mandatory response stands, or with no offer.
function triggersPassState(state: GameState): GameState {
  const pass = triggerWindowOf(state)?.pass ?? [];
  if (!pass.length) return state;
  const entry: RecordEntry = {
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
  const entry: Extract<RecordEntry, { kind: 'attemptAbilityUsed' }> = {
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
function resolvingEntryOf(log: RecordEntry[], dilemmaId: string): number {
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
  const added: RecordEntry = amend({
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
function withPreventUse(state: GameState, action: GameAction, entry: RecordEntry | null): RecordEntry | null {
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
// Null for a first dispatch, which `recordEntryFor` logs as a new entry, and when the log holds no entry in progress.
function laterResolveState(state: GameState, action: Extract<TableAction, { type: 'resolveDilemma' }>): GameState | null {
  const snapshot = state.table.attempt?.revealSnapshot;
  // A press after a recorded choice (#2077) is a later one too: the choice opened the dilemma's entry.
  if (!action.actions || !(snapshot?.applied?.length || snapshot?.chosen)) return null;
  const table = tableReducer(state.table, action);
  const part = recordEntryFor(state.table, action, table);
  if (!part || part.kind !== 'dilemmaResolved') return null;
  return withDilemmaPart(state, action.dilemmaId, table, (entry) => withResolvePart(entry, part));
}

// Adds `steps` to the record of the trigger in progress (#1904), with the table they left. While its entry is the last
// of the log, the steps amend it and the undo snapshot stays the table from before the take, so one undo takes back
// the cost and every step. Otherwise they go into one `triggerEffect` entry, which later steps amend.
function withTriggerSteps(state: GameState, pending: PendingTrigger, steps: EffectStepRecord[], table: TableState): GameState {
  const last = state.log.length - 1;
  const entry = state.log[last];
  if (pending.entry === last && entry && isTriggerUsed(entry)) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  if (entry?.kind === 'triggerEffect' && isTriggerTarget(entry.target) && sameTriggerTarget(entry.target, pending.target) && isPlayEffectRecord(entry.effect)) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: RecordEntry = {
    kind: 'triggerEffect',
    target: { ...pending.target },
    card: pending.name,
    effect: { steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}
