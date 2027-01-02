// The state of the game and its actions (#2219): `GameState` (the table, the record and the undo and redo
// histories) and `GameAction`, the actions `gameReducer` takes. `gameReducer.ts` describes the model.

import { TableAction, TableState } from '../tableReducer';
import type { RuleWarning } from '../playRules';
import type { ChargeTarget, RecordEntry, TriggerTarget } from './record/entries';
import type { BatchAction } from './record/entryFor';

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
  // A Cancel of the order in progress before its first step (#2659): the table, the cost and the interrupt it played go
  // back to how they were before the use, and its `orderUsed` entry leaves the log.
  | { type: 'cancelOrder' }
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
  // and one `orderUsed` entry, whose instructions then run as the pending order's stages.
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
  // `ids` of a random cost step: the card the page rolled (`withShuffleOrders`).
  // `insteadId` (#2617): the personnel a `killRandomPresent` prevent kills in the action's place, rolled by the page.
  // `option` is the option of a cost's discard with options (#2152); `order` the order of a dilemma-pile shuffle
  // the use runs at once (#2152, Temporal Delineation), which `withShuffleOrders` chooses.
  | {
      type: 'useTrigger';
      target: TriggerTarget;
      ids?: string[];
      picks?: string[][];
      subject?: string;
      subjects?: string[];
      option?: number;
      order?: string[];
      insteadId?: string;
      // The page's roll of a random stop of the row's effect (#2960, Tolian Soran), from 0 to 1.
      roll?: number;
      // The pick of the extra discard of a prevent of a stop (#3289, `preventStopCostOf`), paid before the row's own cost.
      extraIds?: string[];
    }
  // A skip of the trigger offer at `target` (#1904): one `triggerSkipped` entry, undone like any other.
  | { type: 'skipTrigger'; target: TriggerTarget }
  // A Pass in the response window (#2006): every optional offer that stands is skipped, in one `triggersPassed` entry.
  | { type: 'passTriggers' }
  // A use of the attempt ability `index` of the card `id` (#1835): its change for the rest of the attempt on
  // `Attempt.timed`, in one `attemptAbilityUsed` entry, which also sets up its delayed kill. `targetId` names the
  // offer's target (#1956): a row that changes a chosen personnel is offered once per personnel and needs it.
  // `ids` is the pick of the row's cost (#1957), and `option` its option (#2016), as `useOrder`'s. `replacementId` is
  // the pick of a `replace` row (#2085), a card of the discard pile among `replaceOptionsOf`, or of an `exchange` (#2921),
  // and `handIds` the cards of the hand an exchange of the hand gives.
  // `gains` (#2398) holds the keys of the gain steps' picks (`gainOptionsOf`), one per step that gains, in order.
  // `revealPicks` (#2528) is the reveal's kept roll taken again under a change of who makes the faced dilemma's
  // selections, which `withShuffleOrders` rolls; empty when no select of the play stays random.
  | {
      type: 'useAttemptAbility';
      id: string;
      index: number;
      targetId?: string;
      skill?: string;
      gains?: string[];
      ids?: string[];
      picks?: string[][];
      option?: number;
      replacementId?: string;
      handIds?: string[];
      requirementSkill?: string;
      revealPicks?: string[][];
    }
  // A spend of counters a mission allows (#1754, #2098), one entry that one undo takes back: the instructions of the
  // `spend` row of the mission at `slot`, `ids` the card a download of it picks, and `order` the shuffle of the
  // draw deck, which `withShuffleOrders` chooses.
  // `card`: the spend of a card placed on a ship (#3284), by its id, in place of the mission's at `slot`.
  | { type: 'missionSpend'; slot: number; card?: string; ids?: string[]; order?: string[] }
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

// The cards of the opponent's dilemma pile a play of `action` revealed (#1738), from the `costReveal` of
// its moves, or none. The page opens the reveal panel on them.
export function actionReveal(action: GameAction): string[] {
  const actions = action.type === 'batch' ? action.actions : [action];
  return actions.flatMap((a) => (a.type === 'move' && a.costReveal?.length ? a.costReveal : []));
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
  /** The examined cards an examine removes from the game (#2619, `restEach`). */
  removed?: string[];
  shipId?: string;
  handId?: string;
  tableId?: string;
  /** The cards of the draw deck an exchange of the discard pile with the draw deck puts in the discard pile (#2282, #2303). */
  deckIds?: string[];
  order?: string[];
  ruleWarnings?: RuleWarning[];
  /** The skill a `chooseValue` of a skill records (#1837). */
  skill?: string;
  /** The affiliation a `chooseValue` of an affiliation picks (#2025), lowercased; absent when none qualifies. */
  affiliation?: string;
  /** The mission slot a place to a ship row puts the ship at (#2021, #2347); absent for an instruction with no effect. */
  missionIndex?: number;
  /** The card title a `nameCard` instruction records (#2024). */
  name?: string;
  /** The copies of the named dilemma a `takeNamedDilemmas` of `removeChosen` removes (#2620): none, one, or each. */
  remove?: 'none' | 'one' | 'each';
  /** The place of the option a `chooseOne` instruction picks (#2018). */
  option?: number;
  /**
   * The opponent's total of a combat's result (#2649): the one place it comes in, typed by the player today, supplied
   * by a modelled opponent (#2242) later. Nothing else reads it as typed.
   */
  opponentTotal?: number;
  /**
   * Whether the opponent prevents the combat the player is about to win (#2736, `CombatInstruction.preventable`): typed by the
   * player today, supplied by a modelled opponent later, as `opponentTotal`.
   */
  opponentPrevents?: boolean;
  /**
   * The page's roll, from 0 to 1, of a `randomFromHand` discard of the stage (#2531, `withShuffleOrders`), or of a
   * `randomFromSource` removal (#2689), or of a `randomPresent` return (#2784).
   */
  roll?: number;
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
