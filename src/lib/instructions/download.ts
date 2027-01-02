// The data half of the instruction kind `download` (#3229, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/download.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a download from there as before. The types that other kinds read too stay there: the card test
// (`DownloadTest`, `downloadTakes`), what a download takes (`DownloadOf`), its count (`DownloadCount`, `downloadMost`) and
// its destinations (`DownloadTo`, `DownloadRoute`), which a place, a take and the costs share.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { DownloadCount, DownloadOf, DownloadRoute, DownloadTest, DownloadTo, EffectStage } from '../effectSteps';
import type { InstructionSpec } from './index';

export interface DownloadInstruction {
  kind: 'download';
  of: DownloadOf;
  /** The most cards the player may download, `downloadMost` of the table. */
  upTo: DownloadCount;
  to: DownloadTo;
  may?: boolean;
  /**
   * "and play him or her at cost -4 aboard this ship" (#1811, U.S.S. Enterprise Where She Belongs): the card is
   * played at its destination, at its printed cost less `discount`, never below 0, and not placed (Glossary › play and
   * place, p. 18). Modelled with `aboardThis` only.
   */
  play?: { discount: number };
  /**
   * "Download X and/or Y" (#2848, Uhura Experienced Technician): a "may" download of X the player may end with no card
   * and go on to the download of Y, the stage after it. A Skip ends the whole effect.
   */
  andOr?: true;
  /** A rule of the cards picked together (#2876, `downloadPickAllows`). */
  pick?: DownloadPick;
  /**
   * "(It is stopped.)" (#2823, Sector 21396 Commandeer Prototype): each card the download places in play is stopped as it
   * arrives (Glossary › stopped, p. 19).
   */
  stopped?: true;
}

/**
 * A rule of the set of cards a download takes, beside the test each card passes (#2876). `totalCostAtMostCardsInHand`:
 * "up to two events with a total cost less than or equal to the number of cards in your hand" (Fourth Neonatal Drone),
 * the sum of the printed costs at most the cards of the hand when the stage runs. `differentTitles`: "three different
 * Commodity events and/or Rule cards" (Gint Avaricious Author), no two of one card title: "Two cards represent the same
 * thing if they have the same card title" (Other Important Rules › Uniqueness, p. 13). `differentSpecies`: "up to three
 * [Dom] personnel of different species" (#2875, Crom Open-minded), no two of one species (`eachDifferentSpecies`).
 */
export interface DownloadPick {
  totalCostAtMostCardsInHand?: true;
  differentTitles?: true;
  differentSpecies?: true;
}

/**
 * Whether the stage's "may" download into the hand may take no card and still run the instructions after it (#2403): an instruction
 * other than the download's own shuffle follows it, which does not wait on the download. Fajo's Menagerie's "Download an
 * equipment card, then draw a card for each non-Hand Weapon equipment you command." draws for the equipment in play
 * when the player downloads none. Any other "may" download is skipped whole, as before.
 */
export const downloadMayTakeNone = (stage: Pick<EffectStage, 'lead' | 'steps'>): boolean =>
  stage.lead.kind === 'download' &&
  stage.lead.may === true &&
  stage.lead.to.kind === 'hand' &&
  (stage.lead.andOr === true || stage.steps.slice(1).some((s) => s.kind !== 'shuffle'));

/**
 * Whether a download to `to` takes its count, `upTo`, rather than one card (#2878): into the hand, by route (`each`), or
 * to a headquarters mission, Charles Whatley's "download up to two [E] personnel, then place them on your [HQ] {Mouth of
 * the Wormhole}". Any other place takes one card.
 */
export const downloadTakesCount = (to: DownloadTo): boolean => to.kind === 'hand' || to.kind === 'each' || to.kind === 'headquarters';

/** The cost of the play of a download with `play` (#1811): the printed cost less the discount, never below 0. */
export const downloadPlayCost = (step: Pick<DownloadInstruction, 'play'>, printed: number): number | null =>
  step.play ? Math.max(0, printed - step.play.discount) : null;

