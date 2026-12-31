// The data half of the instruction kind `exchange` (#3230, #3167): its types, its builders and its spec. The game half
// is `src/app/decks/practice/game/instructions/exchange/`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports an exchange from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { DownloadedCard, DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';
import { words } from './shared';

/**
 * A place of an exchange (#2302), one side of it. `eventDilemma`: the dilemma the trigger's event names, the one about to
 * be faced (the entry's `dilemmaId`, while on top of the stack) or about to be overcome (its `eventDilemma`, while in the
 * stack). `beneathMission`: a dilemma beneath the attempted mission. `dilemmaPileTop`, `drawDeckTop`: the top card, no
 * pick. `hand`: a card of the hand. `commandedPersonnel`: a personnel the player commands, unstopped, never the brig
 * (`exchangeCandidatesOf`); the replacement joins its away team or crew. `discardPile`: cards of the discard pile, never
 * one removed from the game (`discardPileCards`). `drawDeck`: cards of the draw deck, anywhere in it (#2303).
 */
export type ExchangePlace =
  // The trigger's own card where it lies, beneath one of the player's missions (#2568): the replacement goes there.
  | { kind: 'sourceCard' }
  // A card of the core the player picks, of the instruction's `keyword` filter (#2568); the original goes to the core.
  | { kind: 'core' }
  | { kind: 'eventDilemma' }
  // With `title` (#2921), the player's own cards beneath their mission of that title, Rom Professional Soldier's "beneath
  // your {Ferenginar}", instead of the dilemmas beneath the attempted mission.
  | { kind: 'beneathMission'; title?: string }
  | { kind: 'dilemmaPileTop' }
  | { kind: 'hand' }
  | { kind: 'drawDeckTop' }
  // The bottom cards of the draw deck (#3055), as many as the other side gives, with no pick.
  | { kind: 'drawDeckBottom' }
  // `at` (#2921): of an attempt ability, `present` the personnel of the attempting group the use chooses, `anotherMission`
  // one the player commands in an away team or crew at a mission other than the attempted one. Of a trigger (#2955),
  // `present` one of the attempting group the player picks.
  | { kind: 'commandedPersonnel'; at?: 'present' | 'anotherMission' }
  // The ability's own card where it is in play (#3043, Borum Selfless Hero's "Exchange this personnel"), in an away team
  // or a crew: the replacement joins that group.
  | { kind: 'thisCard' }
  | { kind: 'discardPile' }
  | { kind: 'drawDeck' };

/**
 * What the picked cards of an exchange must be (#2302). `dual`: a dual dilemma. `notFacedThisTurn`: a dilemma no
 * attempt faced this turn (`underUnfacedOf`). `affiliation`: a personnel of that affiliation, lowercased ("vidiian"), on
 * both sides. `sameAffiliation`: two personnel that share an affiliation, whichever it is (The Crossing).
 */
export type ExchangeFilter =
  | { kind: 'dual' }
  | { kind: 'notFacedThisTurn' }
  | { kind: 'affiliation'; affiliation: string }
  | { kind: 'sameAffiliation' }
  // Two personnel that could both be played at one headquarters mission the player commands (#2955): its play rule
  // (`reportsToMatches`) takes each of them.
  | { kind: 'sameHeadquarters' }
  // A replacement "who has the same cost" as the original (#2980): the printed cost of each.
  | { kind: 'sameCost' }
  // A card with that keyword, lowercased (#2568): "a Rule in your core".
  | { kind: 'keyword'; keyword: string; text: string };

/**
 * One side of an exchange: its place, and whether the player picks the card there (`pick`) or the place gives it. With
 * `upTo`, the player picks 0 to `upTo` cards there, and as many of the other side (#2303, Observation Drone).
 */
export interface ExchangeSide {
  place: ExchangePlace;
  pick?: 'player';
  upTo?: number;
  /** Exactly this many cards the player picks there, for one of the other side (#2921, "exchange two cards in hand"). */
  count?: number;
  /** What a card picked there must be (#2921, "an interrupt"), and its words. */
  test?: DownloadTest[];
  testText?: string;
  /**
   * Every card of the place, with no pick (#3055, Yelgrun Blunt Negotiator's "shuffle his or her hand and exchange it"):
   * of the hand, in a shuffled order the page rolls (`withShuffleOrders`).
   */
  all?: true;
}

