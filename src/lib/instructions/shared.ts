// The values that more than one instruction kind's data half needs (#3219). Each is moved here from
// `src/lib/effectSteps.ts`, which re-exports it, so that a module of `src/lib/instructions/` imports no value from
// `effectSteps.ts`. The selector types that two kinds read are here too (#3222): `FromHand`, of a discard and a place, and
// `EventsInPlayOf`, of a destroy and a return.

import type { CardSelector, CardSource, CostBound, DownloadTest, PerMissionTest } from '../effectSteps';

/** The users of a completion's cover (#2315). */
export const coverUsers = (): CardSelector => ({ kind: 'coverUsers' });

/**
 * N cards of the hand the player picks (#2340, #2353), or the whole hand when it holds fewer; with a test only those
 * that pass it (#1904): "a card from hand that has a cost of 4 or more". The selector of a discard instruction and of a cost's
 * discard or place (`HandPick`, `costSteps.ts`, which adds its panel words).
 */
export interface FromHand {
  kind: 'fromHand';
  count: number;
  test?: DownloadTest[];
  /**
   * "Discard any number of cards from hand to take an equal number of your personnel from your opponents' brigs"
   * (#2548, Rescue Captives): any number of cards, from 0 up to the cards the source holds, the player's pick; `count`
   * is not read. A place of `fromSource` with `perPick` after it takes as many cards of its source.
   */
  upToSource?: CardSource;
  /**
   * "Download a Dissident personnel, then discard cards from hand equal to that personnel's cost" (#2603, Allies on the
   * Inside): as many cards as the printed cost of the card the effect's download took, which its record keeps
   * (`downloadedCost`); `count` is not read. With no download, none. A discard instruction's only, never a cost's.
   */
  byDownloadedCost?: true;
  /**
   * "Then discard two cards from hand for each completed mission you command" (#2875, Drapanas Outbreak Historian): this
   * many cards for each mission slot of the player marked completed, read when the stage runs; `count` is not read. With
   * none completed, none. A discard instruction's only, never a cost's.
   */
  perCompletedMission?: number;
  /**
   * "they must discard a card from hand for each [H] mission they command" (#2863, Rhomboid Dronegar Sector): `each`
   * cards for each mission of the player that passes `test` (`missionsCounted`), read when the stage runs; `count` is not
   * read. With no such mission, none. A discard instruction's only, never a cost's.
   */
  perMission?: { each: number; test: PerMissionTest };
  /**
   * "discard any number of [Maq] cards from hand" (#2877, Amaros Freedom Fighter): any number of the cards that pass
   * the test, from 0 up to all of them, the player's pick; `count` is not read. A discard instruction's only, never a cost's.
   */
  anyNumber?: true;
}

/** The events in play a destroy picks (#2014, #2282, #2347, `DestroyOf`). */
export interface EventsInPlayOf {
  kind: 'eventsInPlay';
  exactly?: { count: number; test: DownloadTest[]; testText: string };
  /**
   * Only an event of a printed cost below a number the order's cost recorded (`eventsInPlayTest`); none recorded is 0,
   * so no event qualifies.
   * - `revealed`: "an event that costs less than the number of Androids revealed" (#2555, Signs of Sentience), the
   *   count of the reveal (`OrderCostRecord.revealedCount`).
   * - `stoppedCost`: "an event with a cost less than that personnel's" (#2558, Moment of Triumph), the printed cost of
   *   the personnel the cost stopped (`OrderCostRecord.stoppedCost`).
   */
  costLessThan?: CostBound;
  /**
   * Only an event of a printed cost equal to or less than a number the order's cost recorded, the inclusive bound beside
   * `costLessThan`; none recorded is 0, so only an event of cost 0 qualifies.
   * - `killedCost`: "an event that has a cost equal to or less than that Jem'Hadar's cost" (#2646, Vorta Discipline), the
   *   printed cost of the personnel the cost killed (`OrderCostRecord.killedCost`).
   */
  costAtMost?: CostBound;
  /**
   * "choose two events he or she commands, then destroy each other event he or she commands" (#2558, Desperate
   * Sacrifice): the player picks the `keep` events to keep, every one with no more than `keep`, and the destroy takes
   * every other event the player commands. Only the player's own events: the other players' half is not modelled.
   */
  keep?: number;
}
