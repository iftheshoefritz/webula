// The data half of the instruction kind `forbid` (#3224, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/forbid.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a forbid from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { CardSelector, DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * The verb stop, forbidden for a time (#2685): each personnel of `of` cannot be stopped `by` dilemmas until the end of the
 * turn, a `TimedChange` with `cannotBeStoppedByDilemmas` on the table's `turnTimed`, which the next turn clears. Leap of
 * Faith's "he or she cannot be stopped by dilemmas until the end of this turn". With `kill` (#2869), it cannot be killed
 * by dilemmas either, a `TimedChange` with `cannotBeKilledByDilemmas` too: George Primmin Starfleet Security's "That
 * personnel cannot be killed or stopped by dilemmas until the end of turn", Janice Rand Captain's Yeoman's. The shape of the
 * modifier rows' `stop: 'forbid'` (Lore The One), for a time. "When a card is selected to perform an action and that card
 * cannot perform that action, that action is ignored." (7. Execute Orders, p. 11) It needs no input, so a take runs it
 * at once, but for a `pickedPersonnel` (#3090), whose pick the player makes in the panel.
 */
export type ForbidInstruction =
  ForbidStopInstruction | ForbidAttemptInstruction | ForbidRandomSelectionInstruction | ForbidCombatInstruction;

export interface ForbidStopInstruction {
  kind: 'forbid';
  verb: 'stop';
  /** The verb kill too (#2869): "cannot be killed or stopped by dilemmas". */
  kill?: true;
  of: CardSelector | PickedPersonnelOf;
  /** `anything` (#3090): "cannot be stopped until the end of this turn", by no dilemma, effect, combat, fail or cost. */
  by: 'dilemmas' | 'anything';
  until: 'turn';
}

/**
 * One unstopped personnel the player commands, picked when the stage runs (#3090), herself or himself too when the test
 * passes: Janice Rand Captain's Yeoman's "name a unique [TOS] personnel"; with `present`, of the away team or crew of the
 * effect's card, Jeffrey Pierce On The Edge's "choose a [SF] personnel present". With no candidate the instruction marks no one.
 */
export interface PickedPersonnelOf {
  kind: 'pickedPersonnel';
  present?: true;
  test: DownloadTest[];
  text: string;
}

/**
 * A random selection, forbidden for a time (#2950): each personnel of `of` is excluded from random selections until the
 * end of the attempt, Fennim Incisive Physician's "you may exclude a personnel present from random selections until the
 * end of the mission attempt". "When a card is to be chosen by random selection, shuffle together all eligible cards"
 * (Glossary › selections, p. 19): an excluded personnel is no eligible card. A `TimedChange` with the selection
 * `excludeChosen` keyed to the personnel itself, on the attempt, which ends with it; the bot's play of each dilemma of
 * the attempt reads it (`faceExcludedOf`), as it reads Shrouded in Light's for one dilemma. It needs no input.
 */
export interface ForbidRandomSelectionInstruction {
  kind: 'forbid';
  verb: 'randomSelection';
  of: CardSelector;
  until: 'attempt';
}

/**
 * The verb attempt, forbidden for a time (#2671): the mission of the trigger's event cannot be attempted until the end
 * of the turn, a `TimedChange` with `cannotBeAttempted` keyed to that mission card on the table's `turnTimed`, which the
 * next turn clears. Indomitable's "You cannot attempt that same mission again this turn." The use's entry records the
 * event's mission (`eventMission`). Like every attempt rule it only warns (`attemptWarningsOf`).
 */
export interface ForbidAttemptInstruction {
  kind: 'forbid';
  verb: 'attempt';
  of: { kind: 'eventMission' };
  until: 'turn';
}

/**
 * The verb begin combat, forbidden for a time (#3070): the player cannot begin a combat or an engagement until the end
 * of the turn, a `TimedChange` with `cannotBeginCombat` on the table's `turnTimed`, which the next turn clears. Maleth's
 * "You cannot begin another combat or engagement this turn." No group may begin one then (`beginGroupsOf`), so no order
 * that begins one is offered.
 */
export interface ForbidCombatInstruction {
  kind: 'forbid';
  verb: 'beginCombat';
  until: 'turn';
}

/** "You cannot attempt that same mission again this turn." (#2671): the event's mission, until the end of the turn. */
export const cannotAttemptEventMissionThisTurn = (): ForbidAttemptInstruction => ({
  kind: 'forbid',
  verb: 'attempt',
  of: { kind: 'eventMission' },
  until: 'turn',
});
/** "You cannot begin another combat or engagement this turn." (#3070, Maleth). */
export const cannotBeginCombatThisTurn = (): ForbidCombatInstruction => ({ kind: 'forbid', verb: 'beginCombat', until: 'turn' });

export const forbidSpec: InstructionSpec<ForbidInstruction> = {
  // Not automatic: it leads a stage of its own.
  follows: () => false,
};
