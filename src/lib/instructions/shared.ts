// The values that more than one instruction kind's data half needs (#3219). Each is moved here from
// `src/lib/effectSteps.ts`, which re-exports it, so that a module of `src/lib/instructions/` imports no value from
// `effectSteps.ts`. The selector types that two kinds read are here too (#3222): `FromHand`, of a discard and a place, and
// `EventsInPlayOf`, of a destroy and a return. The selector of an examine and a reveal is too (#3225), `ExamineOf` with
// its `ShownCount`. The words of a keywords cell are too (#3230), which an exchange's keyword filter reads.

import type { CardSelector, CardSource, CostBound, DownloadTest, PerMissionTest } from '../effectSteps';

/** The words of a keywords cell (#2568), lowercased: an exchange's `keyword` filter and a card's keywords read them. */
export const words = (value: unknown): string[] =>
  String(value ?? '')
    .toLowerCase()
    .split('.')
    .map((k) => k.trim())
    .filter(Boolean);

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

/**
 * Which cards an examine or a reveal shows (#2307), the selector of both verbs, of the instruction and of the attempt
 * ability step alike:
 * - `drawDeckTop`: the top N of the draw deck, N the instruction's `count`; an `examine` instruction with no `of` reads it. A reveal
 *   has no `count` of its own, so its selector names N (#2874, Rata Profiteer's "reveal the top card of your deck");
 * - `dilemmaStack`: the dilemma stack of the attempt in progress, the face-up top card and the face-down ones after it
 *   (#2187, Math is Just Another Language), or with `top` its top card alone (#2194, Julian Bashir Displaced Doctor), or
 *   with `bottom` its bottom card alone (#2618, Triquadric Algorithms' "the bottom dilemma in your opponent's dilemma
 *   stack");
 * - `unchosenDilemmas`: the unchosen dilemmas of the trigger's `dilemmasChosen` event, read by id from the live dilemma
 *   pile (#2177, Cold Calculations); a place of the unchosen dilemmas reads its candidates through it too;
 * - `hand`: the cards of the hand (#2175, Briori Sector);
 * - `dilemmaPileTop`: the top N of the dilemma pile (#2308, Joachim Sensible Challenger), N a number or one for each
 *   completed mission of the player of a mission type (`ShownCount`), read when the stage runs.
 */
export type ExamineOf =
  | { kind: 'drawDeckTop'; count?: number }
  | { kind: 'dilemmaStack'; top?: true; bottom?: true }
  | { kind: 'unchosenDilemmas' }
  | { kind: 'hand' }
  | { kind: 'dilemmaPileTop'; count: ShownCount };

/**
 * How many cards of the top of a pile a selector shows: a number (Nog Eager Cadet's "the top four cards"), or one for
 * each completed mission of the player of `missionType` (#2308, Joachim's "equal to the number of your completed planet
 * missions"), or the printed cost of the card the order's cost discarded (#2604, Improved Scenery's "equal to the cost
 * of the discarded card"), or (#2841) one for each unstopped personnel the player commands that passes `test`, at most
 * `max`: Worf Principled Warrior's "equal to the number of [NA] Honor personnel you command (limit three)", or (#3051) one for each unstopped personnel
 * of the away team or crew of the ability's card that passes `test`, that card too: Kilana Dissembling Envoy's "equal to
 * the number of your Changelings present". A stopped personnel is not counted: "You cannot use the … icons, or any other
 * characteristic of any of your personnel … that are stopped" (Glossary › stopped, p. 20).
 */
export type ShownCount =
  | number
  | { kind: 'completedMissions'; missionType: 'planet' }
  | { kind: 'discardedCost' }
  | { kind: 'personnelYouCommand'; test: DownloadTest[]; max?: number }
  | { kind: 'personnelPresent'; test: DownloadTest[] };