/**
 * The verb exchange (#2302, Glossary › exchange, p. 17): the `original` card goes to the `replacement`'s place (or to
 * `originalTo`), and the replacement takes the original's place and what was about to happen to it. A card a place
 * gives (a top card) is read before either move. With no card on a side, or the event's dilemma no longer where its
 * event put it, the instruction has no effect (Glossary › actions › Effects, p. 15). An exchanged card is not played
 * (Glossary › play and place, p. 18). Automatic exactly when neither side has a pick.
 */
export interface ExchangeInstruction {
  kind: 'exchange';
  original: ExchangeSide;
  replacement: ExchangeSide;
  filter?: ExchangeFilter[];
  /** Where the original goes when not to the replacement's place: The Crossing's replaced personnel to the discard pile. */
  originalTo?: 'discard';
  may?: boolean;
}

/** "exchange that dilemma with the top card of its owner's dilemma pile. (The new dilemma is overcome.)" (#2170, #2302). */
export const exchangeWithPileTop = (): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'eventDilemma' } },
  replacement: { place: { kind: 'dilemmaPileTop' } },
});
/** "exchange that dilemma with a dual dilemma beneath this mission that this personnel has not faced this turn" (#2187, #2302). */
export const exchangeWithDualUnder = (): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'eventDilemma' } },
  replacement: { place: { kind: 'beneathMission' }, pick: 'player' },
  filter: [{ kind: 'dual' }, { kind: 'notFacedThisTurn' }],
});
/**
 * "exchange up to three cards in your discard pile with the same number of cards from your deck" (#2282, #2303,
 * Observation Drone): 0 to `upTo` picked cards of the discard pile into the draw deck, and as many picked cards of the
 * draw deck to the discard pile. The row's `shuffle` after it shuffles them in.
 */
export const exchangeDiscardWithDeck = (upTo: number): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'discardPile' }, pick: 'player', upTo },
  replacement: { place: { kind: 'drawDeck' }, pick: 'player' },
});
/** "Exchange a card in hand with the top card of your deck." (#2023, #2302). */
export const exchangeWithTop = (): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'hand' }, pick: 'player' },
  replacement: { place: { kind: 'drawDeckTop' } },
});
/**
 * A personnel the player commands exchanged with one of the hand (#1765, #1826, #2302): of `affiliation` on both sides
 * (Vidiian Organ Bank), or of a shared affiliation without one (The Crossing), the replaced one to the discard pile with
 * `toDiscard`.
 */
export const exchangePersonnelFromHand = (opts: { affiliation?: string; toDiscard?: true } = {}): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'commandedPersonnel' }, pick: 'player' },
  replacement: { place: { kind: 'hand' }, pick: 'player' },
  filter: [opts.affiliation === undefined ? { kind: 'sameAffiliation' } : { kind: 'affiliation', affiliation: opts.affiliation }],
  ...(opts.toDiscard ? { originalTo: 'discard' as const } : {}),
});
/**
 * "exchange one of your [Baj] personnel present with your [Baj] personnel at another mission" (#2921, Akorem Laan
 * Misguided Mystic): a personnel of the attempting group the use chooses with one the player picks at another mission,
 * both of `affiliation`, lowercased. The incoming one joins the attempt in the original's place (Glossary › exchange,
 * p. 17).
 */
export type PresentExchangeInstruction = ExchangeInstruction & {
  original: { place: { kind: 'commandedPersonnel'; at: 'present' } };
  replacement: { place: { kind: 'commandedPersonnel'; at: 'anotherMission' } | { kind: 'hand' } | { kind: 'discardPile' } };
};
export const exchangePresentWithAnotherMission = (affiliation: string): PresentExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'commandedPersonnel', at: 'present' } },
  replacement: { place: { kind: 'commandedPersonnel', at: 'anotherMission' }, pick: 'player' },
  filter: [{ kind: 'affiliation', affiliation }],
});
/**
 * "exchange a [TNG] personnel you own present with a [TNG] personnel who has the same cost from your hand" (#2980, Worf
 * First Officer), "from your discard pile" (Alyssa Ogawa Chief Medical Officer): a personnel of the attempting group the
 * use chooses with one the player picks from the hand or the discard pile, each a personnel with every one of `icons`,
 * lowercased ("[tng]"), of the same printed cost. The original goes to the replacement's place, and the incoming one
 * joins the attempt in its place (Glossary › exchange, p. 17).
 */
