// The data half of the family of the card verbs (#3302, batch 8 of #3184): the shapes and the specs of the fourteen
// kinds of a verb that moves, shows or changes cards. The game half, the readers of the log, is
// `src/app/decks/practice/game/events/cardVerbs.ts`. A new filter changes this file and the card definition that uses it;
// a new fact on an event changes this file's shape and the game half's reader. No filter is shared yet: the rows that
// listen (Tajor, Tugat, Four of Twelve Standardization Drone, on `discarded`) keep their `where` in their definitions.
//
// - `exchanged`: an exchange of the verb `exchange` (#2303, Glossary › exchange, p. 17), once both cards moved: the
//   original cards, from `originalPlace`, and their replacements, from `replacementPlace` (an `ExchangePlace` kind each),
//   each with its instance id where the table still holds it at its new place. A replacement the record does not name,
//   the top card of the draw deck taken into hand (as a draw names none), is absent. An exchanged card is not played
//   (Glossary › play and place, p. 18), so it gives no `played`. The Trial Never Ended's overcome of the replacement
//   (`dilemmaOvercome`, `how: 'exchanged'`) follows it;
// - `placed`: a place of the verb `place` (#2316, Glossary › play and place, p. 18), once its cards moved: the cards,
//   each with its instance id where the table still holds it at its new place, and the `PlaceTo` kind they went to,
//   with the mission's slot for a place beneath a mission, aboard a ship there or on its ship row (#2347). The cards of
//   the hand on the bottom of the draw deck (#2354) are the bottom cards of the deck, as many as the record counts. The
//   cards of the discard pile into the draw deck or on its top (#2359) are in the draw deck. A placed card is not
//   played, so it gives no `played`. No row listens yet;
// - `taken`: a take of the verb `take` into the hand (#2360), read back from its record (`takenEventsOf` of the game
//   half): the cards, each with its instance id where the hand holds it. A card taken from the discard pile is revealed
//   to all players (Glossary › discarding, p. 17), so the event names it. The hand is not in play, so it is not
//   `placed`; the take into the draw deck (#2282) wrote the record of a place there, so it gives `placed`. A take of no
//   card gives none. No row listens yet;
// - `aboutToTake` (#2439): a take of the verb `take` from the discard pile into the hand, before its cards move, one
//   event for each picked card of the discard pile, with its lowercased type (`aboutToTakePreventsOf` in `triggers.ts`).
//   The take verb applies the prevents of its rows itself, as the take runs inside an effect, where no offer stands; no
//   entry gives it;
// - `cardsExamined`, `cardsRevealed`: a use of the verb `examine` or `reveal` (#2307, Glossary › examine, p. 17, and ›
//   reveal, p. 19), once per use, read back from its record (`shownEventsOf` of the game half): the selector's kind
//   (`from`) and how many cards were shown. An examine is shown to the player alone, so its event carries a count and,
//   where the record has them, ids, never a name of a bot's dilemma (#1561); a reveal is shown to all, and its event
//   names the cards. Not the bot attempt's `dilemmaRevealed`, the flip of the dilemma stack (3.c). No row listens yet;
// - `destroyed`, `discarded`: a use of the verb `destroy` or `discard` (#2329, Play and Draw Cards › Important Game
//   Terms, p. 9), read back from its record (`discardPileEventsOf` of the game half): the cards destroyed, each with its
//   instance id where the discard pile holds it, and the count of the cards discarded with the `DiscardOf` kind they
//   came from, named where the record names them, for the top of the draw deck (#2958, Four of Twelve Standardization
//   Drone, Tajor); or (#2353) from the `hand`, the player's pick, named as its record names them: Glossary › discarding
//   (p. 17), "cards are discarded one at a time so all players can see what is being discarded". The kill of the verb
//   `kill` is `killed`;
// - `returned`: a use of the effect verb `return` (#2553), read back from its record (`returnedEventsOf` of the game
//   half): the events returned to their owner's hand, each with its instance id where the hand holds it. A cost's return
//   gives none. No row listens yet;
// - `removedFromGame`: a use of the verb `removeFromGame` (#2297, Glossary › remove from the game, p. 19), read back
//   from its record (`removedFromGameEventsOf` of the game half): the cards removed, each with its instance id where the
//   discard pile holds it flagged, and the `RemoveOf` kind they came from, or `instead` for a prevent's removal in a
//   dilemma's place (#2868), or `dilemma` for a dilemma's own removal (#2974). A card removed from the game is placed in
//   no discard pile, so it gives no `discarded`. No row listens yet;
// - `damageRemoved`: a use of the verb `removeDamage` (#2297, Other Important Rules › Damage, p. 14), read back from its
//   record (`damageRemovedEventsOf`): the Damage card, with its instance id where the discard pile or the dilemma pile
//   holds it, the ship it left, and where it went. A removal that took no card gives none. No row listens yet;
// - `downloaded`: a use of the verb `download` (#2357, Play and Draw Cards › Important Game Terms, p. 9: "you may search
//   your deck for that card and put that card into play (or, if stated, into your hand)"), read back from its record
//   (`downloadedEventsOf` of the game half): the cards, each with its instance id where the place holds it, and where
//   they went (`DownloadedTo`, #2358). A download with `play` gives `played` as well, from the move of its play;
// - `shuffled`: a use of the verb `shuffle` (#2356, Setting Up the Game, p. 6: "Shuffle your dilemma pile … Shuffle your
//   deck"), read back from its record (`shuffledEventsOf` of the game half): the pile shuffled, and whether the hand
//   joined the draw deck before it. No row listens yet;
// - `skillGained`: a use of the verb `gain` of an attempt ability (#2331, Play and Draw Cards › Skills, p. 9), read
//   back from its `attemptAbilityUsed` entry, or of a `modify` record (#2956): the personnel, with its instance id where
//   the table still holds it, and the skill it gained, and whether it had the skill already (`alreadyHad`, #2974).