/** The words of a download's destination for its panel (#1811, #2320), after the card: "and place it on this card". */
export function downloadPlaceText(step: Pick<DownloadInstruction, 'to' | 'play'>): string {
  const to = step.to;
  if (step.play) return `and play it at cost −${step.play.discount} ${to.kind === 'aboardThis' ? 'aboard this ship' : 'there'}`;
  switch (to.kind) {
    case 'hand':
      return '';
    case 'each':
      return to.text;
    case 'thisAwayTeam':
      return 'and place it on this planet';
    case 'drawDeckTop':
      return 'then place it on top of your draw deck';
    case 'drawDeckBottom':
      return 'then place it on the bottom of your draw deck';
    case 'drawDeck':
      return 'and place it in your draw deck';
    case 'onThis':
      return 'and place it on this card';
    case 'core':
      return 'and place it in your core';
    case 'discardPile':
      return 'and place it in your discard pile';
    case 'presentWithThis':
      return 'and place it present with this card';
    case 'aboardShip':
      return `and place it aboard ${to.text}`;
    case 'aboardThis':
      return 'and place it aboard this ship';
    case 'beneathMission':
      return 'title' in to ? `and place it beneath your ${to.title}` : `and place it beneath ${to.atText}`;
    case 'beneathEventMission':
      return 'and place it beneath that mission';
    case 'dilemmaPileBottom':
      return 'and place it on the bottom of your dilemma pile';
    case 'aboardShipHere':
      return 'and place it aboard your ship here';
    case 'joinsAttempt':
      return 'and place it in the mission attempt';
    case 'shipRow':
      return `and place it at ${to.atText}`;
    case 'headquarters':
      return `and place it on your ${to.titled ?? 'headquarters mission'}`;
    case 'onPlacedShip':
      return 'and place it on that ship';
    case 'aboardShipThere':
      return to.orDown ? 'and beam it at the same mission' : 'and place it aboard a ship at the same mission';
    case 'aboardOtherShip':
      return 'and place it aboard another ship';
  }
}

export const download = (upTo: DownloadCount, testText: string, test: DownloadTest[]): DownloadInstruction => ({
  kind: 'download',
  of: { kind: 'test', test, testText },
  upTo,
  to: { kind: 'hand' },
  may: true,
});
/** A download of up to `upTo` cards, each to its own route (#2320, `each`), `text` the routes' words for the panel. */
export const downloadEach = (
  upTo: number,
  testText: string,
  test: DownloadTest[],
  routes: DownloadRoute[],
  text: string,
  opts: { forOpponent?: true } = {},
): DownloadInstruction => ({
  ...download(upTo, testText, test),
  to: { kind: 'each', to: routes, text, ...opts },
});
export const downloadWithUsedSkill = (testText: string, test: DownloadTest[]): DownloadInstruction => ({
  ...download(1, testText, test),
  of: { kind: 'test', test, testText, usedSkill: true },
});
/** "download a personnel with the same affiliation as that discarded personnel" (#2531): `sameAffiliationAsDiscarded`. */
export const downloadSameAffiliationAsDiscarded = (testText: string, test: DownloadTest[]): DownloadInstruction => ({
  ...download(1, testText, test),
  of: { kind: 'test', test, testText, sameAffiliationAsDiscarded: true },
});
/**
 * "download a Commander that corresponds with your ship" or "a ship that corresponds with your Commander" (#2537):
 * `corresponds`, a personnel or a ship.
 */
export const downloadCorresponding = (corresponds: 'commanderOfShip' | 'shipOfCommander', testText: string): DownloadInstruction => {
  const test = [{ types: [corresponds === 'commanderOfShip' ? 'personnel' : 'ship'] }];
  return { ...download(1, testText, test), of: { kind: 'test', test, testText, corresponds } };
};
/** "download a card that has a cost equal to the number of cards on this event" (#2554): `costOfCardsOnThis`. */
export const downloadCostOfCardsOnThis = (testText: string): DownloadInstruction => {
  const test = [{}];
  return { ...download(1, testText, test), of: { kind: 'test', test, testText, costOfCardsOnThis: true } };
};
/** "download a copy of that event" (#2665): a card of the card title the order's cost revealed, `copyOfRevealed`. */
export const downloadCopyOfRevealed = (testText: string, test: DownloadTest[]): DownloadInstruction => ({
  ...download(1, testText, test),
  of: { kind: 'test', test, testText, copyOfRevealed: true },
});
export const downloadToDiscard = (testText: string, test: DownloadTest[]): DownloadInstruction => ({
  ...download(1, testText, test),
  to: { kind: 'discardPile' },
});

/** The data half of `download`: it leads a stage of its own. */
export const downloadSpec: InstructionSpec<DownloadInstruction> = {
  follows: () => false,
};