export const exchangePresentForSameCost = (from: 'hand' | 'discardPile', icons: string[], testText: string): PresentExchangeInstruction => {
  const test: DownloadTest[] = [{ types: ['personnel'], allIcons: icons }];
  return {
    kind: 'exchange',
    original: { place: { kind: 'commandedPersonnel', at: 'present' }, test, testText },
    replacement: { place: { kind: from }, pick: 'player', test, testText },
    filter: [{ kind: 'sameCost' }],
  };
};
/**
 * "exchange a personnel present with a personnel of the same affiliation in your discard pile if both of them could be
 * played at the same headquarters mission you command" (#2955, Orb of Prophecy and Change): a personnel of the
 * attempting group with one of the discard pile, both the player's picks. The incoming one joins the attempt in the
 * original's place, and the original goes to the discard pile (Glossary › exchange, p. 17).
 */
export const exchangePresentWithDiscard = (): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'commandedPersonnel', at: 'present' }, pick: 'player' },
  replacement: { place: { kind: 'discardPile' }, pick: 'player' },
  filter: [{ kind: 'sameAffiliation' }, { kind: 'sameHeadquarters' }],
});
/**
 * "exchange two cards in hand with an interrupt beneath your {Ferenginar}" (#2921, Rom Professional Soldier): `count`
 * cards of the hand the player picks with one card beneath the player's mission of `title` that passes `test`, the
 * player's pick too. The hand's cards go beneath that mission, the card from beneath it to the hand.
 */
export type HandBeneathExchangeInstruction = ExchangeInstruction & {
  original: { place: { kind: 'hand' }; count: number };
  replacement: { place: { kind: 'beneathMission'; title: string } };
};
export const exchangeHandForBeneath = (
  count: number,
  title: string,
  testText: string,
  test: DownloadTest[],
): HandBeneathExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'hand' }, pick: 'player', count },
  replacement: { place: { kind: 'beneathMission', title }, pick: 'player', test, testText },
});
/**
 * "Examine the top card of your deck and exchange it with a card beneath your {Ferenginar}." (#3042, Ishka Moogie): the
 * top card of the draw deck, which the panel shows, with one of the player's cards beneath their mission of `title`, the
 * player's pick. The top card goes beneath that mission, the card from beneath it on top of the draw deck.
 */
export const exchangeTopForBeneath = (title: string): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'drawDeckTop' } },
  replacement: { place: { kind: 'beneathMission', title }, pick: 'player' },
});
/**
 * "Exchange an Orb from hand with a [Baj] personnel in your discard pile." (#3043, Ke Hovath The Sirah): a card of the
 * hand that passes `handTest` with one of the discard pile that passes `discardTest`, both the player's picks. The hand's
 * card goes to the discard pile, the discard pile's into the hand.
 */
export const exchangeHandWithDiscard = (
  handText: string,
  handTest: DownloadTest[],
  discardText: string,
  discardTest: DownloadTest[],
): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'hand' }, pick: 'player', test: handTest, testText: handText },
  replacement: { place: { kind: 'discardPile' }, pick: 'player', test: discardTest, testText: discardText },
});
/**
 * "Exchange this personnel with a [Baj] Leadership personnel in your discard pile" (#3043, Borum Selfless Hero): the
 * ability's own card, where it is in play, with one of the discard pile that passes `test`, the player's pick. The
 * replacement takes its place in the away team or crew, and the original goes to the discard pile.
 */
export const exchangeThisWithDiscard = (testText: string, test: DownloadTest[]): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'thisCard' } },
  replacement: { place: { kind: 'discardPile' }, pick: 'player', test, testText },
});
/** The affiliation an exchange of personnel requires on both sides, if its filter names one (#2302). */
export const exchangeAffiliationOf = (step: ExchangeInstruction): string | undefined =>
  step.filter?.flatMap((f) => (f.kind === 'affiliation' ? [f.affiliation] : []))[0];
/** Whether `card` passes an exchange's `keyword` filters (#2568): every card for an instruction with none. */
export const exchangeKeywordTakes = (step: ExchangeInstruction, card: DownloadedCard | null | undefined): boolean =>
  (step.filter ?? []).every((f) => f.kind !== 'keyword' || words(card?.keywords).includes(f.keyword));
/** Whether an exchange has a pick on neither side, so it runs with no input (#2302, The Trial Never Ended). */
export const exchangeNeedsNoPick = (step: ExchangeInstruction): boolean => !step.original.pick && !step.replacement.pick;

// It runs with the instruction before it exactly when neither side has a pick (The Trial Never Ended).
export const exchangeSpec: InstructionSpec<ExchangeInstruction> = {
  follows: exchangeNeedsNoPick,
};
