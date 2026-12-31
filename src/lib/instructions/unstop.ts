// The data half of the instruction kind `unstop` (#3224, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/unstop.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports an unstop from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest, ShipRowTo } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * "Unstop up to two stopped Bajoran Resistance personnel present." (#2020): the player picks from 0 to `upTo` of their
 * stopped personnel, never the brig, that pass a test of the download's fields; with `present`, only those of the
 * ability's own away team or crew, as the cost step `stop` of `yourPersonnel` reads it (#1960). Each picked one is unstopped. A pick
 * of none is a use: "you may take that action even if it will have no effect." (Glossary › actions › Effects, p. 15).
 * The test reads the stopped personnel's keywords: the order's own text names them, so it uses no characteristic of
 * a stopped card (Glossary › stopped, p. 20).
 */
export interface UnstopInstruction {
  kind: 'unstop';
  upTo: number;
  test: DownloadTest[];
  /** The words of the test, for the panel: "stopped Bajoran Resistance personnel present". */
  testText: string;
  present?: true;
  /**
   * A trigger's unstop at the mission of its event (#2197, Fel Hands-on's "at that mission"): the stopped personnel of
   * the away team and of the crews there, as the use recorded them (`unstopScope`). `'eventSubjectsPresent'` (#2643, The
   * First of Many's "one of your other stopped Borg present"): the personnel of the away team or the crew of each card
   * the event names, less those cards. `'eventStoppedDuringAttempt'` (#2671, Indomitable's "each of your personnel who
   * became stopped during that mission attempt"): the personnel the attempt-end event names as stopped during the
   * attempt (`stoppedDuring`), wherever they are now. `'eventInvolved'` (#3070, Maleth's "each of your personnel and
   * ships involved"): the personnel and the ships the event of a combat or an engagement names as involved.
   */
  at?: 'eventMission' | 'eventSubjectsPresent' | 'eventStoppedDuringAttempt' | 'eventInvolved';
  /** "Unstop each of …" (#2197, Savar Alien Pawn): every candidate, with no pick. */
  each?: true;
  /**
   * Only the personnel at the player's missions of this quadrant letter and type, in their away teams and crews (#2402,
   * Homeward Bound's "each of your stopped personnel at a [DQ] space mission").
   */
  atMissions?: ShipRowTo['at'];
  /**
   * "Up to two stopped Breen and an equal number of stopped [Dom] personnel" (#2197, Fel Hands-on): the pick is two
   * groups of the same size, up to `upTo` each, the first of `test` and the second of this test, no card in both.
   */
  pairedWith?: { test: DownloadTest[]; testText: string };
  /** "Any number of …" (#2507, Respect in Diversity): a pick of any of the candidates, with no `upTo`. */
  anyNumber?: true;
  /**
   * "They must each be a different species." (#2507, Respect in Diversity): no two cards of the pick share a species, each
   * personnel's whole `species` value, as `score`'s `perSpeciesOf` counts it. A card with no species shares none.
   */
  differentSpecies?: true;
  may?: boolean;
}

export const unstop = (
  upTo: number,
  testText: string,
  test: DownloadTest[],
  opts: Partial<Pick<UnstopInstruction, 'present' | 'at' | 'each' | 'pairedWith' | 'atMissions' | 'anyNumber' | 'differentSpecies'>> = {},
): UnstopInstruction => ({
  kind: 'unstop',
  upTo,
  test,
  testText,
  ...(opts.present ? { present: true as const } : {}),
  ...(opts.at ? { at: opts.at } : {}),
  ...(opts.each ? { each: true as const } : {}),
  ...(opts.pairedWith ? { pairedWith: opts.pairedWith } : {}),
  ...(opts.atMissions ? { atMissions: opts.atMissions } : {}),
  ...(opts.anyNumber ? { anyNumber: true as const } : {}),
  ...(opts.differentSpecies ? { differentSpecies: true as const } : {}),
  may: true,
});

export const unstopSpec: InstructionSpec<UnstopInstruction> = {
  // Not automatic: it leads a stage of its own.
  follows: () => false,
};