import type { DiscardOf, ExamineOf, ExchangePlace, PlaceTo, RemoveOf, TakeTo } from '../../effectSteps';
import type { GameEventCard, GameEventOf } from '../model';
import type { EventSpec } from './contract';

/**
 * Where a download put its cards (#2357, #2358): the hand, the top of the draw deck, the away team of a mission's spend,
 * a ship's crew (with or without `play`), the core, the discard pile, on a card, present with a card, or beneath a
 * mission (#2538).
 */
export type DownloadedTo =
  'hand' | 'drawDeckTop' | 'awayTeam' | 'aboard' | 'core' | 'discardPile' | 'on' | 'presentWith' | 'beneathMission';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface CardVerbsEventBodyOf {
  exchanged: {
    kind: 'exchanged';
    original: GameEventCard[];
    replacement: GameEventCard[];
    originalPlace: ExchangePlace['kind'];
    replacementPlace: ExchangePlace['kind'];
  };
  placed: { kind: 'placed'; cards: GameEventCard[]; to: PlaceTo['kind']; missionIndex?: number };
  taken: { kind: 'taken'; cards: GameEventCard[]; to: TakeTo['kind'] };
  aboutToTake: { kind: 'aboutToTake'; cards: GameEventCard[]; types: string[]; from: 'discardPile'; to: TakeTo['kind'] };
  cardsExamined: { kind: 'cardsExamined'; from: ExamineOf['kind']; count: number; ids?: string[] };
  cardsRevealed: { kind: 'cardsRevealed'; from: ExamineOf['kind']; cards: GameEventCard[] };
  // `placedOn` (#2959): the cards that were placed on each destroyed card, in the order of `cards`, found in the discard
  // pile where the destroy sent them; absent when none had any.
  destroyed: { kind: 'destroyed'; cards: GameEventCard[]; placedOn?: GameEventCard[][] };
  returned: { kind: 'returned'; cards: GameEventCard[]; to: 'hand' };
  // Two members (#3184, Additional Finding 3). `cards` (#2958): the cards of a discard of the top of the draw deck,
  // where its record names them, so a row reads the discarded card (Four of Twelve Standardization Drone, Tajor).
  discarded:
    | { kind: 'discarded'; from: Exclude<DiscardOf['kind'], 'fromHand'>; count: number; cards?: GameEventCard[] }
    | { kind: 'discarded'; from: 'hand'; cards: GameEventCard[]; count: number };
  removedFromGame: { kind: 'removedFromGame'; from: RemoveOf['kind'] | 'instead' | 'dilemma'; cards: GameEventCard[] };
  damageRemoved: { kind: 'damageRemoved'; cards: GameEventCard[]; ship?: GameEventCard; to: 'discard' | 'dilemmaPileBottom' };
  downloaded: { kind: 'downloaded'; cards: GameEventCard[]; to: DownloadedTo };
  shuffled: { kind: 'shuffled'; pile: 'drawDeck' | 'dilemmaPile'; withHand: boolean };
  // `alreadyHad` (#2974): the personnel had the skill before the gain, read as more levels of it on the table after the
  // gain than the gain gave; absent, it did not, Synergy Drone's "a skill he does not already have".
  skillGained: { kind: 'skillGained'; cards: GameEventCard[]; skill: string; alreadyHad?: true };
}

type CardVerbKind = keyof CardVerbsEventBodyOf;

const none = (): GameEventCard[] => [];
const cards = (e: { cards: GameEventCard[] }): GameEventCard[] => e.cards;

/** Their specs: the step of each verb and the cards it moved; no mission. */
export const cardVerbsSpecs: { [K in CardVerbKind]: EventSpec<GameEventOf<K>> } = {
  exchanged: { step: 'cards.exchanged', subjects: (e) => [...e.original, ...e.replacement] },
  // Its `missionIndex` is not the event's mission (#3184, open question 3).
  placed: { step: 'cards.placed', subjects: cards },
  aboutToTake: { step: 'cards.aboutToTake', subjects: cards },
  taken: { step: 'cards.taken', subjects: cards },
  cardsExamined: { step: 'cards.examined', subjects: none },
  cardsRevealed: { step: 'cards.revealed', subjects: cards },
  destroyed: { step: 'cards.destroyed', subjects: cards },
  returned: { step: 'cards.returned', subjects: cards },
  // The discarded cards (#2958), "When you discard this personnel from the top of your deck".
  // A discard of the top of the draw deck joins the action a later effect entry follows (#2958, Four of Twelve
  // Standardization Drone, Tajor).
  discarded: { step: 'cards.discarded', subjects: (e) => e.cards ?? [], joinsActionFromLaterEffect: (e) => e.from === 'drawDeckTop' },
  removedFromGame: { step: 'cards.removedFromGame', subjects: cards },
  damageRemoved: { step: 'damage.removed', subjects: cards },
  // A download joins the action a later effect entry follows (#2863).
  downloaded: { step: 'cards.downloaded', subjects: none, joinsActionFromLaterEffect: () => true },
  shuffled: { step: 'cards.shuffled', subjects: none },
  skillGained: { step: 'skill.gained', subjects: cards },
};
