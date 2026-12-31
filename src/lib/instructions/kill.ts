// The data half of the instruction kind `kill` (#3222, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/kill.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a kill from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * Which personnel a kill takes (#2329, `KillInstruction`):
 * - `picked`: "Kill up to three of your [NA] Honor personnel at this mission." (#1909, Ba'ku Planet): the player picks up
 *   to `upTo` of their personnel at the mission, stopped or not, never the brig, that pass a test of the download's
 *   fields;
 * - `randomAboutToFace`: "randomly select one of those personnel to be killed" (#2185, Empok Nor Deadly Salvage): one of
 *   the unstopped personnel about to face the dilemma, at random (Glossary › selections, p. 19). The page rolls it
 *   before the dispatch (`withShuffleOrders`) and the use carries it, so an undo, a redo and a reload kill the same one;
 * - `thisCard`: "kill this personnel" as an effect, not a cost (#3043, Yassim Vocal Martyr's order): the ability's own
 *   card, while it is in play, stopped or not. It needs no input.
 */
export type KillOf = KillPickedOf | { kind: 'randomAboutToFace' } | { kind: 'thisCard' };

/**
 * The player's pick of a kill (#1909, `KillOf`). A mission's completion (Ba'ku Planet) picks among the player's personnel
 * at the mission; an order's (#2696, Flaw in the Plan) among the personnel the player commands anywhere in play, stopped
 * ones too (`orderKillCandidatesOf`).
 */
export interface KillPickedOf {
  kind: 'picked';
  upTo: number;
  test: DownloadTest[];
  /** The words of the test, for the panel: "[NA] Honor personnel". */
  testText: string;
  /**
   * Exactly `upTo`, or each candidate when fewer (#2696): "Kill four personnel you own" is not "up to four", and an
   * effect does as much of itself as it can (Glossary › actions › Effects, p. 15).
   */
  exactly?: true;
  /**
   * Only a personnel the player owns (#2696), never one of `commandedNotOwnedOf`: "You remain the owner of a card for the
   * entire game, even if an opponent takes command of that card" (Play and Draw Cards › Important Game Terms, p. 9).
   */
  owned?: true;
}

/**
 * The verb kill (#2329, Play and Draw Cards › Important Game Terms, p. 9): "Destroy and Kill mean that the card comes
 * from in play." Each personnel of `of` goes to the discard pile, a kill.
 */
export interface KillInstruction<O extends KillOf = KillOf> {
  kind: 'kill';
  of: O;
  may?: boolean;
}

export const kill = (upTo: number, testText: string, test: DownloadTest[]): KillInstruction<KillPickedOf> => ({
  kind: 'kill',
  of: { kind: 'picked', upTo, test, testText },
  may: true,
});
export const killRandom = (): KillInstruction => ({ kind: 'kill', of: { kind: 'randomAboutToFace' } });
/** "kill this personnel" of an effect (#3043): the verb kill on the ability's own card. */
export const killThis = (): KillInstruction => ({ kind: 'kill', of: { kind: 'thisCard' } });

export const killSpec: InstructionSpec<KillInstruction> = {
  // The ability's own card needs no pick; a pick and a random kill lead a stage.
  follows: (i) => i.of.kind === 'thisCard',
};
