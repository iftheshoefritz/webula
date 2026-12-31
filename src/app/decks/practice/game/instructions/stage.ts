// The contracts between the game halves of the instruction kinds (#3217, #3167): `InstructionRunner`, what a game half
// answers; `StageRun`, what one instruction of a stage leaves for the instructions after it in `runStage`; and
// `PromptContext`, what the prompt of a stage's lead reads in `useEffectStages`. A field here crosses kinds: one kind writes it and another reads it, or the loop gives it
// to every kind. A game half imports these contracts from this module, never the registry or the interpreter's files.

import type { CardInstance, TableAction, TableState } from '../../tableReducer';
import type { ConditionAt } from '../../../../../lib/tableView';
import type { CostBound, Instruction, NameCardOf } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import type { EffectStepRecord, EffectStepTail, RecordEntry } from '../record/entries';
import type { EffectStepInput, GameAction, GameState } from '../state';
import type { EffectSubject, PendingOrder, PendingPlayEffect, PendingTrigger, StageSubject } from '../pending';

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
  /**
   * The game as the stage started (#3222), set by `runStage`: a half reads the subject's entries in its log, such as the
   * order's recorded cost (`destroy`).
   */
  readonly state: GameState;
  /**
   * What the stage belongs to (#3222), set by `runStage`: the resolving event, a play, an order, a trigger, a mission's
   * spend or a state effect. `discard`, `kill` and `destroy` read it, such as the ability's own card (`abilityCardOf`).
   */
  readonly subject: StageSubject;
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

/**
 * What the prompt of a stage's lead reads (`stageView` in `useEffectStages`), built once for each stage it shows. The
 * prompt reads the game and the subjects in progress, and gives the player's input to `send`.
 */
export interface PromptContext {
  /** The table as it stands. */
  table: TableState;
  /** The game, whose log holds the entries of the subjects in progress, such as the order's recorded cost (#3052). */
  game: GameState;
  /** Dispatches the stage's one `effectStep` action with the player's input. */
  send: (input: EffectStepInput) => void;
  /** The card whose ability the stage is, for an instruction that reads it (#1837, an order's choice). */
  sourceId?: string;
  /** The pending "when you play" effect whose stage this is (#1800); none for another subject. */
  played: PendingPlayEffect | null;
  /**
   * The pending "when you play" effect of the page (#3225), whatever stage is shown, written by `stageView`: a reveal of
   * the hand's prompt reads it (Spock Flirting with Danger's confirm, #3089).
   */
  pendingPlay: PendingPlayEffect | null;
  /** The order in progress (#1866), whatever stage is shown. */
  pendingOrder: PendingOrder | null;
  /** The trigger taken whose stages need input (#1904), whatever stage is shown: a selector reads its entry. */
  pendingTrigger: PendingTrigger | null;
  /** Whether a mission of the player is completed. */
  anyMissionCompleted: boolean;
  /** The stage's instructions, its lead first (#3222): a discard's prompt reads the draw after it. Set by `stageView`. */
  steps: readonly Instruction[];
  /** The titles a `nameCard` offers, and what it names (#2135). */
  nameCardOptionsOf: (of: NameCardOf, sourceId?: string) => { what: string; titles: string[] };
  /**
   * The dilemma titles a `takeNamedDilemmas` offers (#2026, `nameableDilemmaTitles`), which read the page's card data.
   * Written by `stageView`; read by the prompt of `takeNamedDilemmas`.
   */
  nameableDilemmaTitles: () => string[];
  /** The option a `chooseOne` with costs has chosen and not yet paid (#2567). Page state, cleared with the payment. */
  optionPick: number | undefined;
  /** Sets `optionPick`. */
  setOptionPick: (i: number | undefined) => void;
}

/** The action of a stage's input, which a roll fills in before the dispatch (`withShuffleOrders`). */
export type EffectStepAction = Extract<GameAction, { type: 'effectStep' }>;

/**
 * What a roll reads of the stage besides its own instruction (#3225), written by `withShuffleOrders`: the stage's
 * instructions, what it belongs to (`effectSubjectOf`), none for a roll outside the page, and the setting of the rules. A shuffle's order reads
 * them, such as the cards a take or a place of the stage sends into the draw deck.
 */
export interface RollStage {
  steps: readonly Instruction[];
  subject?: EffectSubject;
  /**
   * The setting "Check uniqueness and limits" (#1821), written by `withShuffleOrders` (its `checkRules`): a download's
   * roll reads it for the warnings of a play aboard a ship (#3229). Every other roll ignores it.
   */
  checkRules?: boolean;
}

/** What the game half of a kind answers for one of its records. */
export interface RecordSpec<R> {
  /** Whether a stored record of the name is well formed (`isEffectStepRecord`), past the checks of the tail. */
  isValid: (s: Record<string, unknown>) => boolean;
  /** The record's own clauses of the log (`effectStageClauses`), before the tail's. `event` names the resolving event. */
  clauses: (s: R, event?: string) => string[];
}

/**
 * What the game half of an instruction kind answers for the questions across kinds (the registry,
 * `game/instructions/index.ts`). `R` is the records of the stages the kind leads, which its `records` own. `W` (#3230)
 * is the record names it writes and does not own, each owned by another moved kind, which the registry checks against
 * the moved names: `fromDiscard`, `take`'s, for an exchange of the discard pile with the draw deck, and for a place
 * (#3231). None by default.
 */
export interface InstructionRunner<I extends Instruction, R extends { step: string }, W extends string = never> {
  /** The name a record gives the stage the instruction leads (`recordStepName`). */
  recordName: (i: I) => R['step'] | W;
  /** Whether a trigger's stage led by the instruction runs with no panel, at once (`stageNeedsNoInput`). */
  leadsWithoutInput: (i: I) => boolean;
  /**
   * Applies the instruction to the stage (`runStage`): the state for the instructions after it, or null when the input
   * does not fit, so the stage changes nothing.
   */
  run: (i: I, input: EffectStepInput, stage: StageRun) => StageRun | null;
  /** The panel or prompt of a stage the instruction leads (`stageView`), or undefined for none. */
  prompt: (i: I, ctx: PromptContext) => ResolveStep | undefined;
  /**
   * The random roll of the stage, carried by its action so undo, redo and a reload give the same result
   * (`withShuffleOrders`): the action with the roll, or undefined when the instruction rolls nothing here.
   */
  roll?: (i: I, table: TableState, action: EffectStepAction, stage: RollStage) => EffectStepAction | undefined;
  /**
   * Whether the order the instruction's roll gives is the stage's and ends its rolls (#3225): a draw of dilemmas' and a
   * shuffle of the dilemma pile's. Any other roll goes on, to the rolls after it. None: it goes on.
   */
  rollEnds?: (i: I) => boolean;
  /** The check and the log text of each record the kind writes as a stage's lead. */
  records: { [N in R['step']]: RecordSpec<Extract<R, { step: N }>> };
}
