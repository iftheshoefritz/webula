// The data half of the instruction kind `score` (#3223, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/score.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a score from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { CardSelector } from '../effectSteps';
import type { InstructionSpec } from './index';
import { coverUsers } from './shared';

export interface ScoreInstruction {
  kind: 'score';
  points: number;
  /** `points` for each card the instruction before picked (#1909, Ba'ku Planet: "Score 5 points for each."). */
  perPick?: true;
  /**
   * `points` for each different species of the cards of the selector (#2262, Risa Shore Leave: the users of the cover):
   * each personnel's whole `species` value, as Cheron counts.
   */
  perSpeciesOf?: CardSelector;
  /**
   * `points` for each unstopped personnel of the cards of the selector (#2461, One With the Borg: "score 5 points for
   * each personnel you command but do not own"). A stopped personnel meets no "for each … you command" (#1751).
   */
  perPersonnelOf?: CardSelector;
  /**
   * `points` for each mission slot of the player marked completed (#2869, Telari: "lose 5 points for each completed
   * mission you command"), as the download's `perCompletedMission` counts them. With none completed, no points.
   */
  perCompletedMission?: true;
  /**
   * Only while the player commands a mission of this type, else no points (#2402, Homeward Bound: "if you command a
   * planet mission, lose 5 points"). "You command each card you have in play" (Play and Draw Cards › Important Game
   * Terms, p. 9), the missions too.
   */
  ifCommandsMission?: 'planet' | 'space';
  may?: boolean;
}

export const score = (points: number): ScoreInstruction => ({ kind: 'score', points, may: true });
/** "Lose `points` points" (#2189, Tosk Noble Prey): a score of minus `points`, which the score's clamp stops at 0. */
export const losePoints = (points: number): ScoreInstruction => ({ kind: 'score', points: -points });
/** A score of `points` for each card the instruction before picked, which runs with that instruction. */
export const scorePerPick = (points: number): ScoreInstruction => ({ kind: 'score', points, perPick: true });
/** "score 5 points for each different species of personnel who uses his or her skills to complete this mission" (#2262). */
export const scorePerUserSpecies = (points: number): ScoreInstruction => ({ kind: 'score', points, perSpeciesOf: coverUsers() });

export const scoreSpec: InstructionSpec<ScoreInstruction> = {
  // The score for each card the lead picked runs with the lead (#2822, Cardassian Outskirts); any other leads a stage.
  follows: (i) => i.perPick === true,
};
