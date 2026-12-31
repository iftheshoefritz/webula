// The contracts between the game halves of the instruction kinds (#3217, #3167): `StageRun`, what one instruction of a
// stage leaves for the instructions after it in `runStage`, and `PromptContext`, what the prompt of a stage's lead
// reads in `useEffectStages`. A field here crosses kinds: one kind writes it and another reads it, or the loop gives it
// to every kind. A game half imports these contracts from this module, never the registry or the interpreter's files.

import type { CardInstance, TableAction, TableState } from '../../tableReducer';
import type { ConditionAt } from '../../../../../lib/tableView';
import type { CostBound } from '../../../../../lib/effectSteps';
import type { EffectStepRecord, EffectStepTail, RecordEntry } from '../record/entries';

/**
 * The state of one stage while `runStage` applies its instructions in order. Each instruction reads what the ones
 * before it left and returns the state for the ones after it; after the last, `runStage` assembles the record from
 * `record` and `tail`.
 */
export interface StageRun {
  /** The table as the instructions before left it. */
  table: TableState;
  /** The record of the stage, written by its lead (and by a few kinds after it, such as a score's points). */
  record: EffectStepRecord | null;
  /**
   * The card the stage picked: a draw of a personnel's cost, a reveal of the draw deck's top (#2874), a download. An
   * `ifPicked` or `pickedCost` draw and a place `unlessPicked` (#3042) after it read it.
   */
  picked?: CardInstance;
  /** The ship a place to a ship row placed (#2559), for a place "on that ship" after it. */
  placedShip?: string;
  /** The card a download places on top of the draw deck once the stage's instructions are done (#1811). */
  toTop?: string;
  /** The charged move of a download played aboard the played ship (#1811), which joins the play's entry. */
  played?: Extract<TableAction, { type: 'move' }>;
  /** The cards the stage's download took, for a `discard` after it (#1904). */
  downloaded: CardInstance[];
  /** The cards the stage's reveal revealed, "the cards revealed this way" of a `removeFromGame` after it (#2308). */
  revealedThisWay: CardInstance[];
  /** The cards the stage's discard from the hand took, for a place of as many after it (#2548, Rescue Captives). */
  discarded: number;
  /**
   * The cards the stage's removal took, for a draw of as many after it (#2543, Bajoran Gratitude Festival), or its place
   * of a source's picks (#2657, Second Breakfast's "return up to two of those dilemmas … and draw an equal number").
   */
  removedCount: number;
  /** The cards of the hand a `setAsideFromHand` draw set aside, in the player's order, for the place after it (#2569). */
  setAside: string[];
  /** What the instructions after the lead add to the record (`EffectStepTail`), such as a draw's `drew`. */
  tail: EffectStepTail;

  // The facts of the stage, which no instruction changes.

  /** The table as the stage started, before its first instruction. */
  readonly start: TableState;
  /** Whether the instruction is the stage's first, the one that reads the player's input. Set by the loop. */
  lead: boolean;
  /** Whether a mission of the player is completed as the stage starts. */
  readonly anyCompleted: boolean;
  /** The trigger's entry, which a selector reads (#2315, `game/select.ts`): none for another subject. */
  readonly triggerEntry?: RecordEntry;
  /** The played card's place (#2874), for a condition "at this mission"; none for another subject than a play. */
  readonly at?: ConditionAt;
  /** The trigger's source card (#2916); none for another subject. */
  readonly sourceId?: string;
  /** A number the order's cost recorded (#3052), such as a cost's discarded count; 0 for another subject. */
  readonly costBound: (bound: CostBound) => number;
}
