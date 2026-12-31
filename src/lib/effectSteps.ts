// The instructions of the practice table (#1863): one vocabulary for what the "when you play" models
// (`src/lib/playModels/`) and the resolve models of events (`src/lib/resolveModels/`) automate. A model is a
// list of instructions, in the order of its text, each with whether it is a "may":
// - `draw`: a fixed number of cards (Downfallen Civilization's 3 while no mission is completed too), up to a
//   number the player picks, the printed cost of a personnel the player picks, or a number after a pick of the
//   instruction before that has an icon (Second Edition's [AU]), or one for each mission of the player that passes a test
//   (#2148). With `eachPlayer` (#2175, U.S.S. Oberth's "make each player draw a card") the bot of a bot game draws too,
//   which has no effect, as the bot has no hand or draw deck: the log says so.
//   The verb draw (#2355) runs on the move primitive (`game/draw.ts`) and gives `drew`, as the manual Draw does.
// - `reveal` (#2307): the verb of Glossary › reveal (p. 19), "that card is shown to all players. … If you are not told
//   where to place the card afterward, return it to where it came from." The cards are its selector's (`ExamineOf`):
//   Briori Sector's hand (#2175), named in the log. The solo table has no opponent to see them. Or (#2308, Joachim
//   Sensible Challenger) the top of the dilemma pile, one card for each completed planet mission of the player, which
//   the `removeFromGame` and the dilemma pile's `shuffle` after it act on.
// - `examine` (#2307): the verb of Glossary › examine (p. 17), "that card is shown only to that player. … If you are
//   not told where to place the card afterward, return it to where it came from." Which cards is its selector
//   (`ExamineOf`), shared with `reveal` and the attempt ability step `examine`. With no `of`, the top N of the draw
//   deck, some taken into hand, the rest to the bottom in the player's order; or none taken and all put back on top
//   in the player's order (#2017, Seven of Nine Efficient Analyst), or each on the top or the bottom, the player's
//   choice (Foresight). With a dilemma selector it moves nothing and its record counts the cards, never naming one
//   (#1561): the dilemma stack (#2187, Math is Just Another Language), and the unchosen dilemmas a trigger's
//   `dilemmasChosen` event names, still on the dilemma pile (#2177, Cold Calculations).
//   Both verbs are built on the interpreter's show primitive (`game/show.ts`): which cards, to whom, and where they go
//   afterwards. No row names it. Each verb is a game event of its own, `cardsExamined` and `cardsRevealed`.
// - `download`: up to N cards of the draw deck that pass a test, or a copy of a personnel the player commands,
//   into hand, into the away team of a mission's spend, or to a destination of the verb place (#2320, `PlaceTo`): aboard
//   a ship, aboard this ship, on top of the draw deck, on this card, in the core, in the discard pile, present with
//   this card, or back into the draw deck with the shuffle after it (#2603, One-Upsmanship's "Download a personnel or
//   event, then shuffle that card … into their owners' decks"). A download keeps no destination of its own beside place's. `each` (#2320) sends each picked card to its
//   own place, the first whose card test it passes: Kreetassa's "Place one in your core and discard the other", Arctus
//   Baran Treasure Seeker's "in your core (if it is an event) or present with this personnel". With `play` the card is
//   played there at a discount, not placed. N is a fixed number, or (#2022, Sulan Chief Surgeon) one for each
//   completed mission the player commands, read when the stage runs.
// - `shuffle`: the draw deck, or (#2152, Temporal Delineation) the dilemma pile; or the hand into the draw deck (#2148,
//   Obrist Temporal Tactician). A "may" shuffle of the hand is a stage of its own, refused while the hand holds a card
//   of the type `unlessHandHolds` (#2175, Briori Sector's "If you do not reveal an interrupt"). The verb of Setting Up
//   the Game (p. 6), "Shuffle your deck" (#2356, `game/shuffle.ts`): the hand joins through the move primitive, and
//   each shuffle is a game event of its own, `shuffled`.
// - `discard` (#2329): the verb of Play and Draw Cards › Important Game Terms (p. 9), "Discard means that the card comes
//   from a player's hand or deck." The cards of a selector (`DiscardOf`) to the discard pile: the top of the draw deck,
//   as many as the printed cost of the card the download before it took (#1904, Quintessence); or (#2353) N cards of
//   the hand the player picks, or the whole hand when it holds fewer, with a test (#1904, Six of Ten) only those that
//   pass it, the cost steps' `fromHand`, or (#2603, Allies on the Inside) as many as the printed cost of the card an
//   earlier stage's download took; or (#2531, Disruptive Presence) one card of the hand at random, which the page
//   rolls. Each discard of a card is a game event of its own, `discarded`.
// - `score`: N points; or N for each different species of a selector's cards (#2262, Risa Shore Leave).
// - `stop` (#2315): the verb of Glossary › stopped (p. 19), the cards of a selector (`CardSelector`) stopped through the
//   interpreter's set primitive (`game/stop.ts`), which no row names. Each stop is a game event, `stopped`.
// - `exchange` (#2302): the verb of Glossary › exchange (p. 17), "any effects that were about to happen to the original
//   card are transferred to the replacement." Two places, one per side (`ExchangePlace`): the dilemma the trigger's
//   event names, a dilemma beneath the attempted mission, the top of the dilemma pile, the hand, the top or (#3055) the
//   bottom of the draw deck, a personnel the player commands, the discard pile, the draw deck; who picks on each side, a filter (`ExchangeFilter`) and `may`. The original
//   goes to the replacement's place (or `originalTo`), the replacement to the original's, through the interpreter's
//   move primitive (`game/move.ts`), which no row names. Telle Macet's Aide (the dilemma about to be faced with a dual
//   one beneath the mission), The Trial Never Ended (the dilemma about to be overcome with the top of the dilemma pile,
//   which is overcome), Seven of Nine Efficient Analyst (a hand card with the top of the draw deck), Vidiian Organ Bank
//   and The Crossing (a personnel the player commands with one of the hand), Observation Drone (up to three cards of the
//   discard pile with as many of the draw deck, #2303). Each exchange is a game event of its own, `exchanged` (#2303).
// - `place` (#2316): the verb of Glossary › play and place (p. 18), "you have not "played" that card". The cards of a
//   selector (`PlaceOf`) go to a destination (`PlaceTo`) through the move primitive: Oo-mox's own card beneath the
//   player's mission of a card title, the row's; Shran In Archer's Debt's overcome dilemma, while it is beneath a
//   mission, to the bottom of the dilemma pile, face up; on this card (#2317), the top of the draw deck (Rule of
//   Acquisition #102, Learning Curve) or the unchosen dilemmas the player picks (Storage Compartment, Heightened
//   Perception). Each place is a game event of its own, `placed`. Cards of the hand the player picks (#2354, `fromHand`)
//   go to the bottom of the draw deck one after another, the last picked at the very bottom (Miracle Working's "place
//   three cards from hand on the bottom of your deck"), as a cost's place of the hand does (#2022).
//   Akritirian Detention Facility's (#2318) takes one card of a source (`CardSource`), the bot's brig, for each user
//   of the cover, aboard the player's ship at the trigger's mission. Geordi La Forge Battleship Engineer's (#2021,
//   #2347) takes the ship his cost recorded, with its crew, to the ship row of a mission the player picks. A pick of 0
//   to N cards of the discard pile (#2359, the source `discardPile`) goes into the draw deck (Three of Nine Tactician
//   Drone, #2015, with the `shuffle` after it) or on its top (Duranja, #2190).
// - `kill` (#2329): the verb of Play and Draw Cards › Important Game Terms (p. 9), "Destroy and Kill mean that the card
//   comes from in play." The personnel of a selector (`KillOf`) to the discard pile: up to N of the player's personnel
//   at a mission that pass a test, the player's pick (#1909, Ba'ku Planet); or one of the personnel about to face a
//   dilemma at random (#2185, Empok Nor Deadly Salvage). Each kill is a game event, `killed`, not by a dilemma.
// - `destroy` (#2329): the verb of the same entry, "Destroy … means that the card comes from in play", the cards of a
//   selector (`DestroyOf`) to the discard pile: the trigger's own card with the cards placed on it (#2190, Sickbay); or
//   (#2347) the events in play the player picks, one (#2014) or exactly N of a test (#2282, Azetbur Visionary
//   Chancellor). Each destroy is a game event, `destroyed`.
// - `return` (#2553): the verb of the cards' "return … to its owner's hand" (the rulebook has no entry for it), the events in play of a selector
//   (`EventsInPlayOf`) the player picks, to the hand (Rule of Acquisition #76's "Return a Rule to its owner's hand.").
//   Each return is a game event, `returned`. A cost's return of the card itself is the cost step's.
// - `unstop`: the status of Glossary › stopped (p. 19) cleared, on the set primitive (#2347), as the turn's end does for
//   every card ("all stopped cards commanded by all players become unstopped", 3. Discard Excess Cards, p. 13): up to N of
//   the player's stopped personnel that pass a test, each unstopped (#2020); with `present`, only those of the order
//   card's own group. A trigger's unstop (#2197) reads the place its use recorded: the source's group (`present`) or the
//   event's mission (`at`); `each` unstops every candidate, and `pairedWith` picks two equal groups; `anyNumber` lifts
//   `upTo`, and `differentSpecies` refuses a pick of two of one species. Each unstop is a game event, `unstopped`.
// - `chooseValue` (#2330): the shared "choose a value": the player picks one value of a selector (`ChooseValueOf`),
//   kept on the order's card, where a later instruction or rule reads it. Its record keeps the name of the value it chose.
//   - `skill`: a recorded choice (#1837): one skill of the card the order's cost last placed on its card, less an
//     exclusion list, kept on the order's card as its `named` until the card moves (Renewal Scroll). The mission
//     requirements read it. With `anySkill` (#2698, A Royal Welcome), any skill of `SKILLS` less the list, and with
//     `forOpponent` the record says the player named it for the opponent.
//   - `affiliation`: a kept change of affiliation (#2025, Mitena Haro Planted Observer): one affiliation of which the
//     player commands `min` unstopped personnel, kept on the order's card as its `keptAffiliation` until the order is
//     executed again or the card leaves play. `affiliationOf` reads it. With `anyOn` (#2823, Sector 21396), any
//     affiliation, kept on the ship the download before it placed.
// - `removeDamage`: the verb remove damage (#2297, `game/removeDamage.ts`; Other Important Rules › Damage, p. 14): a
//   Damage card placed on the ship the order's card is aboard, to its owner's discard pile, a dilemma to the bottom of
//   the dilemma pile (#2019, B'Elanna Torres Straightforward Engineer). Its event is `damageRemoved`.
// - `take`: the verb take (#2360, `game/take.ts`) of the cards of its selector (`TakeOf`) into the hand, revealed to all
//   players (Glossary › discarding, p. 17), or into the draw deck: the cards of the discard pile the player picks that
//   pass a test (#2197, U.S.S. Phoenix), with a source after them (#2264, the bot's brig), or each card removed from
//   the game that passes it (#2282, Elder T'Pol). Its event is `taken`. A pick into the draw deck or onto its top is the
//   verb place (#2359).
// - `removeFromGame`: the verb remove from the game (#2297, `game/removeFromGame.ts`; Glossary › remove from the game,
//   p. 19) of the cards of its selector (`RemoveOf`): one dilemma with no card placed on it, in the core or placed on a
//   mission card of the player (#2013, Borg Nanoprobes); the top cards of the player's own dilemma pile, no pick (#2284,
//   Rayva Bureaucratic Ally); or the cards the stage's reveal revealed "this way" that have a copy beneath one of the
//   player's planet missions, no pick (#2308, Joachim Sensible Challenger); or the resolving event itself, no pick
//   (#2545, Common Purpose). Its event is `removedFromGame`, never `discarded`.
// - `nameCard`: a recorded name (#2024): a dilemma title, a dilemma or an event title, or the card title of a personnel
//   the player commands that passes a test, kept on the order's or the played card as its `named` until the card
//   moves or the order is executed again (Data From the City of Rateg, Roger Korby, the play of an event placed on a
//   mission card). A later row reads it (`namedHere` of `triggers/titles/reveal.ts`); nothing else enforces it.
// - `takeNamedDilemmas`: Krim Thoughtful Tactician (#2026), in a bot game only: a dilemma named, each copy of it in the
//   bot's dilemma pile beneath the player's completed mission, then the pile shuffled face down; with `removeOne`
//   (#2513, Ohhhh! Nothing Happened!), the first copy removed from the game instead; with `removeChosen` (#2620, My
//   Patience Has Limits), every copy revealed, and none, one or each removed from the game, the player's choice.
// - `chooseOne`: "choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards."
//   (#2018, Two of Nine Transtator Drone). A stage of its own, in which the player picks one option; only that
//   option's instructions then run, as stages of their own (`stagesOf` with the choices of the record). An option holds no
//   `chooseOne` of its own.
// - `searchDilemmaPile` (#2152): one dilemma of the dilemma pile chosen, the rest shuffled, the chosen one on top. It
//   stays one instruction (#2308): "place it aside" is no verb of the rulebook, and the chosen card's place on top is the place
//   verb of #2294. Bre'el IV Restore Errant Moon's "search their dilemma pile and set aside a Consume dilemma, shuffle
//   and replace their dilemma pile, and then place that dilemma on top" is the same search.
// - `changeDraw`, `changeSpend` (#2099): the opponent's dilemma draw or spend of the attempt in progress, by a signed
//   number, never below 0: "Opponent draws dilemmas from his or her dilemma pile equal to the number announced (plus
//   or minus any modifiers, minimum 0)." (Glossary › attempting missions, 2.b, p. 16). With no attempt in progress
//   the instruction has no effect. An `upTo` change of the draw is the player's pick of up to N subtracted, and a
//   `perDrawLost` change of the spend after it adds "that same number" (#2152, #2333, I Don't Like to Lose,
//   `drawToSpend`).
// - `beginSegment` (#2640): the turn moves to a segment of the turn, "Begin your Discard Excess Cards segment", with a
//   hand limit for the rest of the turn when the card names one: "(you may keep any number of cards in hand)". Quick
//   Trip's order, and The Clown: Celebration's "begin your Discard Excess Cards segment" (the bot's pile model today).
// - `flipPile` (#2640): a dilemma pile turned over, its order reversed: "flip your dilemma pile over … (Cards that were
//   face up on the bottom of your dilemma pile become face down on the top.)" (Temporal Incursion). Quick Trip's order,
//   and Damar Resourceful Supervisor's "flip any player's dilemma pile over".
// - `restoreRange` (#2823): the Range the ships of a selector used this turn, restored before the end of the turn, as the
//   turn's end restores it for every ship: "this Range is not restored until the end of your turn" (Execute Orders › Order –
//   Move a Ship, p. 10). Monac Shipyards Honor the Fallen's "restore all Range your ships have used this turn".
// - `endAttempt` (#2982): the attempt in progress ends, and its faced dilemma and the rest of the stack go back to the
//   dilemma pile. Kes Getting Back's "end your mission attempt. That dilemma and all remaining dilemmas in the dilemma
//   stack are returned to their owner's dilemma pile."
// - `playAsIfInHand` (#2912): a source of a play other than the hand. "you may play up to two Klingon personnel from your
//   discard pile as if they were in your hand" (Kortar Slayer of Gods), "you may play an Artifact from your discard pile
//   as if it were in your hand" (Benjamin Sisko Master Chef). The instruction moves no card: it names the cards of the discard
//   pile that pass its test, and the record opens up to `upTo` plays of them (`pendingDiscountsOf`, `fromDiscardPile`),
//   which the player then makes as from the hand, through the table's own play: a drag of one of them out of the
//   discard pile is charged as a play from the hand (`moveCharge`), its play rules checked, its `played` event and its
//   "When you play" rows run.
//
// An instruction that needs no input of the player (a shuffle, a fixed draw or a draw after a pick) runs with the instruction
// before it: one instruction the player acts on, and the instructions that follow it on their own, are one *stage*, one panel,
// one action, one log record and one undo (`stagesOf`). The first instruction of a model always starts a stage.
//
// It imports no React and no reducer.

import { rowCardTitleOf } from './cardTitle';
import { stripVersionSuffix } from './cardCount';
import { isCommanderOf } from './commander';
import type { CostCoreCard } from './costModels/model';
import type { CostStep } from './costSteps';
import type { AmountQuantity } from './modifiers/model';
import { missions, requiresSkill, type Condition, type ConditionAt, type TableReader } from './tableView';
import { unhandledKind } from './unhandledKind';

/** How many cards an examine may take: a fixed number, or one for each different card of the core with a keyword. */
export type ExamineTakeCount = { kind: 'fixed'; count: number } | { kind: 'differentCoreKeyword'; keyword: string };

/** A card of the draw deck as the test of a download reads it, as the card data has it, lowercased. */
export interface DownloadedCard {
  name?: unknown;
  /** The card title (#1971), which `titles` reads; a row with none reads its name less the version suffix. */
  title?: unknown;
  type?: unknown;
  affiliation?: unknown;
  icons?: unknown;
  keywords?: unknown;
  species?: unknown;
  skills?: unknown;
  cost?: unknown;
  unique?: unknown;
  gametext?: unknown;
}

/**
 * One test of the card a download takes (#1810): every field it has must hold, each by one of its values, all
 * lowercased. `titles` holds a card whose card title (`rowCardTitleOf`) is that title, the subtitle never read
 * ("{Kahless}" holds Kahless, The Unforgettable): "When you name a card, you do so by card title only, not
 * subtitle." (Glossary › naming cards, p. 18). `affiliations` an affiliation by inclusion ("[Baj]" is
 * "bajoran"); `icons` an icon of the icons field ("[tng]").
 */
export interface DownloadTest {
  titles?: string[];
  /**
   * Whole names, title and subtitle, lowercased, the version suffix dropped (#2958): a copy of one card, Tuvok Coldly
   * Logical Soldier's "you may also download this personnel" from the deck.
   */
  names?: string[];
  types?: string[];
  /** Types the card must not have (#2872): Trellium-D's "a non-personnel card". */
  notTypes?: string[];
  affiliations?: string[];
  /** Affiliations the card must not have (#2401): "your non-[Car] personnel". */
  notAffiliations?: string[];
  icons?: string[];
  /** Icons the card must have each of (#2401): "[AU][Pa] personnel". */
  allIcons?: string[];
  /** Icons the card must not have (#2619): "a non-[Maq] personnel". */
  notIcons?: string[];
  keywords?: string[];
  species?: string[];
  skills?: string[];
  /** Keywords the card must not have (#1811): "a non-Drone personnel". */
  notKeywords?: string[];
  /** Species the card must not have (#2282): "each non-Human [SF] personnel", a species of `species` read whole. */
  notSpecies?: string[];
  /** Skills the card must not have printed (#2398), lowercased as `skills`: "your non-Medical [Vid] personnel". */
  notSkills?: string[];
  /** The least printed cost (#1811): "who has a cost of 4 or more". */
  costAtLeast?: number;
  /** The printed cost exactly (#2312): "who each have a cost of 2". */
  cost?: number;
  /** A printed cost below this (#2555): "an event that costs less than the number of Androids revealed". */
  costBelow?: number;
  /** A unique card (#1866): "two unique [Bor] personnel". */
  unique?: true;
  /** A card that is not unique (#2877, Orfil Quinteros): "download a non-unique ship". */
  notUnique?: true;
  /** A Damage card (#2153, `isDamageCard`): "download a Damage card". */
  damage?: true;
  /** A personnel whose Commander keyword names a ship of one of these card titles (#2537, `isCommanderOf`). */
  commanderOf?: string[];
  /** A ship a Commander keyword of one of these keywords cells names (#2537, `isCommanderOf`). */
  shipOf?: string[];
}

/** The cards of a draw instruction. */
export type DrawCount =
  // A fixed number; `withoutCompleted` instead while the player commands no completed mission (#1745), or `instead`'s
  // count while its condition of the table holds at the played card's place, read when the stage runs (#2874): Vash
  // Treasure Hunter's "draw a card (or, if {Jean-Luc Picard} is at this mission, draw two cards instead)".
  | { kind: 'fixed'; count: number; withoutCompleted?: number; instead?: DrawInstead }
  // Up to `count`, a number the player picks from 0 (#1800).
  | { kind: 'upTo'; count: number }
  // The printed cost of a personnel the player picks, stopped or not, never the brig (#1739). With `present` (#2916),
  // only an unstopped personnel present with the trigger's source card, the source too: "Each of your cards in the same
  // place … is present with each other card in that place" (Other Important Rules › Present, p. 13). With `upTo`, any
  // number from 0 to that cost, the player's pick: Jadzia Dax Soldier of Fortune's "draw cards up to the cost of a
  // personnel present".
  | { kind: 'personnelCost'; present?: true; upTo?: true }
  // `count` when the card the instruction before picked passes the shared card test, else none (#1746, #2319): Second
  // Edition's "If that personnel is an [AU] personnel, draw a card".
  // With `andPlayed` (#2512), the card of the trigger's `played` event must pass the test too, the card the use recorded
  // (`eventPlayed`): Noble Intentions' "If neither of those personnel are Human, you may draw a card".
  | { kind: 'ifPicked'; test: DownloadTest[]; count: number; andPlayed?: true }
  // One for each mission of the player that passes the test, read when the stage runs (#2148): Purification Drone's "a
  // card for each of your missions worth 50 or more points", Ortakin's "for each non-headquarters mission you command
  // that requires Treachery".
  | ({ kind: 'perMission' } & PerMissionTest)
  // One for each card of the selector `of` that passes the test (#2283, #2315): Building a Bridge's "for each Vorta that
  // used any of his or her skills to complete that mission, … you may draw a card", the users of the cover; Fajo's
  // Menagerie's "draw a card for each non-Hand Weapon equipment you command" (#2403), the cards the player commands.
  // With `distinctTitles` (#2697), two cards of one title count once, and with `limit` the count stops there: Historical
  // Monitor's "Draw a card for each different Temporal event you command (limit 4)".
  | { kind: 'perUser'; of: CardSelector; test: DownloadTest[]; distinctTitles?: true; limit?: number }
  // One for each different affiliation among the personnel of the selector `of`, read when the stage runs (#2544):
  // Common Cause's "Count the number of different affiliations among your personnel, then draw that many cards."
  | { kind: 'perAffiliation'; of: CardSelector }
  // The printed cost of the card the instruction before picked, none with no pick (#2547): Worth the Price's "Destroy an event.
  // The player who commands that event may draw cards equal to its cost." The destroy's pick (`eventsInPlay`) feeds it,
  // as a pick feeds `ifPicked`.
  | { kind: 'pickedCost' }
  // As many as the cards the stage's lead took (#2543): Bajoran Gratitude Festival's "Remove up to four cards in your
  // discard pile from the game, then draw an equal number of cards." The removal's pick feeds it; none with no pick.
  | { kind: 'perPick' }
  // As many as the cards of the hand the player sets aside (#2569): "choose any number of cards in your hand and set them
  // aside face down. Draw an equal number of cards". The draw leads its stage and its pick is any number of cards of the
  // hand (`ids`), none included. The table has no place aside: the cards stay in the hand while the draw takes the top of
  // the deck, which they are not in, and a `place` of `setAside` after it puts them where the card says.
  | { kind: 'setAsideFromHand' }
  // The printed costs of the cards of the selector `of`, added up, read wherever the cards are as the stage runs (#2637):
  // Shri-tal's "draw cards equal to that personnel's cost", the killed personnel in the discard pile.
  | { kind: 'selectedCost'; of: CardSelector }
  // One for each card of `source` that passes the test, read on the table as the stage started, so a take of the same
  // cards earlier in the stage does not change it, and never more than `limit` (#2639): Rebuilding the Fleet's "counts the
  // number of ships costs 6 or more in his or her discard pile. Then … shuffles each personnel and ship … into his or her
  // deck and draws cards equal to the number of ships counted (limit 6)."
  | { kind: 'perSourceCard'; source: CardSource; test: DownloadTest[]; limit?: number }
  // A number the order's cost recorded (#3052, `CostBound`), 0 with none: Seven of Nine Part of the Greater Whole's "Place
  // your Drone present on the bottom of his or her owner's deck to draw a number of cards equal to that Drone's cost", the
  // printed cost of the card the cost placed (`placedCost`).
  | { kind: 'recordedCost'; of: CostBound };

/** Another count of a fixed draw while `while` holds (#2874), a condition of the table at the played card's place. */
export interface DrawInstead {
  count: number;
  while: Condition;
}

/**
 * A selector of cards that a row names (#2315), read by the interpreter when the stage runs (`selectedCardsOf`,
 * `game/stop.ts`):
 * - `coverUsers`: the users of a completion's cover, the personnel who used a skill to complete the mission, as the
 *   trigger's use recorded them (`eventUsers`). None for another subject, and for an entry from before the cover (#2262).
 * - `commanded` (#2403): the cards in play the player commands, read from the table when the stage runs
 *   (`commandedCardsOf`). "You command each card you have in play. You do not command cards which are in your deck,
 *   dilemma pile, hand, or discard pile" (Play and Draw Cards › Important Game Terms, p. 9), and a download places the
 *   card in the hand (same section), so a count after a download does not count the downloaded card. Fajo's Menagerie's
 *   "for each non-Hand Weapon equipment you command". A cost's destroy of "one of your non-Hand Weapon equipment"
 *   (Grav-Plating Trap, `CostDestroyOf`) reads `commandedCardsOf` too, not this selector. With `test` (#3071), only the
 *   cards that pass it; with `stopped`, the stopped ones too, for a verb that uses none of their characteristics: U.S.S.
 *   Relativity Federation Timeship's "place each non-[Fut] personnel you command in his or her owner's discard pile".
 * - `commandedNotOwned` (#2449): the cards in play the player commands but does not own (`commandedNotOwnedOf`), stopped
 *   ones too, "When your card is stopped, you do not "lose command" of that card" (Glossary › stopped, p. 19); "a
 *   personnel you command but do not own" (p. 9) with a personnel test. A cost's place of one is `CostPlaceOf` of the
 *   same name.
 * - `namedPersonnel` (#2483): the personnel the player commands, stopped ones too, whose card title is the title the
 *   trigger's source card named (`CardInstance.named`, Glossary › naming cards, p. 18): Deal With the Count Man's "each
 *   personnel who has that card title", and Holding Cell's place of "each copy of that personnel they command" (#2696),
 *   whose played event named it. None while the source named nothing.
 * - `eventSubject` (#2600): the one personnel of the trigger's event the use names, the `subject` of `useTrigger` that
 *   a prevent for some personnel names too (`preventableSubjectsOf`), as the use recorded it (`eventSubjects`): one of
 *   the unstopped personnel facing the dilemma of a `facingDilemma` event, or of the personnel a `killed` event killed
 *   (#2637), that passes the row's filter. Are You Brain Dead?!'s "While your personnel is facing a dilemma, stop that
 *   personnel.", Shri-tal's "that personnel's cost". With one such personnel, the use names him or her with no pick.
 *   For a `preventsEach` prevent (#2880), each personnel the prevent is for: Katherine Pulaski Chief Medical Officer's
 *   "shuffle each of those personnel into your deck". None for an entry with no subject.
 * - `presentSubject` (#2869): the one personnel the use names (`useTrigger`'s `subject`, recorded as `eventSubjects`)
 *   among the unstopped personnel present with the source, the source too, of the cards that pass `unique` when it is
 *   set, and of `test` when it is set (#2949, Hoshi Sato Damaged Linguist's "a non-Human present")
 *   (`preventableSubjectsOf`): George Primmin Starfleet Security's "name a unique personnel present". "Present" as
 *   `presentWithSource` reads it (Other Important Rules › Present, p. 13). With one such personnel, the use names him
 *   or her with no pick.
 * - `thisCard` (#2784): the ability's own card, the source of the trigger or of the order, wherever it is now: Larson
 *   Security Team Member's "stop this personnel". None with no source.
 * - `staffedShipsHere` (#2857): the ships the player commands on the ship row of the source's mission, "here", that are
 *   staffed (`isStaffed`, the staffing rule of Execute Orders › Move Ships, p. 10). Sherman's Planet's "draw a card for
 *   each staffed ship they command here". The source is the mission card, the trigger's or the order's.
 * - `awayTeamHere` (#2857): the cards of the away team at the source's mission, stopped ones too, the personnel and the
 *   equipment "on this planet": a ship's crew is aboard the ship, not on the planet. Genesis Planet's "each personnel
 *   and equipment on this planet".
 * - `wasOnThis` (#2959): the cards that were placed on the source when the trigger's `destroyed` event destroyed it, as
 *   the use recorded them (`eventPlacedOn`), those that pass `test` when it is set, still in the discard pile where the
 *   destroy sent them. Medical Teams' "When this event is destroyed, you may place each personnel here at your
 *   headquarters mission." None for another event.
 */
export type CardSelector =
  | { kind: 'coverUsers' }
  | { kind: 'commanded'; test?: DownloadTest[]; stopped?: true }
  | { kind: 'commandedNotOwned' }
  | { kind: 'namedPersonnel' }
  | { kind: 'eventSubject' }
  | { kind: 'presentSubject'; unique?: true; test?: DownloadTest[] }
  | { kind: 'thisCard' }
  | { kind: 'staffedShipsHere' }
  | { kind: 'awayTeamHere' }
  | { kind: 'wasOnThis'; test?: DownloadTest[] };

/** A test of the missions of a `perMission` draw (#2148); each field it has must hold. */
export interface PerMissionTest {
  /** The least printed points: "worth 50 or more points". */
  minPoints?: number;
  /** Never a headquarters mission (`NON_HEADQUARTERS` of `playModels/rows.ts`). */
  nonHeadquarters?: true;
  /** A headquarters mission only (#2863): Rhomboid Dronegar Sector's "for each [H] mission they command". */
  headquarters?: true;
  /** A skill its requirements name (`requiresSkill`): "that requires Treachery". */
  requires?: string;
  /** Completed (`true`) or incomplete (`false`) only (#2875): Drapanas Outbreak Historian's "each incomplete … mission". */
  completed?: boolean;
  /** A keyword of the mission card, lowercased (#2877): Regency 1 Alliance Flagship's "each Mirror mission". */
  keyword?: string;
}

/** The missions of the player that pass a `perMission` test (#2148), empty slots never. */
export const missionsCounted = (reader: TableReader, test: PerMissionTest): number =>
  missions(reader, {
    where: (m) =>
      (test.minPoints === undefined || m.points >= test.minPoints) &&
      (!test.nonHeadquarters || (m.type !== 'h' && m.type !== '')) &&
      (!test.headquarters || m.type === 'h') &&
      (test.requires === undefined || requiresSkill(m, test.requires)) &&
      (test.completed === undefined || m.completed === test.completed) &&
      (test.keyword === undefined || (m.keywords ?? []).includes(test.keyword)),
  }).length;

/**
 * The most cards of a download: a fixed number, or `perMission`, `each` for every mission of the player that passes
 * `test` (`missionsCounted`), read when the stage runs: "download a Capture or Punishment card for each completed mission
 * you command" (#2022, `completed`), "download a Maneuver event for each Mirror mission you command" (#2877, `keyword`).
 * A practice game has no opponent's missions. With none the count is 0: the stage has no effect and the player ends it.
 * `perDiscarded` (#2877, Amaros Freedom Fighter's "discard any number of [Maq] cards from hand to download an equal
 * number of cards"): as many as the effect's latest discard from the hand took; none discarded, none.
 */
export type DownloadCount = number | { kind: 'perMission'; each: number; test: PerMissionTest } | { kind: 'perDiscarded' };

/**
 * What a download takes: the cards of the draw deck that pass a test, or a copy of a personnel the player commands (#1746).
 * With `usedSkill` (#2284, Kes Experienced Ocampa's "download a personnel with that skill"), a card passes only with one
 * of the skills the trigger's card used to complete the mission, as the use recorded them (`eventSkills`,
 * `eventDownloadOf`); none recorded, none passes.
 */
export type DownloadOf =
  | {
      kind: 'test';
      test: DownloadTest[];
      testText: string;
      usedSkill?: true;
      /**
       * "a personnel of a different species" (#2512, Noble Intentions): a card passes only when it shares no species
       * with the card of the trigger's `played` event, read whole as `notSpecies` reads it, from the card the use
       * recorded (`eventPlayed`, `eventDownloadOf`). None recorded, none passes. The download-side counterpart of
       * `HandPick.notSpeciesOfTarget`.
       */
      notSpeciesOfPlayed?: true;
      /**
       * "a personnel with the same affiliation as that discarded personnel" (#2531, Disruptive Presence): a card passes
       * only with an affiliation of the card the resolve's discard from the hand took before it (`resolveDiscardedOf`),
       * any one of a dual affiliation. None discarded, none passes.
       */
      sameAffiliationAsDiscarded?: true;
      /**
       * "a personnel of the same affiliation as that killed personnel" (#2866, Laavros Kreetassan Civil Servant): a card
       * passes only with an affiliation of the personnel the use named (`eventSubject`, `withSubjectAffiliation`), read
       * from the printed card wherever it is now, any one of a dual affiliation. None named, none passes.
       */
      sameAffiliationAsSubject?: true;
      /**
       * The Commander keyword's correspondence (#2537, How Would You Like a Trip to Romulus?), read from the table when the
       * stage runs (`withCorrespondence`): `commanderOfShip`, "a Commander that corresponds with your ship", a card whose
       * Commander keyword names a ship the player commands; `shipOfCommander`, "a ship that corresponds with your
       * Commander", a card named by a Commander keyword of a personnel the player commands. "This keyword used on
       * personnel is always followed by a colon and the name of a ship, establishing a corresponding relationship between
       * the personnel and ship." (Glossary › Commander, p. 17). None corresponds, none passes.
       */
      corresponds?: 'commanderOfShip' | 'shipOfCommander';
      /**
       * "a card that has a cost equal to the number of cards on this event" (#2554, Straight and Steady): a card passes
       * only with that printed cost, the count the order's cost recorded before its destroy moved the event and its
       * cards (`OrderCostRecord.onThis`, `withCardsOnThisCost`). None recorded is 0.
       */
      costOfCardsOnThis?: true;
      /**
       * "a personnel who has that skill" (#2698, A Royal Welcome): a card passes only with the skill the order's card
       * named (`CardInstance.named`, set by a `chooseValue` of a skill), as Renewal Scroll's requirement row reads it.
       * The interrupt waits in the resolving zone while its order runs, so the name holds until the order ends. None
       * named, none passes (`withNamedSkill`).
       */
      namedSkill?: true;
      /**
       * "a copy of that event" (#2665, Broca Grovelling Lackey): a card passes only with the card title of a card the
       * order's cost revealed from the hand (`OrderCostRecord.revealedTitles`, `withRevealedTitles`). "Two cards represent
       * the same thing if they have the same card title" (Other Important Rules › Uniqueness, p. 13). None revealed, none
       * passes.
       */
      copyOfRevealed?: true;
      /**
       * "a [Bor] personnel whose cost is less than or equal to the number of cards in your hand" (#2876, Third Neonatal
       * Drone): a card passes only with a printed cost at most the cards of the hand, counted when the stage runs
       * (`withCardsInHandCost`). The played card has left the hand by then, so it is not counted.
       */
      costAtMostCardsInHand?: true;
    }
  | { kind: 'copyOfCommanded' };

/** The test of a `copyOfRevealed` download (#2665) with the card titles the order's cost revealed: each test of them. */
export function withRevealedTitles<O extends { test: DownloadTest[]; copyOfRevealed?: true }>(of: O, titles: string[]): O {
  if (!of.copyOfRevealed) return of;
  return { ...of, test: titles.length ? of.test.map((t) => ({ ...t, titles: [...titles] })) : [] };
}

/** The test of a `namedSkill` download (#2698) with the skill the order's card named: each test with that skill. */
export function withNamedSkill<O extends { test: DownloadTest[]; namedSkill?: true }>(of: O, named: string | undefined): O {
  return { ...of, test: named ? of.test.map((t) => ({ ...t, skills: [named.toLowerCase()] })) : [] };
}

/** The test of a `costAtMostCardsInHand` download (#2876) with the cards of the hand: each test of a cost at most that. */
export function withCardsInHandCost<O extends { test: DownloadTest[]; costAtMostCardsInHand?: true }>(of: O, count: number): O {
  if (!of.costAtMostCardsInHand) return of;
  return { ...of, test: of.test.map((t) => ({ ...t, costBelow: Math.min(t.costBelow ?? Infinity, count + 1) })) };
}

/** The test of a `costOfCardsOnThis` download (#2554) with the count the use recorded: each test of that printed cost. */
export function withCardsOnThisCost<O extends { test: DownloadTest[]; costOfCardsOnThis?: true }>(of: O, count: number): O {
  if (!of.costOfCardsOnThis) return of;
  return { ...of, test: of.test.map((t) => ({ ...t, cost: count })) };
}

/** The test of a `usedSkill` download (#2284) with the skills the use recorded, lowercased; any other download as it is. */
export function withUsedSkills<O extends { test: DownloadTest[]; usedSkill?: true }>(of: O, skills: string[] | undefined): O {
  if (!of.usedSkill) return of;
  const words = (skills ?? []).map((sk) => sk.toLowerCase());
  return { ...of, test: words.length ? of.test.map((t) => ({ ...t, skills: words })) : [] };
}

/**
 * The test of a `notSpeciesOfPlayed` download (#2512) with the played card the use recorded: each test with its species
 * added to `notSpecies`; with no played card, no test, so none passes. Any other download as it is.
 */
export function withPlayedSpecies<O extends { test: DownloadTest[]; notSpeciesOfPlayed?: true }>(
  of: O,
  played: DownloadedCard | null | undefined,
): O {
  if (!of.notSpeciesOfPlayed) return of;
  if (!played) return { ...of, test: [] };
  const species = speciesWords(played);
  return { ...of, test: of.test.map((t) => ({ ...t, notSpecies: [...(t.notSpecies ?? []), ...species] })) };
}

/**
 * Where a downloaded card goes (#1811), beside the destinations of the verb place (`PlaceTo`, #2320): the hand; or
 * into the away team of the mission whose text it is (#1907, Nimbus III's spend, "place him or her on this planet");
 * or `each` (#2320), each picked card, in the order the player picks them, to the first route not taken by an
 * earlier card whose card test it passes, and a card with no such route refuses the stage. `text` is the row's
 * words for the panel. "Place one in your core and discard the other" (#2175, Kreetassa): the first card into the core,
 * the second to the discard pile. "place it in your core (if it is an event) or present with this personnel (if it is
 * an equipment)" (#2264, Arctus Baran Treasure Seeker): an event into the core, any other card present.
 */
export type DownloadOwnTo = { kind: 'hand' } | { kind: 'thisAwayTeam' } | EachDownloadTo;

/**
 * The routes of an `each` download (#2320). With `forOpponent` (#2538, Call of the Nagus's "Choose an opponent to select
 * two of those personnel"), the pick of the routes is an opponent's: on the solo table the player makes it, and the
 * record says so.
 */
export interface EachDownloadTo {
  kind: 'each';
  to: DownloadRoute[];
  text: string;
  forOpponent?: true;
}

/**
 * One route of an `each` download (#2320): a place destination, or the hand (#2538); the card test a card must pass to
 * take it; and `otherwise`, where the card goes when `to` has no destination (#2538, Call of the Nagus's "discard them
 * if you do not command Ferenginar").
 */
export interface DownloadRoute {
  to: PlaceTo | { kind: 'hand' };
  test?: DownloadTest[];
  otherwise?: PlaceTo;
}

/**
 * Where a downloaded card goes: a destination of the download's own, or one of the verb place (#2320). Of the place
 * destinations a download takes `aboardShip`, `aboardThis`, `drawDeckTop` (after the shuffle of its stage), `onThis`
 * (the trigger's own card, wherever it is on the table: #2153, NX-Prototype's "place it on this ship"), `core`,
 * `discardPile`, `presentWithThis` and `beneathMission` of a card title (#2538, Quark's Advice's "place it beneath your
 * Ferenginar"); with another one the stage is refused.
 */
export type DownloadTo = DownloadOwnTo | PlaceTo;

export interface DrawInstruction {
  kind: 'draw';
  count: DrawCount;
  may?: boolean;
  /** "Make each player draw a card" (#2175, U.S.S. Oberth): the bot of a bot game draws too, with no effect. */
  eachPlayer?: true;
  /**
   * "draw an additional dilemma", "draw an equal number of dilemmas" (#2657): from the dilemma pile into the dilemma hand,
   * each a counted draw of the attempt's choice (`Attempt.drawn`), as a tap on the pile in the choice draws, and a draw
   * that reaches a face-up dilemma shuffles the pile first (`drawReshuffles`). It follows the instruction whose picks it counts.
   */
  from?: 'dilemmaPile';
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

/**
 * "Reveal your hand" (#2175, Briori Sector, #2307): the cards of the selector, shown to all players, named in the log.
 * A reveal of one card of the top of the draw deck (#2874) makes it the stage's pick, which a draw after it reads
 * (`ifPicked`): Rata Profiteer's "you may reveal the top card of your deck. If it is an event, you may draw two cards."
 * With `may`, the lead of a "may" stage.
 */
export interface RevealInstruction {
  kind: 'reveal';
  of: ExamineOf;
  may?: boolean;
  /**
   * "Reveal cards from the top of your deck equal to the cost of an event in your core" (#2875, B'Etor Ambitious
   * Renegade), with a `drawDeckTop` of no `count`: as many as the printed cost of the event of the core the player picks
   * (`input.ids`). With no event in the core, none.
   */
  byCoreEventCost?: true;
  /** "Take each Treachery personnel revealed into your hand" (#2875): each revealed card of the test goes to the hand. */
  takeEach?: { test: DownloadTest[]; testText: string };
  /**
   * "Discard all interrupts revealed this way" (#3053, Edward Jellico Brusque Martinet): each revealed card of the test
   * goes to the discard pile; the rest stay on top in the same order.
   */
  discardEach?: { test: DownloadTest[]; testText: string };
}

/** Where the cards not taken go; `'shuffled'` (#3089, Areel Shaw) leaves them on top for the shuffle instruction after it. */
export type ExamineRest = 'bottomOrdered' | 'topOrdered' | 'topOrBottom' | 'shuffled';

/** An examine of the top of the draw deck, the default selector: the player takes some and places the rest. */
export interface ExamineDrawDeckInstruction {
  kind: 'examine';
  of?: { kind: 'drawDeckTop' };
  /** The cards of the top of the draw deck it examines. */
  count: number;
  /**
   * A count read when the stage runs (#3051), which replaces `count` (`withExamineCount`): Kilana Dissembling Envoy's
   * "a number of cards from the top of your deck equal to the number of your Changelings present".
   */
  countOf?: Exclude<ShownCount, number>;
  /**
   * The cards of the bottom of the draw deck it examines too (#3089), Hikaru Sulu Senior Helmsman's "the top two cards of
   * your deck and the bottom two cards of your deck". A card that is both is examined once.
   */
  andBottom?: number;
  take: ExamineTakeCount;
  /** Whether a card must be taken once the cards are examined (Requisitions Drone), or "you may" take one. */
  mustTake: boolean;
  /**
   * The examined cards a later instruction of the effect places (#2439, #2497): Cardassian Protectorate's "place one of them
   * on this event, and take the other two", `leaves: 1`. The take is then exactly `min(count, examined - leaves)`, not
   * "up to" it: with fewer cards the effect does as much as it can, in the card's order (Glossary › actions ›
   * Effects, p. 15: "you must perform as much as you can and ignore the rest").
   */
  leaves?: number;
  /**
   * The shared card test of a download (#2309), OR-ed across the list by `downloadTakes`: "an interrupt or a Temporal
   * card" is two tests, `{ types: ['interrupt'] }` and `{ keywords: ['temporal'] }`.
   */
  test?: DownloadTest[];
  /** The words of the test, for the panel: "an event". */
  testText?: string;
  /**
   * Where the cards not taken go, in the player's order: the bottom of the draw deck (`'bottomOrdered'`), back on
   * top (`'topOrdered'`, "Replace those cards in any order"), or each to the top or the bottom (`'topOrBottom'`,
   * "place it on the top or bottom of your deck").
   */
  rest: ExamineRest;
  /**
   * The places of the cards not taken, one card each, in the card's order (#2619, Cryptic Revelation): "Take one card
   * into hand, place one card on the bottom of your deck, and remove one card from the game", `['bottom', 'removed']`
   * with `rest: 'bottomOrdered'`. The player assigns them (`input.bottom`, `input.removed`); with fewer cards the first
   * places get them, "as much as you can" (Glossary › actions › Effects, p. 15). A card removed from the game stays in
   * the discard pile, flagged (`removeFromGame.ts`).
   */
  restEach?: ('bottom' | 'removed')[];
  /**
   * "Reveal the top four cards of your deck" (#2619, You Could Be Invaluable): the cards are shown to all players, not
   * the player alone (Glossary › reveal, p. 19), so the record names every one of them and the event is `cardsRevealed`.
   */
  reveal?: true;
  may?: boolean;
  /**
   * The end of the dilemma pile it examines instead of the top of the draw deck (#2567, Tampering With Time's "examine
   * the top three cards of an opponent's dilemma pile", or "the bottom three"): with no take, the cards go back to
   * the top or the bottom of that pile in the player's order (`rest: 'topOrBottom'`). In a practice game the opponent's
   * pile is the bot's, the table's dilemma pile, so the record counts the cards and names none (#1561).
   */
  dilemmaPile?: 'top' | 'bottom';
}

/**
 * The test of a `sameAffiliationAsDiscarded` download (#2531) with the discarded card: each test with the card's
 * affiliations, each of a "Bajoran/Federation" cell; with no card, or one with no affiliation, no test, so none passes.
 * Any other download as it is.
 */
export function withDiscardedAffiliation<O extends { test: DownloadTest[]; sameAffiliationAsDiscarded?: true }>(
  of: O,
  discarded: DownloadedCard | null | undefined,
): O {
  return of.sameAffiliationAsDiscarded ? withAffiliationOf(of, discarded) : of;
}

/**
 * The test of a `sameAffiliationAsSubject` download (#2866) with the personnel the use named, as
 * `withDiscardedAffiliation` reads the discarded card. Any other download as it is.
 */
export function withSubjectAffiliation<O extends { test: DownloadTest[]; sameAffiliationAsSubject?: true }>(
  of: O,
  subject: DownloadedCard | null | undefined,
): O {
  return of.sameAffiliationAsSubject ? withAffiliationOf(of, subject) : of;
}

function withAffiliationOf<O extends { test: DownloadTest[] }>(of: O, card: DownloadedCard | null | undefined): O {
  const affiliations = String(card?.affiliation ?? '')
    .toLowerCase()
    .split('/')
    .map((a) => a.trim())
    .filter(Boolean);
  return { ...of, test: affiliations.length ? of.test.map((t) => ({ ...t, affiliations })) : [] };
}

/**
 * The test of a `corresponds` download (#2537) with the cards the player commands: each test with the card titles of
 * the ships (`commanderOf`), or the keywords of the personnel (`shipOf`); with none, no test, so none passes. Any other
 * download as it is.
 */
export function withCorrespondence<O extends { test: DownloadTest[]; corresponds?: 'commanderOfShip' | 'shipOfCommander' }>(
  of: O,
  commanded: (DownloadedCard | null | undefined)[],
): O {
  if (!of.corresponds) return of;
  const typed = (type: string) => commanded.filter((c): c is DownloadedCard => !!c && String(c.type ?? '').toLowerCase() === type);
  const field: Pick<DownloadTest, 'commanderOf' | 'shipOf'> =
    of.corresponds === 'commanderOfShip'
      ? { commanderOf: typed('ship').map((c) => rowCardTitleOf(c)) }
      : { shipOf: typed('personnel').map((c) => String(c.keywords ?? '')) };
  const names = field.commanderOf ?? field.shipOf ?? [];
  return { ...of, test: names.length ? of.test.map((t) => ({ ...t, ...field })) : [] };
}

/**
 * An examine of another selector (#2307): the cards are shown to the player and stay where they are, "return it to where
 * it came from" (Glossary › examine, p. 17). The record counts them and names none, so neither the save nor the log
 * holds the bot's dilemmas (#1561).
 */
export interface ExamineInPlaceInstruction {
  kind: 'examine';
  of: Exclude<ExamineOf, { kind: 'drawDeckTop' }>;
  may?: boolean;
}

export type ExamineInstruction = ExamineDrawDeckInstruction | ExamineInPlaceInstruction;

/** The selector of an examine: its `of`, or the top of the draw deck. */
export const examineOf = (step: ExamineInstruction): ExamineOf => step.of ?? { kind: 'drawDeckTop' };

/** Whether an examine is of the top of the draw deck, the one that takes cards into hand. */
export const examinesDrawDeck = (step: ExamineInstruction): step is ExamineDrawDeckInstruction => examineOf(step).kind === 'drawDeckTop';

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

/** Whether the picked `cards` keep the download's `pick` rule (#2876), with `cardsInHand` the cards of the hand. */
export function downloadPickAllows(pick: DownloadPick | undefined, cards: readonly DownloadedCard[], cardsInHand: number): boolean {
  if (!pick) return true;
  if (pick.totalCostAtMostCardsInHand && cards.reduce((sum, c) => sum + (Number(c.cost) || 0), 0) > cardsInHand) return false;
  if (pick.differentTitles && new Set(cards.map((c) => rowCardTitleOf(c))).size !== cards.length) return false;
  return !pick.differentSpecies || eachDifferentSpecies(cards);
}

export interface ShuffleInstruction {
  kind: 'shuffle';
  /** The dilemma pile instead of the draw deck (#2152): "shuffle your dilemma pile". */
  pile?: 'dilemmaPile';
  /** The hand first into the draw deck (#2148, Obrist Temporal Tactician): "shuffle your hand into your deck". */
  withHand?: true;
  /**
   * A shuffle the player may skip, a stage of its own: of the hand (#2175, Briori Sector), or of the dilemma pile (#2645,
   * And Raise You's "You may then make that opponent shuffle his or her dilemma pile").
   */
  may?: true;
  /** The type of card whose presence in the hand refuses the shuffle (#2175): "If you do not reveal an interrupt". */
  unlessHandHolds?: string;
}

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

/** Whether the instructions hold a discard whose count is the printed cost of the card a download took (#2603). */
export const readsDownloadedCost = (steps: readonly Instruction[]): boolean =>
  steps.some((s) => s.kind === 'discard' && s.of.kind === 'fromHand' && s.of.byDownloadedCost === true);

/**
 * A hand discard's selector with its count read (#2603): `byDownloadedCost` takes `downloadedCost`, `perCompletedMission`
 * (#2875) that many for each of the `completedMissions`, `perMission` (#2863) its `each` for each mission the reader
 * counts, any other its own.
 */
export const fromHandWithCount = (
  of: FromHand,
  read: { downloadedCost: number; completedMissions: number; missionsCounted: (test: PerMissionTest) => number },
): FromHand =>
  of.byDownloadedCost
    ? { ...of, count: read.downloadedCost }
    : of.perCompletedMission !== undefined
      ? { ...of, count: of.perCompletedMission * read.completedMissions }
      : of.perMission !== undefined
        ? { ...of, count: of.perMission.each * read.missionsCounted(of.perMission.test) }
        : of;

/**
 * Which cards a discard takes (#2329, `DiscardInstruction`): `drawDeckTop`, the top of the draw deck, a fixed `count` or as
 * many as the printed cost of the card the download before it took (#1904, Quintessence), as many as the deck holds;
 * `fromHand` (#2353), the cards of the hand the player picks; or `randomFromHand` (#2531, Disruptive Presence's "then
 * discard a random card from hand"), one card of the hand as the instructions before it leave it, at random, which the page
 * rolls before the dispatch (`withShuffleOrders`), so undo, redo and a reload discard the same card. Glossary ›
 * selections (p. 19): "When a card is to be chosen by random selection, shuffle together all eligible cards … and let
 * your opponent indicate a single card, at random". A resolving event is not in the hand, so never a candidate; an
 * empty hand discards nothing.
 */
export type DiscardOf = DrawDeckTopDiscard | DrawDeckBottomDiscard | FromHand | { kind: 'randomFromHand' };

/**
 * The bottom of the draw deck a discard takes (#2911, Kira Nerys Rescuer's "place the bottom two cards of your deck in
 * your discard pile"): the bottom `count` cards, as many as the deck holds, with no pick.
 */
export interface DrawDeckBottomDiscard {
  kind: 'drawDeckBottom';
  count: number;
}

/** The top of the draw deck a discard takes (`DiscardOf`). */
export interface DrawDeckTopDiscard {
  kind: 'drawDeckTop';
  // `perPick` (#3056, Robin Lefler Mission Specialist's "Discard a card from the top of your deck for each personnel
  // beamed this way"): one for each card the stage's lead moved, as many as the deck holds.
  count: number | { kind: 'downloadedCost' } | { kind: 'perPick' };
  /**
   * A cost (#2872, Broca "Leader" of the Cardassian Union's "you may discard the top six cards of your deck to score 5
   * points"): "The costs for an action are usually listed before the word 'to'" (Glossary › actions, p. 15), and a cost
   * is paid in full or not at all, so with fewer than `count` cards in the deck the stage is refused. Absent: as many as
   * the deck holds.
   */
  cost?: true;
}

/**
 * The verb discard (#2329, Play and Draw Cards › Important Game Terms, p. 9): "Discard means that the card comes from
 * a player's hand or deck." The cards of `of` to the discard pile. The top of the draw deck needs no input, so it runs
 * with the instruction before; cards of the hand are the player's pick, a stage of their own, a "may" with `may`.
 */
export interface DiscardInstruction {
  kind: 'discard';
  of: DiscardOf;
  may?: boolean;
}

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

/**
 * An instruction on the dilemma about to be revealed (#2186, step 3.b), the face-down top card of the dilemma stack, which the
 * use records by its instance id and no log names: `overcome`, James T. Kirk Original Thinker's "to prevent and overcome
 * that dilemma", beneath the attempted mission, face up, never revealed; `stackBottom`, Benjamin Sisko Corporeal
 * Intercessor's "to place that dilemma on the bottom of the dilemma stack", face down; `shuffleStack`, Jean-Luc Picard
 * Bearer of Ill Tidings' "to make that dilemma's owner shuffle and replace the dilemma stack", in the order the page
 * rolled (`withShuffleOrders`), so an undo, a redo and a reload agree. Each needs no input.
 */
export interface UnrevealedDilemmaInstruction {
  kind: 'unrevealedDilemma';
  to: 'overcome' | 'stackBottom' | 'shuffleStack';
}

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

/**
 * The values a `chooseValue` instruction offers (#2330), each kept on the subject's own card.
 *
 * `skill`, a recorded choice (#1837): "to add one of their skills (except Acquisition, Intelligence, Law, or
 * Telepathy)". The player picks one skill of the card last placed on the subject's own card, less `exclude`; the pick
 * is kept on that card (`CardInstance.named`), which any move of the card clears, and a second use replaces it.
 *
 * `affiliation`, a kept change of affiliation (#2025): "If you command three personnel of the same affiliation, this
 * personnel becomes that affiliation. This effect lasts until this order is executed again." The player picks one
 * affiliation of which they command `min` unstopped personnel ("You command each card you have in play", Play and Draw
 * Cards › Important Game Terms, p. 9; a stopped personnel's characteristics cannot be used, Glossary › stopped, p. 20).
 * The pick replaces the card's affiliation (`CardInstance.keptAffiliation`); a second use replaces the pick, and a use
 * with no affiliation to pick ends the earlier effect, so the card is its printed affiliation again.
 *
 * `skillItHas`, the value of the verb gain of an attempt ability (#2331): "gain a skill he or she already has". The
 * player picks one skill the target personnel has now (`gainSkillOptionsOf`), kept on the gain's `TimedChange`, not on
 * a card. An instruction has no target personnel, so the effect stages offer it nowhere.
 *
 * `species`, a species the player names (#2945): one species of the card data (`SPECIES`, each part of a compound
 * species such as "Alien/Human" on its own). Juliana Tainer Unknowing Automaton's "become a species of your choice until
 * the end of that dilemma", the value of an attempt ability's gain kept on its `TimedChange` (`species`), which replaces
 * the target's species while it lasts and adds none. Disarming Dream's "Your opponent names a species" names one too.
 */
export type ChooseValueOf =
  | {
      kind: 'skill';
      /** The skills that may not be chosen, as `SKILLS` writes them ("Acquisition"). */
      exclude: string[];
      /**
       * Only a skill that none of the player's personnel facing the dilemma has, as the table reads them (#2399):
       * Natural Instincts' and Secret Agenda's "name a skill that none of your personnel facing that dilemma has".
       */
      noneFacingHas?: true;
      /**
       * Only a skill the gain's target does not have, as the table reads it (#3016): gained skills count, lost ones do
       * not. Aamin Marritza Honorable Patriot's "a skill of your choice that he does not already have".
       */
      notTargetHas?: true;
      /**
       * Any skill of `SKILLS`, not one of a placed card's (#2698): A Royal Welcome's "make your opponent name a skill
       * (except Acquisition, Intelligence, Law, or Telepathy)".
       */
      anySkill?: true;
      /**
       * The pick is an opponent's (#2698, as Call of the Nagus's `forOpponent`): on the solo table the player makes it,
       * and the record says so.
       */
      forOpponent?: true;
      /**
       * Only these skills, each with the words its chip shows (#3054): Benjamin Sisko Outlaw's "Choose one for this
       * personnel to gain: "Honor personnel present are Cunning +1"; or "Treachery personnel present are Cunning +1"". The
       * pick reads no placed card.
       */
      among?: { skill: string; text: string }[];
      /**
       * The pick lasts while the card stays in play (#3054, `CardInstance.namedInPlay`), as a `nameCard` instruction's with
       * `until: 'inPlay'`: a move inside play keeps it, a move out of play clears it, and a second use replaces it, "This
       * effect lasts until this order is executed again."
       */
      inPlay?: true;
    }
  | {
      kind: 'affiliation';
      /** How many unstopped personnel of one affiliation the player must command for it to be offered. */
      min: number;
      anyOn?: never;
    }
  | {
      kind: 'affiliation';
      /**
       * Any affiliation (#2823, `AFFILIATIONS`), kept on the ship a download before it placed on a ship row, not on the
       * order's card: Sector 21396 Commandeer Prototype's "name an affiliation. That ship becomes that affiliation." With
       * no such ship there is nothing to name.
       */
      anyOn: 'downloadedShip';
      min?: never;
    }
  | { kind: 'skillItHas' }
  | { kind: 'species' }
  | SkillOfPersonnel;

/**
 * A skill of another of the player's personnel (#2401), for an attempt ability's gain: "he or she gains a skill from your
 * [TNG] personnel present", "one skill from your non-[Car] personnel at that mission". The personnel pass `test` on
 * their printed cards, and are unstopped, other than the target, and `present` with it (its away team or crew) or `at`
 * its mission (any away team or crew there). The player picks one skill among theirs, as the table reads it. With
 * `aboardShip` (#2914), `atMission` reads only the crews of the ships there, "a [TOS] personnel aboard that ship" (John
 * Harriman Captain of the Enterprise), as a copy's `atMission` source with `aboardShip` reads them.
 */
export interface SkillOfPersonnel {
  kind: 'skillOfPersonnel';
  test: DownloadTest[];
  where: 'present' | 'atMission';
  aboardShip?: true;
}

/** The shared "choose a value" (#2330): the player picks one value of `of`, kept for a later instruction or rule to read. */
export interface ChooseValueInstruction {
  kind: 'chooseValue';
  of: ChooseValueOf;
}

/**
 * "Flip this mission." (#2189, Meridian, Neutral Sector): the mission card of the trigger's source slot turns over, as
 * the table's `flipMission` action turns it. It needs no input, so a take runs it at once.
 */
export interface FlipMissionInstruction {
  kind: 'flipMission';
}

/**
 * "Begin your Discard Excess Cards segment (you may keep any number of cards in hand)." (#2640, Quick Trip): the turn
 * moves to `segment`, as the next-segment button moves it. With `handLimit: 'any'` no card of the hand is over the limit
 * until the end of the turn (the table's `handLimit`, which `nextTurn` clears), so the segment asks for no discard:
 * "If you have more than seven cards in your hand, you must choose and discard cards until you have only seven."
 * (Discard Excess Cards, p. 13). It needs no input, so a take runs it at once.
 */
export interface BeginSegmentInstruction {
  kind: 'beginSegment';
  segment: 'discard';
  handLimit?: 'any';
}

/**
 * "Flip a dilemma pile." (#2640, Quick Trip): the table's dilemma pile turned over, its order reversed, the bottom card
 * on top. Temporal Incursion defines the flip: "(Cards that were face up on the bottom of your dilemma pile become face
 * down on the top.)", so the pile stays face down as the zone keeps it. In a bot game the pile is the bot's, in a game
 * of one player the player's own: "a dilemma pile" is either. It needs no input, so a take runs it at once.
 */
export interface FlipPileInstruction {
  kind: 'flipPile';
  pile: 'dilemmaPile';
}

/**
 * "restore all Range your ships have used this turn" (#2823, Monac Shipyards Honor the Fallen): each ship of `of` has its
 * full Range again, its entry of the table's `rangeUsed` cleared, as `nextTurn` clears them all: "A portion of a ship's
 * Range is used each time you move it, and this Range is not restored until the end of your turn." (Execute Orders › Order –
 * Move a Ship, p. 10). Its selector is the ships the player commands that pass `test` when the instruction runs, or `eventInvolved`
 * (#3070, Maleth's "restore all Range those ships have used this turn"): the ships its trigger's `unstop` of the same
 * place reads, those the combat or the engagement of the event involved. It needs no input, so a take runs it at once.
 */
export interface RestoreRangeInstruction {
  kind: 'restoreRange';
  of: { kind: 'commandedShips'; test: DownloadTest[] } | { kind: 'eventInvolved' };
}

/**
 * "end your mission attempt. That dilemma and all remaining dilemmas in the dilemma stack are returned to their owner's
 * dilemma pile." (#2982, Kes Getting Back): the face-up dilemma faced and each dilemma under it in the stack, in stack
 * order, to the bottom of the table's dilemma pile, the bot's in a bot game, so none is overcome or left beneath the
 * mission; then the attempt ends as Attempt done ends it, with no dilemma left to place. It does not fail: "If you
 * cannot meet the mission's requirements, your mission attempt has failed" (Execute Orders › Checking Mission
 * Requirements, p. 12), and an attempt that ends here never reaches that check (Glossary › attempting missions, 5.c,
 * p. 16), so no personnel is stopped for it and no "When … fail a mission attempt" row hears it. With no attempt the
 * instruction has no effect. It needs no input, so a take runs it at once.
 */
export interface EndAttemptInstruction {
  kind: 'endAttempt';
  returnStack: true;
}

/**
 * The verb stop (#2315, Glossary › stopped, p. 19): the cards of the selector `of` that are still on the table and
 * unstopped, stopped. "Stop each personnel that used a skill to complete that mission." (#2263, Hostile Takeover) names
 * the users of the cover. It needs no input, so a take runs it at once.
 *
 * `randomPresent` (#2960, Tolian Soran Renegade Scientist's "randomly stop one of your personnel present"): one
 * unstopped personnel of the player's in the away team or crew of the ability's own card, that card among them, on the roll the page made at the take (`withShuffleOrders`), with no pick. With none
 * left, no one is stopped.
 */
export interface StopInstruction {
  kind: 'stop';
  of: CardSelector | { kind: 'randomPresent' };
}

/**
 * The verb lose for a time (#2483), the shape of the attempt abilities' `lose` (#2399) on a selector: each personnel of
 * `target` loses `of` until `until`. `useOfAbilitiesAttributesSkills`: it cannot use its abilities, attributes and skills
 * ("each personnel who has that card title cannot use abilities, attributes, and skills until the end of each turn",
 * Deal With the Count Man), a `TimedChange` with `cannotUse`. `turn`: on the table's `turnTimed`, which the next turn
 * clears. It needs no input, so a take runs it at once.
 */
export type LoseInstruction = LoseCharacteristicInstruction | LoseRequirementSkillInstruction;

/** The verb lose for a time on the cards of a selector (#2483). */
export interface LoseCharacteristicInstruction {
  kind: 'lose';
  target: CardSelector;
  of: 'useOfAbilitiesAttributesSkills';
  until: 'turn';
}

/**
 * The verb lose on a requirement (#2672): "subtract a skill from those requirements", one level of one skill the player
 * picks among those the attempted mission's requirements name (`requirementSubtractOptionsOf`): "When a skill is lost
 * (subtracted), only one level of that skill is lost." (Glossary › skills, p. 19). A `TimedChange` with a `subtract`
 * `requirement`, keyed to the mission card, on the attempt, which ends with it. The shape of the attempt abilities'
 * `replace` of a `dilemmaRequirementSkill` (#2400) on the mission's requirements. It waits for the player's pick.
 */
export interface LoseRequirementSkillInstruction {
  kind: 'lose';
  of: 'requirementSkill';
  from: 'attemptedMission';
  until: 'attempt';
}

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

/**
 * Which cards a destroy takes (#2329, `DestroyInstruction`):
 * - `thisCard`: the trigger's source card, an event of the core, with the cards placed on it ("At the end of your turn,
 *   destroy this event.", #2190, Sickbay);
 * - `eventsInPlay` (#2347): the events in play the player picks, in the core or placed on a mission card, each to its
 *   owner's discard pile, which in a practice game is the player's own (`destroyEventCandidates`). With no `exactly`,
 *   one event ("Destroy an event.", #2014), or none while no event is in play: "you may take that action even if it
 *   will have no effect." (Glossary › actions › Effects, p. 15). With `exactly`, exactly `count` events of `test`,
 *   picked in one stage (#2282, Azetbur Visionary Chancellor's "destroy three of your Assault and/or Maneuver events to
 *   score 10 points"); the row offers only while that many are in play.
 */
export type DestroyOf = { kind: 'thisCard' } | EventsInPlayOf;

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
 * A number an order's cost recorded (#2555, #2558): the bound of the cost of the events a destroy takes, or the count of
 * a draw (`recordedCost`). `placedCost` (#3052): the printed cost of the card a place of a card present placed.
 */
export type CostBound = 'revealed' | 'stoppedCost' | 'killedCost' | 'placedCost';

/** The number of the cost record that bounds the events a destroy takes, strictly or inclusively; none for no bound. */
export const eventsCostBoundOf = (of: EventsInPlayOf): CostBound | undefined => of.costLessThan ?? of.costAtMost;

/**
 * The test of the events in play an instruction takes (#2555): its `exactly` test, and with a bound, a cost below `bound`, or
 * with `costAtMost` (#2646) a cost equal to or less than it. Printed costs are whole numbers, so "at most n" is "below
 * n + 1".
 */
export function eventsInPlayTest(of: EventsInPlayOf, bound: number): DownloadTest[] | undefined {
  if (!eventsCostBoundOf(of)) return of.exactly?.test;
  const costBelow = of.costLessThan ? bound : bound + 1;
  return (of.exactly?.test ?? [{}]).map((t) => ({ ...t, costBelow }));
}

/**
 * The verb destroy (#2329, Play and Draw Cards › Important Game Terms, p. 9): "Destroy and Kill mean that the card comes
 * from in play." The cards of `of` to the discard pile. `thisCard` needs no pick, so a take runs it at once; with the
 * card gone already, the instruction has no effect. `eventsInPlay` waits for the player's pick (`destroyNeedsNoPick`).
 */
export interface DestroyInstruction {
  kind: 'destroy';
  of: DestroyOf;
  /** A "may" (#2873), the lead of its stage: Kira Nerys Defiant Leader's "you may destroy an event", whose Skip destroys none. */
  may?: true;
}

/**
 * The verb return (#2553), the effect's: the events in play of its selector, which the player picks, each to its
 * owner's hand, which in a practice game is the player's own. Rule of Acquisition #76's "Return a Rule to its owner's
 * hand.": `exactly` one event of the test, the order's own card among the candidates (`destroyEventCandidates`); with
 * fewer candidates than `count`, every one, so with none the instruction has no effect: "you may take that action even if it
 * will have no effect." (Glossary › actions › Effects, p. 15). The cards placed on an event go to the discard pile, as
 * a destroy's do. A cost's return is the cost step's (`CostReturnOf`). Its event is `returned`.
 *
 * `randomPresent` (#2784, Rachel Garrett Displaced Captain's "randomly return one of your personnel present to his or her
 * owner's hand"): one other unstopped personnel of the player's in the away team or crew of the ability's own card, which
 * the page rolls (`withShuffleOrders`), with no pick. "You cannot use another card's text to affect one of your stopped
 * personnel" (Glossary › stopped, p. 20). With none left the instruction has no effect.
 *
 * `eventSubject` (#2880): the personnel the trigger's use named (`CardSelector`), each still in play, to the hand, with
 * no pick: Phlox Damaged Doctor's "return that personnel to his or her owner's hand", Elim Garak Plain, Simple Tailor's
 * "take this personnel into your hand". With none in play the instruction has no effect.
 *
 * `commandedPersonnel` (#2910): one unstopped personnel the player commands that passes `test`, the player's pick, Willard
 * Decker Recommended Replacement's "return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand":
 * the played card itself may be the one. Not a "may": with a candidate the player must pick one; with none the instruction has
 * no effect. "You cannot use another card's text to affect one of your stopped personnel" (Glossary › stopped, p. 20).
 */
export interface ReturnInstruction {
  kind: 'return';
  of: ReturnOf;
}

/** The selectors of the effect's verb return (`ReturnInstruction`). */
export type ReturnOf =
  | EventsInPlayOf
  | { kind: 'randomPresent' }
  | { kind: 'eventSubject' }
  | { kind: 'commandedPersonnel'; test: DownloadTest[]; testText: string };

/**
 * "to remove a Damage card from that ship" (#2019): the player picks a Damage card (`isDamageCard`) placed on the ship
 * the subject's own card is aboard, or on the subject's card itself when it is a ship (#2188, the removal of damage at a
 * headquarters). With `from: 'yourShipsHere'` (#2188), on any of the player's ships on the ship row of the subject's
 * mission: "remove a Damage card from one of your ships here". Not a "may": with a candidate the player must pick one;
 * with none, or with the card not aboard a ship, the instruction has no effect. Rulebook v4, Other Important Rules › Damage
 * (p. 14): "When you remove a damage card, place it in its owner's discard pile. Exception: Any dilemma is returned face
 * up to the bottom of its owner's dilemma pile."
 */
export interface RemoveDamageInstruction {
  kind: 'removeDamage';
  from?: 'yourShipsHere';
  /**
   * "Remove a Damage card on that ship from the game" (#2623, Emergency Repairs): a Damage card on a ship of
   * `yourShipCandidates`, which the player picks with the card. The ship is that order's own pick.
   */
  ship?: YourShipOf;
  /** The Damage card goes out of the game (Glossary › remove from the game, p. 19), not to its owner's discard pile. */
  removeFromGame?: true;
}

/**
 * The cards a `take` takes (#2360), a selector of the verb take:
 * - `pickedFromSource`: the player picks 0 to `upTo` cards of `source` that pass `test`, then those of `orFrom` after
 *   them; one must be taken while one is there. A cost paid first, such as a discard from the top of the deck, has
 *   already put its cards in the discard pile, so they are candidates. "take a [TNG] card in your discard pile into
 *   hand" (#2197, U.S.S. Phoenix Wayward Starship), "take an Artifact or event from your discard pile into hand" (#2264,
 *   T'Pol Non-believer), "take one of your personnel from an opponent's brig or from your discard pile into hand"
 *   (#2264, #2318, Kira Nerys Impassioned Major, the bot's brig);
 * - `eachFromSource`: each card of `source` that passes `test`, with no pick: "shuffle each non-Human [SF] personnel
 *   that you own that has been removed from the game into his or her owner's deck" (#2282, Elder T'Pol Displaced
 *   Survivor, the source `removedFromGame`).
 * `testText` names the cards for the panel: "[TNG] card".
 */
export type TakeOf =
  | {
      kind: 'pickedFromSource';
      source: CardSource;
      upTo: number;
      orFrom?: CardSource;
      test: DownloadTest[];
      testText: string;
      /** Exactly `upTo`, or every candidate when fewer (#2531, Invocation of Kosst Amojan's "take two personnel"). */
      exactly?: true;
    }
  | { kind: 'eachFromSource'; source: CardSource; test: DownloadTest[]; testText: string };

/**
 * Where a take puts its cards (#2360): into the `hand`, which is not in play, so a take there is no place (Glossary ›
 * play and place, p. 18); or into the `drawDeck`, at its top, for the row's `shuffle` after it to shuffle in; or into
 * the `discardPile` (#2879), for the cards removed from the game, which the table keeps there flagged: the take clears
 * the flag, so they are back in the game. Benjamin Sisko Man of Two Worlds' "take each personnel you own that has been
 * removed from the game and place them in your discard pile".
 */
export type TakeTo = { kind: 'hand' } | { kind: 'drawDeck' } | { kind: 'discardPile' };

/**
 * The verb take (#2360, `game/take.ts`): the cards of `of` go to `to`. A card taken from the discard pile into the hand
 * goes through the show primitive, shown to all players: Glossary › discarding (p. 17), "Whenever you take a card from
 * your discard pile, you must reveal that card to all players." Its event is `taken`. The records keep the shape the
 * one-card kind `fromDiscardToDeck` wrote, `fromDiscard`.
 */
export interface TakeInstruction {
  kind: 'take';
  of: TakeOf;
  to: TakeTo;
  /** A take the player may skip (#2872, Ilia Probing Simulacrum's "you may shuffle two personnel from your discard pile"). */
  may?: true;
}

/**
 * The cards a `removeFromGame` takes (#2297), a selector of the verb remove from the game:
 * - `pickedDilemma`: "choose a dilemma with no cards on it in your core or on your mission and remove it from the game"
 *   (#2013, Borg Nanoprobes). The player picks one dilemma of the core or placed on any of their mission cards whose own
 *   `placedOn` is empty, never one under a mission. With `inCore` (#2402, Old Feelings' "a dilemma that has no cards on it in
 *   your core"), only those of the core. With `onMission` (#3053, Jane Taylor's "remove a Harbinger dilemma on a mission
 *   from the game"), only one placed on a mission card that passes its test, cards on it or not. With no such dilemma the
 *   instruction has no effect, and the player ends it (Glossary › actions › Effects, p. 15). With `pileTop` (#3090, Spock
 *   Science Officer's "examine the top four dilemmas of an opponent's dilemma pile and remove one from the game"), only
 *   one of the top `pileTop` cards of the table's dilemma pile; the others stay on top in the same order.
 * - `dilemmaPileTop`: the top `count` cards of the player's own dilemma pile, with no pick (#2284, Rayva Bureaucratic
 *   Ally's "each player removes the top two cards of his or her dilemma pile from the game"). In a bot game the dilemma
 *   pile of the table is the bot's, and no bot instruction removes from it, so the instruction removes nothing there.
 * - `revealedThisWay`: the cards the reveal of the stage's lead revealed (#2308, "the cards revealed this way", a
 *   selector of control flow), each with a copy beneath one of the player's missions of `withCopyBeneath`, by dilemma
 *   title, completed or not, with no pick: Joachim Sensible Challenger's "Remove each revealed dilemma that has a copy
 *   beneath your planet mission from the game."
 * - `thisCard`: the resolving event itself, "Remove this event from the game." (#2545, Common Purpose), as the last instruction
 *   of its resolve model, with no pick. The end of that stage (`finishResolving`) moves the event out of the resolving
 *   zone, removed from the game because its text says so (`removesItselfFromGame`), so the instruction moves nothing itself. A
 *   stage of its own lets the player confirm it after the play's choice. In an order (#2697), the interrupt the order
 *   played, which leaves the resolving zone removed from the game at once: Historical Monitor's "remove this interrupt
 *   from the game", one answer of a `chooseOne`, so no static `removeFromGame` of the row.
 * - `pickedFromSource` (#2543): 0 to `upTo` cards of `source` the player picks, Bajoran Gratitude Festival's "Remove up
 *   to four cards in your discard pile from the game". The discard pile's source leaves out the cards already removed
 *   from the game, which the table keeps there too (`sourceCardsOf`). With `atLeast` (#2657), the pick takes that many
 *   or more, Frantic Probe's "remove one or more of those dilemmas from the game" from the drawn dilemmas; with fewer
 *   cards in the source the instruction cannot run.
 * - `randomFromSource` (#2689): one card of `source` at random, with no pick, Warrior's Resolve's "Randomly select a card
 *   in your discard pile to be removed from the game". Glossary › selections (p. 19): "shuffle together all eligible cards
 *   … and let your opponent indicate a single card, at random". The page rolls it before the dispatch, as it rolls
 *   `randomFromHand`, so undo and reload remove the same card. The removed card is the stage's pick, which a `modify`'s
 *   `byPickedCost` after it reads. An empty source removes nothing (Glossary › actions › Effects, p. 15).
 * - `sourceCard` (#2457): the trigger row's own card wherever it now is, with no pick: Annexation Drone's and
 *   Pemberton's "When you lose command of this personnel, remove it from the game.", from the bot's `botCommanded`. A
 *   card gone already removes nothing. Distinct from `thisCard`, the resolving event.
 */
export type RemoveOf =
  | { kind: 'pickedDilemma'; inCore?: true; onMission?: { test: DownloadTest[]; testText: string }; pileTop?: number }
  | { kind: 'thisCard' }
  | { kind: 'sourceCard' }
  // With `orEach` (#3044), `atLeast` or each card of the source when it holds fewer: Dukat Pah-Wraith Puppet's "remove two
  // cards", an effect that does as much as it can (Glossary › actions › Effects, p. 15), where a cost must be paid in full.
  | { kind: 'pickedFromSource'; source: CardSource; upTo: number; atLeast?: number; orEach?: true }
  | { kind: 'randomFromSource'; source: CardSource }
  // Each card of `source` that passes `test`, with no pick (#2639): Cultist Attack's "removes all interrupts in his or
  // her discard pile from the game". The discard pile's source leaves out the cards removed already (`sourceCardsOf`).
  | { kind: 'eachFromSource'; source: CardSource; test: DownloadTest[]; testText: string }
  | { kind: 'dilemmaPileTop'; count: number }
  // Joachim (#2308): each revealed dilemma with a copy beneath the player's planet mission. Helen Noel Enterprise
  // Psychiatrist (#3090): each with a printed cost of `costAtLeast` or more that `requiresNoSkill`, read from its text
  // (`textRequiresSkill`), since a play has no attempt for the bot's model to read.
  | { kind: 'revealedThisWay'; withCopyBeneath: 'planet' }
  | { kind: 'revealedThisWay'; costAtLeast: number; requiresNoSkill: true }
  // The dilemma the trigger's `aboutToReturn` event names, while it is the face-up top card of the dilemma stack (#2637,
  // Ambitious Intellect's "remove that dilemma from the game"), no pick. Its Resolve ends there, as Playing by the
  // Rules' place ends it, so the return does not follow.
  | { kind: 'eventDilemma' };

/**
 * The verb remove from the game (#2297, `game/removeFromGame.ts`), of the cards of its selector (`RemoveOf`). Glossary ›
 * remove from the game (p. 19): "do not place it in any discard pile. Instead, separate it from all other cards in the
 * game." The table keeps such a card in the discard pile, flagged `removedFromGame`.
 */
export interface RemoveFromGameInstruction {
  kind: 'removeFromGame';
  of: RemoveOf;
  /**
   * "You may remove two cards in your discard pile from the game to …" (#2849, Winn Adami Uneasy Shepherd): a "may" cost
   * instruction, whose Skip leaves the instructions after it unrun, as Pemberton's "you may lose 5 points to …".
   */
  may?: true;
}

/** One option of a `chooseOne` instruction (#2018): its words, for the panel and the log, and its instructions. */
export interface ChooseOneOption {
  /** The option as the card writes it, "draw three cards". */
  text: string;
  steps: Exclude<Instruction, ChooseOneInstruction>[];
  /**
   * "if you command {Khan Noonien Singh}, you may shuffle this event into your deck. Otherwise, destroy this event." (#3072,
   * Waken Superior Sleeper): the option is offered only while this holds as the choice comes up (`chooseOnePayable`).
   */
  condition?: Condition;
  /**
   * The cost of the option (#2567), paid when it is chosen, before its instructions: "stop one of your [Fut] personnel to
   * examine …" is a cost and its effect (Glossary › actions › Costs, p. 15). The stop of one of your personnel
   * (`CostStopOf`'s `yourPersonnel`), a reveal of cards of the hand, or (#2865) the kill of the ability's own card. An
   * option is offered only while its cost is payable (`chooseOnePayable`), and a trigger row that leads with such an instruction
   * only while one option is.
   */
  cost?: OptionCost[];
}

/** The cost step an option of a `chooseOne` pays (#2567): stop one of your personnel that passes the test. */
export type StopOneCost = Extract<CostStep, { kind: 'stop' }> & { of: { kind: 'yourPersonnel' } };

/**
 * The cost steps an option of a `chooseOne` may pay: a `StopOneCost`; or (#2865) a reveal of cards of the hand and the
 * kill of the ability's own card, the two branches of Alice 471's "you may reveal three Androids from hand. If you do
 * not, kill this personnel.", one option each, so a hand that cannot pay the reveal leaves the kill alone; or (#2822) a
 * removal of a card of the discard pile from the game, Sha Ka Ree's "unless you remove a ship in your discard pile".
 */
export type OptionCost =
  | StopOneCost
  | (Extract<CostStep, { kind: 'reveal' }> & { of: { kind: 'fromHand' } })
  | (Extract<CostStep, { kind: 'kill' }> & { of: { kind: 'thisCard' } })
  | (Extract<CostStep, { kind: 'remove' }> & { of: { kind: 'fromDiscardPile' } });

/** "choose one: …" (#2018): the player picks one of `options`, and only its instructions run. */
export interface ChooseOneInstruction {
  kind: 'chooseOne';
  options: ChooseOneOption[];
  /** "you may choose one" (#2878, Leonardo da Vinci Renaissance Man): the choice has a Skip, which runs no option. */
  may?: true;
}

/**
 * The verb begin combat (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14), the effect of an order such as
 * "Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.". It runs
 * as the stages `stagesOf` gives it, each led by this instruction with its `stage`:
 * - the begin (no `stage`): the player picks a group, an away team or one ship's crew, at a mission that is not a
 *   headquarters mission ("You cannot begin combat at a headquarters mission.", p. 14), where at least `involving.count`
 *   of its unstopped personnel pass `involving.test`. "The combat involves all of your unstopped personnel there"
 *   (p. 13): every unstopped personnel of the group, fixed at the begin. The opponent's personnel are not on the table,
 *   so the player confirms they are there by going on;
 * - `result`: the opponent's total, typed or later supplied by a modelled opponent (#2242), through the one input
 *   `opponentTotal`. "The player with the higher total is the winner. If the totals are tied, there is no winner."
 *   (p. 14). The player's total is the Strength of the involved personnel, every change in effect;
 * - the stages of `ifWin`, only on a win. A part of "If you win, …" with nothing on the table to act on, such as Brutal
 *   Struggle's "randomly kill an opponent's personnel involved" (#2676), is `ifWinByHand`: on a win the result's record
 *   keeps it, and the log and the panel tell the player to do it by hand;
 * - the stages of `otherwise`, only on a loss or a tie (#2653), "If you win, … Otherwise, destroy this event.": "If the
 *   totals are tied, there is no winner." (Other Important Rules › Engagements, p. 14), so a tie runs them too;
 * - `end`: "When combat ends, all your personnel who were involved are stopped." (p. 14), on a win, a loss and a tie.
 *
 * With `engagement` it begins an engagement between ships instead (#2650, Other Important Rules › Engagements, p. 14),
 * on the same stages: "The engagement involves one of your ships (which must be staffed)", at a mission that is not a
 * headquarters mission, picked among those where `involving.test` passes the ship itself ("your [Kli] ship") or at
 * least `involving.count` of its unstopped personnel aboard ("your [Kli] Officer personnel": "You must have at least one
 * [Kli] personnel who has Treachery aboard a ship involved in the engagement."). The player's total is "the Weapons of
 * all your ships involved", the opponent's their Shields, and "When an engagement ends, all your ships and all your
 * personnel that were involved are stopped."
 */
export interface CombatInstruction {
  kind: 'combat';
  /**
   * The cards the text requires among those involved, "your Bajoran Resistance personnel", and how many. In an
   * engagement the test reads the ship and its unstopped personnel aboard.
   */
  involving: { testText: string; test: DownloadTest[]; count: number };
  /**
   * An engagement between ships (#2650), not a combat. `weapons`: the begun ship's change for the engagement only,
   * "That ship is Weapons +1", from the begin until the end. `costShip` (#2737, The Killers Are Here's "Kill your [TOS]
   * Assassin aboard your [TOS] ship to begin an engagement involving that ship"): only the ship the order's cost
   * recorded (`aboard`) may begin it. `placedShip` (#2738, Silent Strike's "place it at a non-headquarters mission … and
   * begin an engagement involving your personnel aboard that ship"): only the ship an earlier place of the same effect
   * put on a ship row (`yourShip`, its record's `shipId`); none with no ship placed.
   */
  engagement?: { weapons?: number; costShip?: true; placedShip?: true };
  /**
   * The begin's tie to the ability's own card (#3068): `atMission`, Metreon Cloud's "Begin an engagement at this
   * mission", only a group at the mission of the source mission card; `involved`, Limara'Son's "Begin combat involving
   * this personnel", only a group whose involved personnel hold the source.
   */
  source?: 'atMission' | 'involved';
  /** The instructions of "If you win, …". */
  ifWin: Exclude<Instruction, CombatInstruction | ChooseOneInstruction>[];
  /** The words of a part of "If you win, …" the player does by hand, "randomly kill an opponent's personnel involved". */
  ifWinByHand?: string;
  /** The words of a part of "Otherwise, …" the player does by hand, on a loss or a tie (#3070), "you lose the game". */
  otherwiseByHand?: string;
  /** The instructions of "Otherwise, …" after "If you win, …" (#2653): on a loss or a tie, never on a win. */
  otherwise?: Exclude<Instruction, CombatInstruction | ChooseOneInstruction>[];
  /**
   * The attribute each side totals (#2736): Strength when absent, or `'cost'`, Bar Brawl's "comparing total cost instead
   * of Strength", the printed cost of each personnel involved.
   */
  compare?: 'cost';
  /**
   * "When you are about to win, your opponent may prevent this combat and return each personnel involved to their
   * owners' hands." (#2736, Bar Brawl): `text` its words. When the player's total is higher, the result also asks whether
   * the opponent prevents it, a second input beside the opponent's total (`opponentPrevents`), so a modelled opponent
   * (#2242) can supply it later. A prevented combat has no winner and runs neither `ifWin` nor `otherwise`; each involved
   * personnel still in play returns to the hand, and the end has no one left to stop.
   */
  preventable?: { text: string };
  /** The stage the instruction leads, set by `stagesOf` only: none for the begin. */
  stage?: 'result' | 'end';
}

/**
 * The verb join (#2726): one ship of the player's joins the engagement in progress, with the personnel aboard it. "Only
 * staffed ships may join an engagement." (Other Important Rules › Engagements, p. 14) The ship is staffed, at the
 * engagement's mission, and not involved yet. It answers `engagement.begins`, before the result, so the total, the stop
 * at the end and the `inEngagement` span read it among the involved ships (`game/combat.ts`, `runJoin`). Which ship:
 * - `another`: "another one of your ships at that mission joins the engagement." (Render Assistance): the player picks;
 * - `aboard`: "if this personnel is aboard a ship, that ship may join that engagement." (Kurn Squadron Commander): the
 *   ship the trigger's card is aboard, with no input.
 */
export interface JoinInstruction {
  kind: 'join';
  ship: 'another' | 'aboard';
}

/**
 * "prevent that engagement and stop each personnel and ship involved" (#3069, Malcolm Reed Damaged Security Officer,
 * Rachel Garrett Restoring the Past): the engagement in progress of another effect, before its result, gets the result
 * `prevented`, so no totals are compared, no one wins and neither `ifWin` nor `otherwise` runs, and its end stops each
 * involved ship and personnel. "Any costs of the prevented action remain paid." (Glossary › actions › Response actions,
 * p. 15) It needs no input (`game/combat.ts`, `runPreventEngagement`).
 */
export interface PreventEngagementInstruction {
  kind: 'preventEngagement';
}

/** A card type a `cardTitle` selector of `nameCard` filters on (#2321). */
export type NameableCardType = 'dilemma' | 'event' | 'personnel';

/** What a `nameCard` instruction names (#2024). */
export type NameCardOf =
  // Any dilemma title: the bot's in a bot game, every dilemma title of the card data otherwise (`nameableDilemmaTitles`).
  | { kind: 'dilemma' }
  // Any title of the card data of one of `types`, each type in turn, or of any type when absent, by card title
  // (`nameableCardTitles`): "name a dilemma or an event" (#1789, Self-Replicating Roadblock), "name a personnel" (#2150,
  // Sendrii System), "name a card" (#2190, Sensing a Trap). Unless `types` leaves out dilemmas, the bot's dilemmas
  // come first in a bot game.
  | { kind: 'cardTitle'; types?: NameableCardType[] }
  // The card title of a personnel the player commands, stopped or not, never the brig, that passes `test` and has no
  // species of `notSpecies`, lowercased: "a unique personnel you command (except a Hologram)".
  // With `present` (#3054, Marouk Placing Orders' "one of your unique personnel present"), only one of the away team or
  // crew of the card that names it, that card too.
  | { kind: 'commandedPersonnel'; test: DownloadTest[]; notSpecies?: string[]; text: string; present?: true }
  // The card title of a dilemma beneath one of the player's missions (#2920, `dilemmasBeneathMissionsTitles`): "name a
  // dilemma that is beneath one of your missions" (Two of Two Adaptation Drone). "Each dilemma beneath a mission is an
  // overcome dilemma." (Glossary › dilemmas, p. 17) Every mission of the solo table is the player's.
  | { kind: 'beneathYourMissions' }
  // A region (#2954, `nameableRegions`), the name of a "Region: X" keyword of the card data in its printed case: Wixiban
  // Old Friend's "When you play this personnel, name a region."
  | { kind: 'region' };

/**
 * A recorded name (#2024): "Name a dilemma." The player names a card by its card title alone, "When you name a card,
 * you do so by card title only, not subtitle." (Glossary › naming cards, p. 18), and the name is kept on the order's
 * card (`CardInstance.named`), as a `chooseValue` of a skill keeps its skill: any move of the card clears it, and a second use
 * replaces it, "This effect lasts until this order is executed again."
 */
export interface NameCardInstruction {
  kind: 'nameCard';
  of: NameCardOf;
  /**
   * The name lasts until the end of this turn (#2920): kept with the turn it was named in (`CardInstance.namedTurn`), as
   * a `nameDilemma` cost choice's (#2141), so a move inside play keeps it and `namedFacedThisTurn` reads it. "This effect
   * lasts until the end of this turn." (Two of Two Adaptation Drone) With `inPlay` (#2954), the name lasts while the card
   * stays in play (`CardInstance.namedInPlay`): a move between two places in play keeps it, and a move out of play clears
   * it. Wixiban Old Friend's region, which his later attempts read.
   */
  until?: 'turn' | 'inPlay';
}

/**
 * Krim Thoughtful Tactician (#2026): "name a dilemma. Choose an opponent to take each copy of that dilemma from his or
 * her dilemma pile, place them beneath your completed mission, then shuffle and replace his or her dilemma pile face
 * down." The opponent is the bot, whose pile is the table's dilemma pile (an order with `needsOpponentDilemmaPile`).
 * "When you name a card, you do so by card title only, not subtitle" (Glossary › naming cards, p. 18). With more than
 * one completed mission the player picks the one; with none the copies stay, and the pile is still shuffled: "you may
 * take that action even if it will have no effect" (Glossary › actions › Effects, p. 15). It stays one instruction (#2332):
 * the name, the take and the shuffle are one stage and one `takeDilemmas` record, which a save replays.
 */
export interface TakeNamedDilemmasInstruction {
  kind: 'takeNamedDilemmas';
  /**
   * "Choose an opponent to take a copy of that dilemma from his or her dilemma pile and remove it from the game. That
   * opponent shuffles and replaces his or her dilemma pile face down." (#2513, Ohhhh! Nothing Happened!): the first copy
   * found in the bot's dilemma pile, the player cannot see the pile, removed from the game (Glossary › remove from the
   * game, p. 19) in place of beneath a completed mission. With no copy nothing is removed, and the pile is still
   * shuffled. It runs in an order or in a trigger's use.
   */
  removeOne?: true;
  /**
   * "Choose an opponent to reveal all copies of that dilemma from his or her dilemma pile. You may remove a copy of that
   * dilemma from the game (or lose 5 points to remove each copy of that dilemma from the game). That opponent shuffles
   * and replaces his or her dilemma pile." (#2620, My Patience Has Limits): every copy in the bot's pile revealed, then
   * the player's choice, none, one copy, or each copy for `losePoints` more points, lost once for every copy. Each copy
   * removed goes out of the game (Glossary › remove from the game, p. 19), and the pile is shuffled. The choice of each
   * copy is refused at a score of 0: "If the cost … requires the player to lose points and that player does not have any
   * points, … that action cannot be taken." (Glossary › lose points, p. 17)
   */
  removeChosen?: { losePoints: number };
}

/** A change of the dilemma draw of the attempt in progress (#2099), `n` signed. */
export interface ChangeDrawInstruction {
  kind: 'changeDraw';
  n: number;
  /**
   * "subtract up to three dilemmas from the number of dilemmas you may draw" (#2152, #2333): the player picks k from 0
   * to -`n`, capped at the attempt's draw (`drawToSpendCount`), and the draw loses k. A stage lead, not automatic.
   */
  upTo?: true;
}

/**
 * A change of the dilemma spend of the attempt in progress (#2099), `n` signed. A "may" one (#2152) is a stage of its
 * own, and with `ifCommands` it applies only while the player commands a personnel that passes the test, stopped or
 * not, never the brig: Temporal Delineation's "If you command a [Fut] or [Pa] personnel, you may also spend one extra
 * in total cost on dilemmas." The panel derives its prompt from `n` (#2660).
 */
export interface ChangeSpendInstruction {
  kind: 'changeSpend';
  n: number;
  may?: true;
  ifCommands?: DownloadTest[];
  /**
   * "and add that same number to the total cost you may spend on dilemmas" (#2152, #2333): the spend changes by `n` for
   * each dilemma the draw lost earlier in the stage, so it gains only what the draw lost.
   */
  perDrawLost?: true;
}

/**
 * "search your dilemma pile, choose a dilemma, and place it aside. Then shuffle and replace your dilemma pile and place
 * that dilemma on top of your dilemma pile." (#2152, Not Easily Avoided): the player picks one dilemma of the dilemma
 * pile; the rest are shuffled in the order the action carries, and the chosen one goes on top. With an empty pile the
 * instruction takes no pick and has no effect.
 */
export interface SearchDilemmaPileInstruction {
  kind: 'searchDilemmaPile';
  /**
   * Only a dilemma that costs no more than a number read from the instructions before it (#2664, Machinations' "choose a dilemma
   * that costs no more than the number of dilemmas you removed"): `removedDilemmas`, the drawn dilemmas an earlier stage
   * of the effect removed from the game. With no dilemma that qualifies the pile is shown, none is picked, and it is still
   * shuffled ("perform as much as you can", Glossary › actions › Effects, p. 15).
   */
  costAtMost?: 'removedDilemmas' | number;
  /**
   * Only a dilemma that costs at least this (#2911, Ajur Temporal Thief's "a dilemma that costs 3 or more"); a fixed
   * `costAtMost` is Boratus Temporal Thief's "3 or less". With none that qualifies the pile is still shuffled, as above.
   */
  costAtLeast?: number;
  /**
   * A search the player may skip (#2911, the Temporal Thieves' "you may search your dilemma pile"): its Skip searches
   * nothing and shuffles nothing.
   */
  may?: true;
  /**
   * Where the chosen dilemma goes: the top of the dilemma pile when absent, or with `dilemmaStackTop` (#2664) the front of
   * the dilemma stack, "Place the chosen dilemma on the top of your dilemma stack.".
   */
  to?: 'dilemmaStackTop';
}

/**
 * A source of cards (#2318), read when the stage runs (`sourceCardsOf`, `game/select.ts`):
 * - `botBrig`: the player's cards in the opponent's brig, the bot's brig (`botBrig`) of a bot game, the longest held
 *   first. It holds only the player's own cards. A game by hand has no opponent's brig, so none.
 * - `discardPile` (#2359): the cards of the player's discard pile, never one removed from the game, which the table
 *   keeps there too (`discardPileCards`).
 * - `removedFromGame` (#2360): the cards of the player removed from the game, which the table keeps in the discard pile,
 *   flagged. A game by hand holds only the player's own cards, so they are the cards "that you own".
 * Kira Nerys Impassioned Major's take into hand (`TakeOf`'s `orFrom`) and Akritirian Detention Facility's place read the
 * bot's brig; Three of Nine Tactician Drone's and Duranja's place (`pickedFromSource`) and U.S.S. Phoenix's take the
 * discard pile; Elder T'Pol's take the cards removed from the game.
 * - `eventsInPlay` (#2403): the events in play, those of the core first and then those placed on each mission card
 *   (`destroyEventCandidates`), the cards a destroy of an event picks too. Lustful Distraction's "Choose an event. The
 *   owner of that event shuffles it into his or her deck."; a game by hand holds only the player's own events.
 * - `beneathMission` (#2600): the player's own cards beneath the player's missions of the card title `title`
 *   (`beneathMissionCards`), never a dilemma of the bot's. Surprise Audit's "take a [Fer] personnel from beneath your
 *   {Ferenginar} and place him or her aboard that ship"; the place's `test` picks the personnel among them.
 * - `commandedPersonnel` (#2619): the personnel the player commands, stopped ones too (`commandedCardsOf`), as the
 *   cost's `commandedNotOwned` reads them: "When your card is stopped, you do not "lose command" of that card"
 *   (Glossary › stopped, p. 19). Symbol of Devotion's "then place the Kai, Prylar, or Vedek you command on the bottom of
 *   your deck", a `pickedFromSource` with a test and `exactly`.
 * - `drawnDilemmas` (#2657): the dilemmas drawn for the attempt in progress, the cards of the dilemma hand while a solo
 *   attempt is in its choice, "those dilemmas" of a "When you have drawn dilemmas" row (step 2.c). None in a bot game,
 *   whose draw is the bot's, and none once the choice is over. Second Breakfast's return and Frantic Probe's removal.
 */
export type CardSource =
  | { kind: 'botBrig' }
  | { kind: 'discardPile' }
  | { kind: 'removedFromGame' }
  | { kind: 'eventsInPlay' }
  | { kind: 'drawnDilemmas' }
  // The player's own brig (#2637), the captives the table reads as the player's, as Face Off and Torture do.
  | { kind: 'brig' }
  | { kind: 'beneathMission'; title: string }
  // The cards beneath each of the player's missions (#2912), in slot order, a test picking the dilemmas: Sarek Logical
  // Being's "a Consume or Persistent dilemma he or she owns from beneath a mission". On the solo table each of them came
  // from the table's one dilemma pile (the bot's in a bot game), which "his or her dilemma pile" reads. With `here`
  // (#3061), only those beneath the mission the ability's own card is at, in an away team, a ship row or a crew: Solace
  // Bio-Matter Collector's "a dilemma beneath this mission".
  | { kind: 'beneathYourMissions'; here?: true }
  | { kind: 'commandedPersonnel' }
  // The cards "here" of a mission's "When you complete this mission" (#2822): those of the away team and the crews at the
  // mission the player completed last, stopped ones too. With `aboardCompletingShip`, only the crew and the equipment of
  // "the completing ship", the one the involved personnel are aboard; at a planet mission there is none.
  | { kind: 'atCompletedMission'; aboardCompletingShip?: true }
  // The player's core (#2856), the events and the dilemmas there: Northwest Passage's "each dilemma in your core".
  | { kind: 'core' }
  // The cards placed on the player's events of the core that pass `test` (#3053), as the cost's place of `onYourEvents`
  // reads them: Susan Khouri Humane Caregiver's "a non-dilemma card on your {Humanity's Worst Enemy}". `text` names the
  // events, "your {Humanity's Worst Enemy}".
  | { kind: 'onYourEvents'; test: DownloadTest[]; text: string };

/** The words of a source, for a panel: "the opponent's brig". */
export const cardSourceText = (source: CardSource): string => {
  switch (source.kind) {
    case 'botBrig':
      return "the opponent's brig";
    case 'brig':
      return 'your brig';
    case 'atCompletedMission':
      return source.aboardCompletingShip ? 'the completing ship' : 'the completed mission';
    case 'discardPile':
      return 'your discard pile';
    case 'removedFromGame':
      return 'the cards removed from the game';
    case 'eventsInPlay':
      return 'play';
    case 'beneathMission':
      return `beneath your ${source.title}`;
    case 'beneathYourMissions':
      return source.here ? 'beneath this mission' : 'beneath your missions';
    case 'commandedPersonnel':
      return 'the personnel you command';
    case 'drawnDilemmas':
      return 'the dilemmas you drew';
    case 'core':
      return 'your core';
    case 'onYourEvents':
      return source.text;
  }
};

/**
 * The cards a place takes (#2316, `PlaceInstruction`), read when the stage runs:
 * - `thisCard`: the trigger's own card, while it is in the core (Oo-mox's "place this event"); to `drawDeck` (#2697), the
 *   interrupt the order played, out of the resolving zone or from the discard pile, which the `shuffle` after it
 *   shuffles: Historical Monitor's "shuffle this interrupt into your deck";
 * - `overcomeDilemma`: the dilemma the trigger's `stopped`, `killed` or `brigged` event names, while it is beneath a
 *   mission: "Each dilemma beneath a mission is an overcome dilemma" (Glossary › dilemma). A dilemma anywhere else is not
 *   one and stays (Shran In Archer's Debt's "take your overcome dilemma"). For a place beneath a mission (#2491), the
 *   dilemma the trigger's `aboutToReturn` event names, while it is the face-up top card of the dilemma stack: the place
 *   overcomes it, "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary › dilemmas,
 *   p. 17), Playing by the Rules' "place that dilemma beneath their non-headquarters mission instead";
 * - `drawDeckTop` (#2317): the top `count` cards of the draw deck, top first. No pick; a short draw deck places what it
 *   holds ("place the top card of your deck on this event", Rule of Acquisition #102, Learning Curve);
 * - `unchosenDilemmas` (#2317): the player picks 0 to `upTo` (`'any'`: all) of the unchosen dilemmas of the trigger's
 *   `dilemmasChosen` event that are still on the dilemma pile, where 2.d put them, the selector `unchosenDilemmas` of the
 *   verb examine. The ids come from the event, never the bottom of the pile, so a second response that took one leaves
 *   the rest as they were. With `dilemmaTypes`, only a dilemma of one of those types, a dual dilemma being both. "you
 *   may place one unused planet dilemma or space dilemma on this event instead of beneath your dilemma pile" (#2177,
 *   Storage Compartment), "you may place any unchosen dilemmas face down on this event" (Heightened Perception). A
 *   placed card is always face up on this table (#809), so "face down" is not modelled: in a solo game the player chose
 *   the dilemmas and knows them;
 * - `fromSource`: the cards of `source` that come first, one for each card of the selector `onePer` (#2318, Akritirian
 *   Detention Facility's "for each personnel that used a skill to complete this mission, take one of your personnel
 *   from your opponent's brig"), or with `perPick` one for each card the discard of the stage's lead took (#2548, Rescue
 *   Captives' "Discard any number of cards from hand to take an equal number of your personnel from your opponents'
 *   brigs"). An empty source places none;
 * - `revealedThisWay` (#2548): the cards the reveal of the stage's lead revealed, "the cards revealed this way", with
 *   `couldBeFacedThere` only the dilemmas that could be faced at the mission they go beneath: at a planet mission a
 *   planet or dual dilemma, at a space mission a space or dual dilemma ("*Dual* dilemmas may be used at planet
 *   missions or space missions", Types of Cards › Dilemma, p. 6). Field Studies' "Place face up beneath that mission
 *   any dilemmas that could be faced there."; Lauren Seductress and Malcolm Reed Weapons Expert place a revealed dilemma
 *   beneath a mission too. The rest stay where they were;
 * - `costShip` (#2347): the ship the order's card was aboard when its `returnThisToHand` cost was paid (#2021, "return
 *   him to his owner's hand to place that ship at your mission"), with its crew and the cards on it. None when the card
 *   was aboard no ship;
 * - `fromHand` (#2354): the cards of the hand the player picks, `count` of them or the whole hand when it holds fewer,
 *   in the order picked (Optimism's "Place a card from hand on the bottom of your deck"). A cost's place of the hand
 *   (`CostPlaceOf`) shares it.
 * - `pickedFromSource` (#2359): the player picks 0 to `upTo` cards of `source`, then of `orFrom` after them: "take up to
 *   four cards from your discard pile and shuffle them into your deck" (#2015, Three of Nine Tactician Drone), "take a
 *   card from your discard pile and place it on top of your deck" (#2190, Duranja).
 */
export type PlaceOf =
  | { kind: 'thisCard' }
  // The cards the stage's `setAsideFromHand` draw set aside (#2569), in the player's order: "then put the cards you set
  // aside on top of your deck in any order", the first picked on top.
  | { kind: 'setAside' }
  | { kind: 'overcomeDilemma' }
  | { kind: 'drawDeckTop'; count: number }
  // The top `count` cards of the table's dilemma pile, top first, with no pick (#2644, A British Tar's "place the top two
  // cards of the opponent on your left's dilemma pile"): the bot's pile on the solo table and in a bot game (#2361). A
  // short pile places what it holds. To a `BeneathPickedMissionTo` (#2734, Ja'chuq), the player picks the mission.
  | { kind: 'dilemmaPileTop'; count: number }
  | UnchosenDilemmasOf
  | FromSourceOf
  | { kind: 'costShip' }
  | YourShipOf
  | RevealedThisWayOf
  | HandPick
  | PickedFromSourceOf
  | SelectedOf
  | PlacedShipCrewOf
  | AtOneMissionOf;

/**
 * "any number of your Jem'Hadar and equipment at a mission" (#2623, Invasive Transporters, Dimensional Shifting,
 * `PlaceOf`): the player picks one mission, a ship of the player's there (`aboardShipThere`), and any number of the cards
 * at that mission, in its away team or aboard another ship there, that pass `test`. A place is no move and no play
 * (Glossary › play and place, p. 18), so it uses no Range and pays no cost.
 */
export interface AtOneMissionOf {
  kind: 'atOneMission';
  test: DownloadTest[];
  /** Its words for the panel: "your Jem'Hadar and equipment". */
  text: string;
  /**
   * "at this mission" (#3056, Robin Lefler Mission Specialist): only the mission the order's own card is at, in its away
   * team or aboard a ship there; with the card at no mission, none.
   */
  here?: true;
  /** "your stopped personnel" (#3056, Robin Lefler Mission Specialist): only the cards that are stopped. */
  stopped?: true;
}

/**
 * "place one of your personnel aboard that ship aboard the ship attempting the mission" (#2674, Warp Speed Transfer,
 * `PlaceOf`): one unstopped personnel the player picks from the crew of the ship an earlier place of the same effect put
 * on a ship row (`yourShip`), the ship its record names. With no ship placed, or no unstopped personnel aboard it, the
 * place has no effect.
 */
export interface PlacedShipCrewOf {
  kind: 'placedShipCrew';
}

/**
 * Each card a selector names (#2696, `PlaceOf`), read when the stage runs, with no pick: Holding Cell's "each player
 * places each copy of that personnel they command on this event", the selector `namedPersonnel`; Genesis Planet's "each
 * personnel and equipment on this planet" (#2857), the selector `awayTeamHere`. `text` names the cards for the panel.
 * Into the draw deck (#2880), the selector `eventSubject`: Katherine Pulaski Chief Medical Officer's "shuffle each of
 * those personnel into your deck", with the row's `shuffle` after it.
 */
export interface SelectedOf {
  kind: 'selected';
  of: CardSelector;
  text?: string;
}

/**
 * "your ship with your Engineer aboard" (#2559, Exceed Engine Output, `PlaceOf`): a ship of the player's, at a mission,
 * with a personnel of its crew that passes `crewTest`, which the player picks with the mission it goes to. A `modify`
 * (#2624) picks it too: with `test` only a ship that passes it, Opportunity Seized's "your [Fer] ship"; with
 * `commanderAboard` only a ship whose crew holds its Commander, Full Throttle's "your ship with its corresponding
 * Commander aboard". With `atMissionTitled` (#2612) only a ship on the ship row of a mission of one of those card titles,
 * lower case, Transwarp Conduit's "your ship at {Grid 986} or {Unicomplex}": "When you name a card, you do so by card
 * title only" (Glossary › naming cards, p. 18). With `notAtAttemptedMission` (#2674) only a ship at a mission other
 * than the one an attempt in progress is at, Warp Speed Transfer's "from a different mission"; with no attempt, none.
 * With none of them, any ship of the player's.
 */
export interface YourShipOf {
  kind: 'yourShip';
  crewTest?: DownloadTest[];
  test?: DownloadTest[];
  commanderAboard?: true;
  atMissionTitled?: string[];
  notAtAttemptedMission?: true;
  /**
   * "one of your stopped ships (or your ship that is not staffed)" (#2623, Enduring Love): a stopped ship, or one whose
   * crew holds no personnel. "Staffed" reads as `staffedShipAtThisMission` reads it; the staffing icons are not checked.
   */
  stoppedOrUnstaffed?: true;
  /** Only a ship at a mission of this type (#2623, Enduring Love's "at a space mission"). */
  atMissionType?: 'planet' | 'space';
  /** Only a ship at a mission of this printed span or more (#2623, Emergency Repairs' "a mission with span 4 or more"). */
  atMissionMinSpan?: number;
  /**
   * Only a staffed ship (`isStaffed`, #2738, Silent Strike's "your staffed ship") placed on a core card of this card
   * title, lower case, never one on a ship row: "Take your staffed ship off Engage Cloak". "When you name a card, you do
   * so by card title only" (Glossary › naming cards, p. 18).
   */
  onCoreCardTitled?: string;
  text: string;
}

/** The first cards of a source a place takes (#2318, #2548, `PlaceOf`): one for each card of `onePer`, or each pick. */
export type FromSourceOf =
  | { kind: 'fromSource'; source: CardSource; onePer: CardSelector; perPick?: never }
  | { kind: 'fromSource'; source: CardSource; perPick: true; onePer?: never };

/**
 * The cards revealed this way a place takes (#2548, `PlaceOf`): with `couldBeFacedThere`, only those that could be faced
 * at the mission. An attempt ability's place (#2665, `AttemptPlaceStep`) takes the cards its cost's reveal picked from
 * the hand, all of them: Discreet Inquiry's "Place the revealed personnel on top of your deck".
 */
export interface RevealedThisWayOf {
  kind: 'revealedThisWay';
  couldBeFacedThere?: true;
  /**
   * Only a revealed card that passes this test (#3090), to the top of the draw deck: Benjamin Finney Bitter Records
   * Officer's "places each revealed personnel with that skill on top of his or her owner's deck". With `namedSkill`, each
   * test with the skill the played card named (`withNamedSkill`); none named, none passes.
   */
  test?: DownloadTest[];
  namedSkill?: true;
  /**
   * Only a dilemma of this printed cost or less (#2841, Malcolm Reed Weapons Expert's "If that dilemma costs 3 or less,
   * place it face up beneath your non-[HQ] mission"); one that costs more stays where it was.
   */
  maxCost?: number;
}

/** N cards of the hand that pass `test`, never the ability's own card, "a [Car] ship", "two cards" (#2340, #2354). */
export interface HandPick {
  kind: 'fromHand';
  count: number;
  test?: DownloadTest[];
  text: string;
  /** "May place a personnel from hand" (#2547): 0 to `count`, the player's pick; absent: exactly `count`. */
  upTo?: true;
  /**
   * "then place the same number of cards from hand on the bottom of your deck" (#2916, Jadzia Dax Soldier of Fortune): as
   * many cards as the effect's draws drew in its earlier stages, read from their records; `count` is not read. A place instruction's
   * only, never a cost's.
   */
  perDrawn?: true;
  /**
   * An attempt ability's cost (#2399): only a card that shares no species with the personnel the use changes, Infinite
   * Combinations' "discard a personnel of a different species from hand". Read where the target is known. Of a trigger's
   * prevent (#2864), the target is the personnel the use is for (`costAnchoredOnSubject`).
   */
  notSpeciesOfTarget?: true;
  /**
   * An attempt ability's cost (#2563): only a ship of the same class as the ship the personnel the use changes is
   * aboard, Helping Hand's "discard a ship that is the same class as the ship he or she is aboard from hand" (the `Class`
   * column). Read where the target is known; a target aboard no ship takes no card.
   */
  sameClassAsTargetShip?: true;
  /**
   * "a card from hand that has the same title as a unique card you command" (#2553, Optimism): only a card of the card
   * title of a unique card the player commands (`commandedCardsOf`), read when the cost is offered and paid. "When you
   * name a card, you do so by card title only" (Glossary › naming cards, p. 18).
   */
  sameTitleAsCommandedUnique?: true;
}

/** The cards of a source a place picks (#2359, `PlaceOf`): 0 to `upTo`, those of `orFrom` after `source`'s. */
export interface PickedFromSourceOf {
  kind: 'pickedFromSource';
  source: CardSource;
  upTo: number;
  orFrom?: CardSource;
  /** Only the cards that pass it (#2401), by their printed cards, "a [Baj] personnel"; absent: any. */
  test?: DownloadTest[];
  /** Its words for the panel: "a [Baj] personnel you do not command". */
  testText?: string;
  /** Exactly `upTo`, or each candidate when fewer (#2619): "place the Kai, Prylar, or Vedek you command", no "may". */
  exactly?: true;
  /**
   * "You do not command" (#2401): never a card of the card title of a personnel the player commands on the table, so
   * the place gives no second copy of a unique personnel ("When you name a card, you do so by card title only",
   * Glossary › naming cards, p. 18).
   */
  notCommanded?: true;
  /**
   * "Any other card" (#2910, Ocett Dogged Rival's "you may discard the top card of your deck to place any other card from
   * your discard pile on top of your deck"): never a card the effect's cost discarded (the `ids` of its `discard` record).
   */
  otherThanCostDiscarded?: true;
  /**
   * As many cards of the pick must pass this test as do not (#2620, Lasting Peace's "an equal number of [Baj] personnel
   * and non-[Baj] personnel"), with none of each allowed. With `upTo` of `Infinity` the count is the player's.
   */
  equallyOf?: DownloadTest[];
}

/** Whether a pick keeps the balance of `equallyOf` (#2620): as many of its cards pass the test as do not. */
export const equallySplit = (of: Pick<PickedFromSourceOf, 'equallyOf'>, cards: readonly { card?: DownloadedCard | null }[]): boolean =>
  !of.equallyOf || cards.filter((c) => downloadTakes({ test: of.equallyOf! }, c.card)).length * 2 === cards.length;

/** The unchosen dilemmas a place picks (#2177, #2317, `PlaceOf`). */
export interface UnchosenDilemmasOf {
  kind: 'unchosenDilemmas';
  upTo: number | 'any';
  dilemmaTypes?: ('planet' | 'space')[];
  /** The words of the dilemmas, for the panel: "unused planet dilemma or space dilemma". */
  testText: string;
}

/**
 * Where a place puts its cards (#2316, `PlaceInstruction`):
 * - `beneathMission`: beneath the first mission of the player's whose card title is `title` ("When you name a card, you
 *   do so by card title only", Glossary › naming cards, p. 18), as a card under a mission. The title is the row's.
 *   With no title (#2491, `BeneathPickedMissionTo`), beneath the mission the player picks;
 * - `dilemmaPileBottom`: the bottom of the table's dilemma pile, face up, as a `move` to the bottom lands. The table
 *   holds one dilemma pile, the bot's in a bot game; no ruling of `docs/rulebook/` says whose pile "your dilemma pile"
 *   is for an opponent's dilemma, and the rulebook sends other dilemmas "face up on the bottom of [their owner's]
 *   dilemma pile";
 * - `onThis` (#2317): on the trigger's own card, while it is in the core (`placedOn`). An order's place of `fromHand`
 *   (#2516, Watch Dog's "Place an interrupt from hand on this event") puts the picked cards on the order's card;
 * - `aboardShipHere`: aboard the player's ship at the mission whose card is the trigger's source (#2318, Akritirian
 *   Detention Facility's "place him or her aboard your ship here"): the first ship there that a card of `prefer` is
 *   aboard, else the first ship there. With no ship there the place has no effect;
 * - `drawDeckTop` (#2320): on top of the draw deck, with no shuffle (#2359, Duranja), the hand's cards too (#2909, William
 *   Gardner);
 * - `joinsAttempt` (#2401): into the attempting group of the attempt in progress, the away team at a planet mission or
 *   the crew of the attempting ship, so the card "joins the mission attempt" (Accession; Warp Speed Transfer and Lending
 *   a Hand need it too). With no attempt the place has no effect;
 * - `drawDeckBottom` (#2354): on the bottom of the draw deck, one card after another, the last at the very bottom;
 * - `drawDeck` (#2359): into the draw deck, at its top, for the row's `shuffle` after it to shuffle in (Three of Nine
 *   Tactician Drone);
 * - `discardPile` (#2320): in the discard pile;
 * - `core` (#2320): in the core;
 * - `presentWithThis` (#2320): into the away team or crew of the trigger's own card;
 * - `aboardShip` (#2320): aboard one of the player's ships of an affiliation, which the player picks. `text` names it;
 * - `aboardThis` (#2320): aboard the played ship; a place of `fromHand` (#2909, U.S.S. Voyager Home Away From Home) too;
 * - `shipRow` (#2021, #2347): the ship row of a mission the player picks, never the one the ship is at. With `at`, only
 *   a mission with that quadrant letter and of that type: Harry Kim's "one of those missions", his four [DQ] space
 *   missions. `atText` names the missions for the panel: "your mission", "one of those missions". A placement is not a
 *   move, so it uses no Range: even a text that says "move" a ship "neither requires adequate range remaining nor does
 *   it use up a portion of the ship's remaining range" (Execute Orders › Move a Ship, p. 10). With no mission to go to,
 *   the place has no effect and the player ends it (Glossary › actions › Effects, p. 15).
 * The verb place takes the first four, `drawDeckBottom`, `shipRow`, and `drawDeck` and `drawDeckTop` from the discard pile (#2359); a download (`DownloadTo`) takes the rest, and `onThis`.
 */
export type PlaceTo =
  | { kind: 'beneathMission'; title: string }
  | BeneathPickedMissionTo
  | { kind: 'dilemmaPileBottom' }
  | { kind: 'onThis' }
  | { kind: 'drawDeckTop' }
  | { kind: 'joinsAttempt' }
  | { kind: 'drawDeckBottom' }
  | { kind: 'drawDeck' }
  | { kind: 'discardPile' }
  | { kind: 'core' }
  | { kind: 'presentWithThis' }
  | AboardShipTo
  | { kind: 'aboardThis' }
  | { kind: 'aboardShipHere'; prefer: CardSelector }
  // Beneath the mission of the trigger's event (#2644), "that mission", as the use recorded it (`eventMission`): A British
  // Tar's mission whose attempt failed, after that attempt ended. With no such mission the place has no effect.
  | { kind: 'beneathEventMission' }
  | ShipRowTo
  | HeadquartersTo
  // "then place this event on that ship" (#2559, Exceed Engine Output): the ship the place before it in the stage placed,
  // its `placedOn`; with no ship placed, the card stays where it is.
  | { kind: 'onPlacedShip' }
  // "aboard a ship at the same mission" (#2623, `AtOneMissionOf`): the crew of the ship the player picks at the mission
  // of the picked cards. With `orDown`, the verb beam (#3056, Robin Lefler Mission Specialist's "beam any number of
  // your stopped personnel at this mission"): aboard a ship there, from the away team or another ship, or down from the
  // ships to the mission when it is a planet or headquarters mission: "Beaming cannot be used to move from one mission
  // to another mission." (2. Execute Orders › Order – Beam Personnel, p. 10).
  | { kind: 'aboardShipThere'; orDown?: true };

/**
 * A place aboard one of the player's ships (#2320, `PlaceTo`): a download's, of an `affiliation`, which the player picks;
 * or (#2605) a place of the hand's, of the card title `titled`, any subtitle, Forcing Their Way's "aboard your {U.S.S.
 * Equinox}": the first such ship, with no pick ("When you name a card, you do so by card title only", Glossary › naming
 * cards, p. 18); or (#2910) of a ship of the `keyword`, Juel Ducane Above Reproach's "aboard your Temporal ship", the first
 * such ship too. With no such ship the place has no effect. `text` names the ship.
 */
export type AboardShipTo = { kind: 'aboardShip'; text: string } & (
  | { affiliation: string; titled?: never; keyword?: never }
  | { titled: string; affiliation?: never; keyword?: never }
  | { keyword: string; affiliation?: never; titled?: never }
);

/**
 * A place "on your headquarters mission" (#2547, `PlaceTo`): into the away team of a headquarters mission the player
 * commands, or aboard a ship a replacement row allows (Finding Our Way), the destinations of
 * `headquartersDestinationsOf` (`game/place.ts`). With `whereCouldBePlayed`, only a headquarters where the card could be
 * played, Common Ground's "place a personnel from hand on a headquarters mission where that personnel could be played".
 * The player picks among the destinations, the first by default; with none, the place has no effect (Glossary ›
 * actions › Effects, p. 15). A place is no play: "When you "place" a card somewhere in play … you have not "played" that
 * card" (Glossary › play and place, p. 18), so no cost is paid. With `titled` (#2878), only a headquarters mission of that
 * card title, any subtitle, Charles Whatley's "place them on your [HQ] {Mouth of the Wormhole}": "When you name a card,
 * you do so by card title only" (Glossary › naming cards, p. 18). A ship a replacement row allows stays a destination:
 * Finding Our Way's "When a card instructs you to place a personnel on your headquarters mission" covers a titled one.
 */
export interface HeadquartersTo {
  kind: 'headquarters';
  whereCouldBePlayed?: true;
  titled?: string;
  /**
   * With `titled` (#2958), a mission of that card title of any type, not a headquarters alone: Tajor's "place him on your
   * {Cardassia Prime}", a title that names a planet mission too. Not a place on a headquarters mission, so no
   * replacement row's ship is a destination.
   */
  anyType?: true;
}

/**
 * A place beneath a mission the player picks (#2491, `PlaceTo` `beneathMission` with no title): with `notHeadquarters`
 * never a headquarters mission, and the attempted mission the pick's default. `atText` names the missions for the
 * panel: "your non-headquarters mission". With no mission to go to, the place has no effect.
 */
export interface BeneathPickedMissionTo {
  kind: 'beneathMission';
  atText: string;
  notHeadquarters?: true;
  /** Only a mission of this type (#2548, Field Studies' "your space mission"); absent: any. */
  missionType?: 'planet' | 'space';
  /**
   * Only the attempted mission (#2621, Analyze's and Essential Regrets' "overcome that dilemma"), with no pick: "4.
   * Overcoming Dilemmas" puts an overcome dilemma beneath the attempted mission (Glossary › attempting missions, p. 16).
   */
  attempted?: true;
  /**
   * Only a mission worth this many points or more (#2841, Leeta Union Member's "your mission that is worth 40 or more
   * points"), as `PerMissionTest.minPoints` reads them: the points of the view, a change to them included.
   */
  minPoints?: number;
  /**
   * "beneath this mission" of a card at a mission (#2841, Assimilated Transport): only the mission the ability's own card
   * is at, with no pick; none when it is at none.
   */
  here?: true;
}

/** Whether a place beneath a mission is a pick of the player's (#2491), not the mission of a card title. */
export const beneathPickedMission = (to: PlaceTo): to is BeneathPickedMissionTo => to.kind === 'beneathMission' && !('title' in to);

/**
 * The ship row of a mission a place picks (#2021, #2347, `PlaceTo`). With `attempted` (#2674, Warp Speed Transfer's
 * "move your staffed ship to that mission"), only the mission of the attempt in progress, with no pick; with no attempt,
 * none, so the place has no effect.
 */
export interface ShipRowTo {
  kind: 'shipRow';
  atText: string;
  // `headquarters` (#2623): Enduring Love's "placed at your [HQ] mission"; a mission whose card lets a ship placed "at
  // your [H] mission" be placed there instead (#2863, Caretaker's Array, `headquartersPlacementMissionsOf`) is one too.
  at?: { quadrant?: string; missionType?: 'space' | 'planet' | 'headquarters' };
  attempted?: true;
  /** Never a headquarters mission (#2738, Silent Strike's "a non-headquarters mission"). */
  notHeadquarters?: true;
  /**
   * "place it here" (#2823, Sector 21396 Commandeer Prototype): the ship row of the mission whose card is the trigger's
   * own, with no pick. A download reads it (`placeDownloaded`), and its record keeps the ship's id (`shipId`). A place
   * of a ship the player picks from a source (#3056, Joaquin Superhuman Lieutenant's "take a ship from your discard pile
   * and place it at this mission") reads it as the mission the order's own card is at.
   */
  here?: true;
}

/**
 * The verb place (#2316, Glossary › play and place, p. 18): the cards of `of` go to `to` through the interpreter's move
 * primitive (`game/place.ts`). "When you "place" a card somewhere in play … you have not "played" that card", so a place
 * is its own event, `placed`, and never `played`. With no card, or no destination, it has no effect (Glossary › actions
 * › Effects, p. 15). "place this event beneath your Ferenginar" (#2190, Oo-mox); "take your overcome dilemma and place
 * it on the bottom of your dilemma pile" (#2166, Shran In Archer's Debt); "place the top card of your deck on this event"
 * (#2190, #2317, Rule of Acquisition #102, Learning Curve); "take one of your personnel from your opponent's brig and
 * place him or her aboard your ship here" (#2318, Akritirian Detention Facility); "place that ship at your mission" (#2021,
 * #2347, Geordi La Forge Battleship Engineer); "take up to four cards from your discard pile and shuffle them into your
 * deck" (#2015, #2359, Three of Nine Tactician Drone). A place of the unchosen dilemmas, of the cost's ship, or of a
 * source's cards the player picks, waits for the player's pick; every other selector needs no input, and a take runs it at once (`placeNeedsNoPick`).
 */
export interface PlaceInstruction {
  kind: 'place';
  of: PlaceOf;
  to: PlaceTo;
  /**
   * "You now command that personnel" (#2605, Condition Captive): each card the place puts in play is the player's to
   * command (`CardInstance.commander`), even one the bot owns. Only the place of a `pickedFromSource` on a headquarters
   * mission reads it.
   */
  takesCommand?: true;
  /**
   * "You now command that ship (it becomes [NA])" (#3056, Joaquin Superhuman Lieutenant): the affiliation, lowercased as
   * the card data writes it, kept on each card the place puts in play (`CardInstance.keptAffiliation`), which replaces
   * its own: "When a card becomes a different affiliation, it loses its previous affiliation." (How the Card Types Fit
   * Together › Affiliations, p. 6). Other texts say it too: "You now command that ship (it becomes [Kli])", "(It becomes
   * [Bor].)". Only the place of a `pickedFromSource` on a ship row reads it.
   */
  becomes?: string;
  /**
   * A "may" (#2874), the lead of its stage: Vash Treasure Hunter's "you may place a card from your discard pile on the
   * bottom of your deck, then draw a card", whose Skip skips the draw after it too.
   */
  may?: boolean;
  /**
   * The "otherwise" of an `ifPicked` draw before it (#3042, Zek The Grand Nagus's "If it is a [Fer] personnel, draw it;
   * otherwise, place it beneath your {Ferenginar}"): the place runs only when the card the stage's reveal picked fails
   * this test, and has no effect with no card picked.
   */
  unlessPicked?: DownloadTest[];
}

/**
 * Whose numbers a `modify` instruction changes (#2557): `costShip`, the ship the order's cost recorded (Preeminent Precision's
 * "that ship", the ship the stopped personnel is aboard); `commandedPersonnel`, each unstopped personnel the player
 * commands that passes `test` when the instruction runs (Face Off's "each of your [Vid] personnel"): "You cannot use the …
 * icons, or any other characteristic of any of your personnel … that are stopped" (Glossary › stopped, p. 20); `yourShip` (#2624),
 * the ship the player picks at the instruction among `YourShipOf`'s, none with no candidate (Full Throttle's "that ship");
 * `commandedShips` (#2624), each ship the player commands that passes `test` when the instruction runs (Hidden Resource's
 * "each of your [Baj] ships"); `eventSubject` (#2636), the personnel a trigger's use named (`CardSelector`), Delegated
 * Assignment's "that [DS9] personnel", the one its prevent is for.
 */
export type ModifyOf =
  | { kind: 'costShip' }
  | { kind: 'eventSubject' }
  // The ability's own card (#2865), Lursa Romulan Conspirator's "this personnel may gain …", with `gainsSkillOf`;
  // of a play (#2910), the played card, Koral Dour Smuggler's "he is attributes +2 until the end of this turn"; of a
  // trigger (#2949), its source card, Arridor "Great Sage"'s "make this personnel gain all of the revealed personnel's skills".
  | { kind: 'thisCard' }
  // The personnel present the trigger's use names (#2949, `presentSubject`), T'Les Syrrannite's "you may choose a
  // personnel present. That personnel gains Dissident until the end of this turn".
  | Extract<CardSelector, { kind: 'presentSubject' }>
  // The mission of the attempt in progress (#2954), with `requirementAttributes`: Chakotay Steadfast Commander's "reduce all
  // attribute requirements of that mission".
  | { kind: 'attemptedMission' }
  | { kind: 'commandedPersonnel'; test: DownloadTest[] }
  | YourShipOf
  | { kind: 'commandedShips'; test: DownloadTest[] }
  // The cards the download of the same stage took (#2698, A Royal Welcome's "That personnel is attributes +1 until the end
  // of this turn"), wherever it placed them; none with no download. The modify counterpart of `PlaceTo` `onPlacedShip`.
  | { kind: 'downloaded' }
  // "your total Strength" (#2655, Vision of Violence): the player's total of the combat in progress, not a card. Its
  // change is an addition to that total, kept on the table's `combatTotals` until the combat ends (`game/combat.ts`).
  // The "+N to your total" texts of the combat batches (#2652, #2653) are its other users.
  | { kind: 'combatTotal' };

/**
 * The verb modify of an order (#2557): a change of numbers to the cards of `of`, kept on the table's `turnTimed` until
 * `nextTurn` clears it. On this table that is both "until the end of this turn" (Preeminent Precision) and "until the
 * start of your next turn" (Face Off). Each change is keyed to its card, so a card that comes into play after the instruction
 * gets none. `text` is the card's words for the panel, "make that ship Range +2 until the end of this turn".
 */
export interface ModifyEffectInstruction {
  kind: 'modify';
  of: ModifyOf;
  changes: Partial<Record<AmountQuantity, number>>;
  /**
   * An amount read from the card the instruction before picked (#2689), the `modify` twin of the draw counts `pickedCost` and
   * `ifPicked`: each quantity of `on` changes by that card's printed cost when it passes `test`, else by 0. Warrior's
   * Resolve's "If that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli]
   * ships". A change of 0 adds no `turnTimed` entry. Such an instruction runs with the instruction before it (`isAutomaticInstruction`).
   */
  byPickedCost?: { test: DownloadTest[]; on: AmountQuantity[] };
  /**
   * A gain of skills taken from a card the player picks (#2605, Torture's "Choose one of your captives. Each of your
   * Intelligence personnel gains that captive's skills"): one card of `source`, a personnel, whose printed skills, each
   * at its level, each target gains as a `TimedChange.skills`. With no card in the source the targets gain none. `text`
   * names the pick for the panel: "one of your captives".
   */
  gainsSkillsOf?: { source: CardSource; text: string };
  /**
   * A gain of one skill, the player's pick, on the trigger's own card (`thisCard`), until `until`. The skills offered:
   * - `eventSubject` (#2865): those the personnel the trigger's use named has on the table now, Lursa Romulan
   *   Conspirator's "this personnel may gain one of his or her skills until the end of that mission attempt";
   * - `presentSubject` (#2949): those the personnel present the use named has now, Hoshi Sato Damaged Linguist's "she
   *   may gain a skill from a non-Human present until the end of the mission attempt";
   * - `anySkill` (#2949): every skill of `SKILLS`, Kathryn Janeway Mostly Assimilated's "gain a skill of your choice".
   * - `itsMission` (#3073): those the requirements of the mission the card is at name (`skillsRequiredBy`), Brathaw
   *   First Mate's "gain a skill required by this mission until the end of this turn".
   * With no skill to pick it gains none.
   */
  gainsSkillOf?:
    { kind: 'eventSubject' } | Extract<CardSelector, { kind: 'presentSubject' }> | { kind: 'anySkill' } | { kind: 'itsMission' };
  /**
   * A gain of the printed skills, each at its level, of the card the reveal before it revealed (#2949), when that card
   * passes `test`: Arridor "Great Sage"'s "reveal the top card of your deck. If it is a personnel, make this personnel
   * gain all of the revealed personnel's skills". It runs with the reveal (`isAutomaticInstruction`); a card that fails the test
   * gives none.
   */
  gainsSkillsOfPicked?: DownloadTest[];
  /** The keywords each target gains (#2949), lowercased as `keywordsOf` reads them: T'Les Syrrannite's "gains Dissident". */
  gainsKeywords?: string[];
  /**
   * A change of each attribute requirement of the attempted mission (`attemptedMission`, #2954), `by` (negative: reduced)
   * for each of the player's completed missions of the mission type `perCompletedMission` ("p" or "s"), a `TimedChange`
   * with a `reduceAttributes` `requirement` keyed to the mission card, which `requirementAttributesReductionOf` reads.
   * Chakotay Steadfast Commander's "reduce all attribute requirements of that mission by 2 for each of your completed
   * space missions". A change of 0 adds no entry. It needs no input, so a take runs it at once.
   */
  requirementAttributes?: { by: number; perCompletedMission: 'p' | 's' };
  /**
   * Each quantity of the list changes by the printed span of the attempted mission (#2954), Wixiban Old Friend's "add the
   * span of that mission to his Cunning"; none with no attempt.
   */
  bySpanOfAttemptedMission?: AmountQuantity[];
  /**
   * A gain of one level of each skill the attempted mission's requirements name (#2954), over every branch, as the cards
   * in play change them: Wixiban Old Friend's "he gains one level of each skill in that mission's requirements".
   */
  gainsRequirementSkillsOfAttemptedMission?: true;
  /**
   * The change lasts until the end of the attempt (#2949), on `Attempt.timed`, which `endAttempt` clears: "until the end
   * of that mission attempt". `'dilemma'` (#2975): until the end of the faced dilemma, on `Attempt.timed` keyed to it
   * (`TimedChange.untilDilemma`), Rom Younger Brother's "make that personnel attributes +1 until the end of the
   * dilemma". Absent: until the end of the turn, on `turnTimed`.
   */
  until?: 'attempt' | 'dilemma';
  /**
   * A gain of a text for the time of the instruction (#2913), "he gains "This personnel and each [TOS] personnel present who has
   * a cost of 4 or more may be excluded from random selections" until the end of this turn" (James T. Kirk Experienced
   * Commander): each target's `TimedChange` has `mayExcludeFromRandomSelections`, which the attempt ability row that
   * quotes the gained text reads as its condition. It needs no number in `changes`.
   */
  grantsExclusionFromRandomSelections?: true;
  /** A "may" (#2902), the lead of its stage: Stadi Focused's "you may make your [Voy] ship Range +2", whose Skip changes none. */
  may?: true;
  /**
   * An amount read from a card the player picks (#2655, Vision of Violence's "add the Strength of a [Baj] personnel in
   * your discard pile to your total Strength"): one card of `source` that passes `test`, whose printed value of each
   * quantity of `changes` is added to that quantity. The pick is the instruction's input, so the instruction leads its stage. With no
   * such card it adds nothing: "you must perform as much as you can" (Glossary › actions › Effects, p. 15). The card
   * stays where it is. `text` names the pick for the panel: "a [Baj] personnel in your discard pile".
   */
  byPickedAttributeOf?: { source: CardSource; test: DownloadTest[]; text: string };
  /**
   * An amount read from the instruction's own card (#3067, I.K.S. Lukara's "add this ship's Weapons to your total Strength"):
   * its value of this quantity as the table reads it now, every change in effect, added to each quantity of `changes`.
   * A card no longer in play adds nothing. With `of` `combatTotal` only.
   */
  byOwnAttribute?: AmountQuantity;
  text: string;
}

/** The changes of a `modify` instruction (#2689): its fixed `changes`, plus its `byPickedCost` of `picked`, none of them 0. */
export function modifyChangesOf(
  step: Pick<ModifyEffectInstruction, 'changes' | 'byPickedCost'>,
  picked: DownloadedCard | null | undefined,
): Partial<Record<AmountQuantity, number>> {
  const changes: Partial<Record<AmountQuantity, number>> = { ...step.changes };
  const by = step.byPickedCost;
  const amount = by && downloadTakes(by, picked) ? Number(picked!.cost) || 0 : 0;
  if (by && amount) for (const q of by.on) changes[q] = (changes[q] ?? 0) + amount;
  return Object.fromEntries(Object.entries(changes).filter(([, n]) => n !== 0));
}

/**
 * The changes of a `modify` instruction with `byPickedAttributeOf` (#2655): each quantity of its `changes` plus the printed
 * value of that quantity on `picked`, the card the player picked, none of them 0. No card adds nothing.
 */
export function pickedAttributeChangesOf(
  step: Pick<ModifyEffectInstruction, 'changes'>,
  picked: Partial<Record<AmountQuantity, unknown>> | null | undefined,
): Partial<Record<AmountQuantity, number>> {
  const changes = Object.entries(step.changes).map(([q, n]) => [q, (n ?? 0) + (picked ? Number(picked[q as AmountQuantity]) || 0 : 0)]);
  return Object.fromEntries(changes.filter(([, n]) => n !== 0));
}

/**
 * A play from a source other than the hand, "as if they were in your hand" (#2912, `playAsIfInHand`): up to `upTo` cards
 * of the discard pile that pass `test`, played through the table's own play while the effect lasts. Only the discard
 * pile is modelled.
 */
export interface PlayAsIfInHandInstruction {
  kind: 'playAsIfInHand';
  source: { kind: 'discardPile' };
  upTo: number;
  test: DownloadTest[];
  /** Its words for the panel and the log: "Klingon personnel". */
  testText: string;
  may?: boolean;
}

export type Instruction =
  | PlayAsIfInHandInstruction
  | ModifyEffectInstruction
  | PlaceInstruction
  | ChangeDrawInstruction
  | ChangeSpendInstruction
  | SearchDilemmaPileInstruction
  | ChooseOneInstruction
  | CombatInstruction
  | JoinInstruction
  | PreventEngagementInstruction
  | TakeNamedDilemmasInstruction
  | ChooseValueInstruction
  | RemoveDamageInstruction
  | NameCardInstruction
  | TakeInstruction
  | DestroyInstruction
  | ReturnInstruction
  | FlipMissionInstruction
  | BeginSegmentInstruction
  | FlipPileInstruction
  | RestoreRangeInstruction
  | EndAttemptInstruction
  | StopInstruction
  | LoseInstruction
  | ForbidInstruction
  | RemoveFromGameInstruction
  | DrawInstruction
  | RevealInstruction
  | ExamineInstruction
  | DownloadInstruction
  | ShuffleInstruction
  | DiscardInstruction
  | ScoreInstruction
  | ExchangeInstruction
  | KillInstruction
  | UnrevealedDilemmaInstruction
  | UnstopInstruction;

export type InstructionKind = Instruction['kind'];

// The instruction builders of the registries' rows.
export const draw = (count: number, opts: { withoutCompleted?: number; instead?: DrawInstead; may?: boolean } = {}): DrawInstruction => ({
  kind: 'draw',
  count: {
    kind: 'fixed',
    count,
    ...(opts.withoutCompleted !== undefined ? { withoutCompleted: opts.withoutCompleted } : {}),
    ...(opts.instead ? { instead: opts.instead } : {}),
  },
  ...(opts.may ? { may: true } : {}),
});
export const drawUpTo = (count: number, may = true): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'upTo', count },
  ...(may ? { may } : {}),
});
/**
 * "add the Strength of a [Baj] personnel in your discard pile to your total Strength" (#2655): an addition to the total
 * of the combat in progress, the printed `quantity` of the card of `source` the player picks.
 */
export const addToCombatTotal = (
  quantity: AmountQuantity,
  by: NonNullable<ModifyEffectInstruction['byPickedAttributeOf']> | { own: AmountQuantity },
  text: string,
): ModifyEffectInstruction => ({
  kind: 'modify',
  of: { kind: 'combatTotal' },
  changes: { [quantity]: 0 },
  ...('own' in by ? { byOwnAttribute: by.own } : { byPickedAttributeOf: by }),
  text,
});
/** The verb join (#2726): a ship of the player's joins the engagement in progress. */
export const joinEngagement = (ship: JoinInstruction['ship']): JoinInstruction => ({ kind: 'join', ship });
/** "prevent that engagement and stop each personnel and ship involved" (#3069). */
export const preventEngagement = (): PreventEngagementInstruction => ({ kind: 'preventEngagement' });
export const drawPersonnelCost = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'personnelCost' } });
export const drawIfPicked = (test: DownloadTest[], count: number, andPlayed?: true): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'ifPicked', test, count, ...(andPlayed ? { andPlayed } : {}) },
});
/**
 * "The player who commands that event may draw cards equal to its cost" (#2547, Worth the Price): a draw of the printed
 * cost of the card the instruction before picked. It runs with that instruction, an automatic instruction, so its "may" is taken: a player
 * declines a draw only with an empty deck, where it draws none, as Noble Intentions' "you may draw a card" (#2512).
 */
export const drawPickedCost = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'pickedCost' } });
/** The verb discard on cards of the hand the player picks (#2353): the instruction the one-card kind `discardFromHand` was. */
export const discardFromHand = (count: number, may = false, test?: DownloadTest[]): DiscardInstruction & { of: FromHand } => ({
  kind: 'discard',
  of: { kind: 'fromHand', count, ...(test ? { test } : {}) },
  ...(may ? { may } : {}),
});
/** "discard a random card from hand" (#2531): the verb discard, one card of the hand at random, with no pick. */
export const discardRandomFromHand = (): DiscardInstruction => ({ kind: 'discard', of: { kind: 'randomFromHand' } });
/** The verb place of `count` cards of the hand the player picks, to the bottom of the draw deck in pick order (#2354). */
export const bottomFromHand = (count: number): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'fromHand', count, text: count === 1 ? 'a card' : `${COUNT_WORDS[count] ?? count} cards` },
  to: { kind: 'drawDeckBottom' },
});
const COUNT_WORDS: Readonly<Record<number, string>> = { 2: 'two', 3: 'three', 4: 'four', 5: 'five' };
/**
 * The verb place of `count` cards of the hand that pass `test`, which the player picks, on the ability's own card in the
 * core (#2516): Watch Dog's "Place an interrupt from hand on this event." A place, not a play (Glossary › play and
 * place, p. 18).
 */
export const fromHandOnThis = (count: number, text: string, test: DownloadTest[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'fromHand', count, test, text },
  to: { kind: 'onThis' },
});
export const download = (upTo: DownloadCount, testText: string, test: DownloadTest[]): DownloadInstruction => ({
  kind: 'download',
  of: { kind: 'test', test, testText },
  upTo,
  to: { kind: 'hand' },
  may: true,
});
/** An examine that takes no card and puts the `count` examined cards back, on top or to either end (#2017). */
export const examineReplace = (count: number, rest: 'topOrdered' | 'topOrBottom'): ExamineDrawDeckInstruction => ({
  kind: 'examine',
  count,
  take: { kind: 'fixed', count: 0 },
  mustTake: false,
  rest,
});
/** An examine of `count` cards of one end of the dilemma pile, each put back on its top or its bottom (#2567). */
export const examineDilemmaPileReplace = (count: number, end: 'top' | 'bottom'): ExamineDrawDeckInstruction => ({
  ...examineReplace(count, 'topOrBottom'),
  dilemmaPile: end,
});
export const shuffle = (): ShuffleInstruction => ({ kind: 'shuffle' });
export const changeDraw = (n: number): ChangeDrawInstruction => ({ kind: 'changeDraw', n });
export const changeSpend = (n: number): ChangeSpendInstruction => ({ kind: 'changeSpend', n });
export const shuffleHandIntoDeck = (): ShuffleInstruction => ({ kind: 'shuffle', withHand: true });
export const eachPlayerDraws = (count: number): DrawInstruction => ({ kind: 'draw', count: { kind: 'fixed', count }, eachPlayer: true });
/** An examine of a selector other than the draw deck (#2307): the cards shown to the player, none moved. */
export const examineCards = (of: ExamineInPlaceInstruction['of']): ExamineInPlaceInstruction => ({ kind: 'examine', of });
/** A reveal of the cards of a selector (#2307): shown to all players, none moved. */
export const revealCards = (of: ExamineOf): RevealInstruction => ({ kind: 'reveal', of });
export const mayShuffleHandIntoDeckUnless = (type: string): ShuffleInstruction => ({
  kind: 'shuffle',
  withHand: true,
  may: true,
  unlessHandHolds: type,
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
export const drawPerMission = (test: PerMissionTest): DrawInstruction => ({ kind: 'draw', count: { kind: 'perMission', ...test } });
/** "take your overcome dilemma and place it on the bottom of your dilemma pile" (#2166, #2316): the verb place. */
export const overcomeDilemmaToPile = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'overcomeDilemma' },
  to: { kind: 'dilemmaPileBottom' },
});
/**
 * "place that dilemma beneath their non-headquarters mission instead" (#2491, Playing by the Rules): the verb place, the
 * faced dilemma beneath the non-headquarters mission the player picks.
 */
export const facedDilemmaBeneathMission = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'overcomeDilemma' },
  to: { kind: 'beneathMission', atText: 'your non-headquarters mission', notHeadquarters: true },
});
/**
 * "overcome that dilemma" (#2621, Analyze, Essential Regrets): the verb place, the faced dilemma beneath the attempted
 * mission, with no pick. "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary ›
 * dilemmas, p. 17). As Playing by the Rules' place, it gives a `placed` event and no `dilemmaOvercome`.
 */
export const facedDilemmaOvercome = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'overcomeDilemma' },
  to: { kind: 'beneathMission', atText: 'the attempted mission', attempted: true },
});
/**
 * "Place face up beneath that mission any dilemmas that could be faced there." (#2548, Field Studies): the verb place,
 * the cards the reveal before it revealed that could be faced at the mission, beneath the mission of `missionType` the
 * player picks. A placed card is always face up on this table (#809).
 */
export const revealedBeneathMission = (atText: string, missionType: 'planet' | 'space'): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'revealedThisWay', couldBeFacedThere: true },
  to: { kind: 'beneathMission', atText, missionType },
});
/** "exchange that dilemma with the top card of its owner's dilemma pile. (The new dilemma is overcome.)" (#2170, #2302). */
export const exchangeWithPileTop = (): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'eventDilemma' } },
  replacement: { place: { kind: 'dilemmaPileTop' } },
});
/** "you may place … unchosen dilemmas … on this event" (#2177, #2317): the verb place of the player's pick. */
export const unchosenOnThis = (upTo: number | 'any', testText: string, dilemmaTypes?: ('planet' | 'space')[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'unchosenDilemmas', upTo, testText, ...(dilemmaTypes ? { dilemmaTypes } : {}) },
  to: { kind: 'onThis' },
});
/** "exchange that dilemma with a dual dilemma beneath this mission that this personnel has not faced this turn" (#2187, #2302). */
export const exchangeWithDualUnder = (): ExchangeInstruction => ({
  kind: 'exchange',
  original: { place: { kind: 'eventDilemma' } },
  replacement: { place: { kind: 'beneathMission' }, pick: 'player' },
  filter: [{ kind: 'dual' }, { kind: 'notFacedThisTurn' }],
});
/** Whether a dilemma passes the types of a place's unchosen dilemmas (#2177): its `dilemmatype`, P, S or D (both), lowercased. */
export function unchosenTypeTakes(step: Pick<UnchosenDilemmasOf, 'dilemmaTypes'>, card: { dilemmatype?: unknown } | undefined): boolean {
  if (!step.dilemmaTypes) return true;
  const type = String(card?.dilemmatype ?? '').toLowerCase();
  return type === 'd' || step.dilemmaTypes.some((t) => type === t[0]);
}
export const shuffleDilemmaPile = (opts: { may?: boolean } = {}): ShuffleInstruction => ({
  kind: 'shuffle',
  pile: 'dilemmaPile',
  ...(opts.may ? { may: true } : {}),
});
export const maySpendIfCommands = (n: number, ifCommands: DownloadTest[]): ChangeSpendInstruction => ({
  kind: 'changeSpend',
  n,
  may: true,
  ifCommands,
});
/**
 * "subtract up to `upTo` dilemmas from the number of dilemmas you may draw and add that same number to the total cost you
 * may spend on dilemmas" (#2152, #2333): a pick off the draw, and the spend changed by what the draw lost, one stage.
 */
export const drawToSpend = (upTo: number): [ChangeDrawInstruction, ChangeSpendInstruction] => [
  { kind: 'changeDraw', n: -upTo, upTo: true },
  { kind: 'changeSpend', n: 1, perDrawLost: true },
];
export const searchDilemmaPile = (): SearchDilemmaPileInstruction => ({ kind: 'searchDilemmaPile' });
/** The k of an `upTo` change of the draw (#2152): the player's pick, clamped to `0..upTo` and to the attempt's draw. */
export const drawToSpendCount = (upTo: number, wanted: number, draw: number): number =>
  Math.max(0, Math.min(Math.floor(wanted), upTo, draw));
export const discardTopByDownloadedCost = (): DiscardInstruction => ({
  kind: 'discard',
  of: { kind: 'drawDeckTop', count: { kind: 'downloadedCost' } },
});
export const score = (points: number): ScoreInstruction => ({ kind: 'score', points, may: true });
/** "Lose `points` points" (#2189, Tosk Noble Prey): a score of minus `points`, which the score's clamp stops at 0. */
export const losePoints = (points: number): ScoreInstruction => ({ kind: 'score', points: -points });
/** "You cannot attempt that same mission again this turn." (#2671): the event's mission, until the end of the turn. */
export const cannotAttemptEventMissionThisTurn = (): ForbidAttemptInstruction => ({
  kind: 'forbid',
  verb: 'attempt',
  of: { kind: 'eventMission' },
  until: 'turn',
});
/** "You cannot begin another combat or engagement this turn." (#3070, Maleth). */
export const cannotBeginCombatThisTurn = (): ForbidCombatInstruction => ({ kind: 'forbid', verb: 'beginCombat', until: 'turn' });
/** "place each personnel and equipment on this planet into their owner's discard pile" (#2857, Genesis Planet). */
export const discardAwayTeamHere = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'selected', of: { kind: 'awayTeamHere' }, text: 'each personnel and equipment on this planet' },
  to: { kind: 'discardPile' },
});
export const flipThisMission = (): FlipMissionInstruction => ({ kind: 'flipMission' });
export const beginDiscardKeepingAnyHand = (): BeginSegmentInstruction => ({ kind: 'beginSegment', segment: 'discard', handLimit: 'any' });
/** Up to `upTo` plays of the cards of the discard pile that pass `test`, as if they were in hand (#2912), a "may". */
export const playFromDiscardAsIfInHand = (upTo: number, testText: string, test: DownloadTest[]): PlayAsIfInHandInstruction => ({
  kind: 'playAsIfInHand',
  source: { kind: 'discardPile' },
  upTo,
  test,
  testText,
  may: true,
});
export const flipDilemmaPile = (): FlipPileInstruction => ({ kind: 'flipPile', pile: 'dilemmaPile' });
export const endAttemptReturningStack = (): EndAttemptInstruction => ({ kind: 'endAttempt', returnStack: true });
/** The users of a completion's cover (#2315). */
export const coverUsers = (): CardSelector => ({ kind: 'coverUsers' });
/** "stop each personnel that used a skill to complete that mission" (#2263). */
export const stopEachUser = (): StopInstruction => ({ kind: 'stop', of: coverUsers() });
/** "stop that personnel" (#2600): the personnel of the trigger's event the use names (`eventSubject`). */
export const stopEventSubject = (): StopInstruction => ({ kind: 'stop', of: { kind: 'eventSubject' } });
/** "Stop this personnel." (#2784, Larson Security Team Member): the verb stop on the ability's own card. */
export const stopThis = (): StopInstruction => ({ kind: 'stop', of: { kind: 'thisCard' } });
/** "randomly stop one of your personnel present" (#2960): the verb stop on one personnel present, rolled by the page. */
export const stopRandomPresent = (): StopInstruction => ({ kind: 'stop', of: { kind: 'randomPresent' } });
/** "each personnel who has that card title cannot use abilities, attributes, and skills until the end of each turn" (#2483). */
export const namedCannotUseUntilTurnEnd = (): LoseCharacteristicInstruction => ({
  kind: 'lose',
  target: { kind: 'namedPersonnel' },
  of: 'useOfAbilitiesAttributesSkills',
  until: 'turn',
});
/** "subtract a skill from those requirements" (#2672): one level of a skill of the attempted mission's requirements. */
export const subtractRequirementSkill = (): LoseRequirementSkillInstruction => ({
  kind: 'lose',
  of: 'requirementSkill',
  from: 'attemptedMission',
  until: 'attempt',
});
/**
 * "for each personnel that used a skill to complete this mission, take one of your personnel from your opponent's brig
 * and place him or her aboard your ship here." (#2283, #2318, Akritirian Detention Facility): the verb place.
 */
export const fromBotBrigPerUser = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'fromSource', source: { kind: 'botBrig' }, onePer: coverUsers() },
  to: { kind: 'aboardShipHere', prefer: coverUsers() },
});
/** "for each Vorta that used any of his or her skills to complete that mission, … draw a card" (#2283). */
export const drawPerUser = (test: DownloadTest[]): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: coverUsers(), test },
});
/** "draw a card for each staffed ship they command here" (#2857, Sherman's Planet): a "may" draw, one per staffed ship. */
export const drawPerStaffedShipHere = (): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: { kind: 'staffedShipsHere' }, test: [{ types: ['ship'] }] },
  may: true,
});

/** "Draw a card for each non-Hand Weapon equipment you command" (#2403): one per card the player commands that passes `test`. */
export const drawPerCommanded = (test: DownloadTest[]): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: { kind: 'commanded' }, test },
});
/**
 * "Draw a card for each different Temporal event you command (limit 4)." (#2697, Historical Monitor): one per title among
 * the cards the player commands that pass `test`, at most `limit`.
 */
export const drawPerDifferentCommanded = (test: DownloadTest[], limit: number): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perUser', of: { kind: 'commanded' }, test, distinctTitles: true, limit },
});
/**
 * "Count the number of different affiliations among your personnel, then draw that many cards." (#2544, Common Cause):
 * one card for each different affiliation among the personnel the player commands.
 */
export const drawPerAffiliationCommanded = (): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perAffiliation', of: { kind: 'commanded' } },
});
/**
 * "Choose an event. The owner of that event shuffles it into his or her deck." (#2403, Lustful Distraction): the verb
 * place of one event in play the player picks into the draw deck, which the `shuffle` after it shuffles.
 */
export const eventInPlayToDeck = (): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'eventsInPlay' }, upTo: 1, testText: 'an event' },
  to: { kind: 'drawDeck' },
});
/** A score of `points` for each card the instruction before picked, which runs with that instruction. */
export const scorePerPick = (points: number): ScoreInstruction => ({ kind: 'score', points, perPick: true });
/** "score 5 points for each different species of personnel who uses his or her skills to complete this mission" (#2262). */
export const scorePerUserSpecies = (points: number): ScoreInstruction => ({ kind: 'score', points, perSpeciesOf: coverUsers() });
export const chooseSkill = (exclude: string[]): ChooseValueInstruction => ({ kind: 'chooseValue', of: { kind: 'skill', exclude } });
export const chooseAffiliation = (min: number): ChooseValueInstruction => ({ kind: 'chooseValue', of: { kind: 'affiliation', min } });
export const removeDamage = (from?: RemoveDamageInstruction['from']): RemoveDamageInstruction => ({
  kind: 'removeDamage',
  ...(from ? { from } : {}),
});
export const nameCard = (of: NameCardOf, until?: NameCardInstruction['until']): NameCardInstruction => ({
  kind: 'nameCard',
  of,
  ...(until ? { until } : {}),
});
/** "take up to four cards from your discard pile and shuffle them into your deck" (#2015, #2359): the verb place. */
export const fromDiscardToDeck = (upTo: number): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo },
  to: { kind: 'drawDeck' },
});
/**
 * "place one of your Medical personnel here in their owner's discard pile" (#2822, Beta Cassius): the verb place, up to
 * `upTo` cards at the mission just completed, or aboard the completing ship. A place is no kill and no discard.
 */
export const fromCompletedMissionToDiscard = (
  upTo: number,
  testText: string,
  test: DownloadTest[],
  opts: { exactly?: true; aboardCompletingShip?: true } = {},
): PlaceInstruction => ({
  kind: 'place',
  of: {
    kind: 'pickedFromSource',
    source: { kind: 'atCompletedMission', ...(opts.aboardCompletingShip ? { aboardCompletingShip: true as const } : {}) },
    upTo,
    test,
    testText,
    ...(opts.exactly ? { exactly: true as const } : {}),
  },
  to: { kind: 'discardPile' },
});
/**
 * "take a [TNG] card in your discard pile into hand" (#2197, #2360): the verb take, revealed to all players. With
 * `exactly` (#2531), "take two personnel": exactly `upTo`, or each candidate when fewer.
 */
export const fromDiscardToHand = (upTo: number, testText: string, test: DownloadTest[], exactly?: true): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, test, testText, ...(exactly ? { exactly } : {}) },
  to: { kind: 'hand' },
});
/**
 * "shuffle up to ten cards that are personnel or ships from your discard pile into your deck" (#2530, Tacking Into the
 * Wind): the verb take, 0 to `upTo` picked cards of the discard pile that pass `test`, into the draw deck, for the row's
 * `shuffle` after it to shuffle in.
 */
export const fromDiscardIntoDeck = (upTo: number, testText: string, test: DownloadTest[]): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, test, testText },
  to: { kind: 'drawDeck' },
});
/** "Destroy an event." (#2014, #2347): the verb destroy, one event in play the player picks; "you may destroy" with `may`. */
export const destroyEvent = (opts: { may?: boolean } = {}): DestroyInstruction => ({
  kind: 'destroy',
  of: { kind: 'eventsInPlay' },
  ...(opts.may ? { may: true as const } : {}),
});
/** Exactly `count` events in play of `test` (#2282, #2347): the verb destroy. */
export const destroyEvents = (count: number, testText: string, test: DownloadTest[]): DestroyInstruction => ({
  kind: 'destroy',
  of: { kind: 'eventsInPlay', exactly: { count, test, testText } },
});
/** "Return a Rule to its owner's hand." (#2553): the verb return, one event in play of `test` the player picks. */
export const returnEvent = (testText: string, test: DownloadTest[]): ReturnInstruction => ({
  kind: 'return',
  of: { kind: 'eventsInPlay', exactly: { count: 1, test, testText } },
});
/** "Randomly return one of your personnel present to his or her owner's hand" (#2784): the verb return, on the page's roll. */
export const returnRandomPresent = (): ReturnInstruction => ({ kind: 'return', of: { kind: 'randomPresent' } });
export const destroyThis = (): DestroyInstruction => ({ kind: 'destroy', of: { kind: 'thisCard' } });
/** "Remove up to `upTo` cards in your discard pile from the game" (#2543, Bajoran Gratitude Festival): the player's pick. */
export const removeFromDiscardUpTo = (upTo: number): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo },
});
/** "removes all interrupts in his or her discard pile from the game" (#2639, Cultist Attack): each card of the test. */
export const removeEachFromDiscard = (testText: string, test: DownloadTest[]): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'eachFromSource', source: { kind: 'discardPile' }, test, testText },
});
/** "draws cards equal to the number of ships counted (limit 6)" (#2639, Rebuilding the Fleet): counted as the stage starts. */
export const drawPerDiscardCard = (test: DownloadTest[], limit?: number): DrawInstruction => ({
  kind: 'draw',
  count: { kind: 'perSourceCard', source: { kind: 'discardPile' }, test, ...(limit === undefined ? {} : { limit }) },
});
/** "then draw an equal number of cards" (#2543): as many as the cards the stage's lead took. */
export const drawPerPick = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'perPick' } });
/** "Choose any number of cards in your hand and set them aside face down. Draw an equal number of cards" (#2569). */
export const drawForSetAside = (): DrawInstruction => ({ kind: 'draw', count: { kind: 'setAsideFromHand' } });
/** "then put the cards you set aside on top of your deck in any order" (#2569). */
export const setAsideOnTop = (): PlaceInstruction => ({ kind: 'place', of: { kind: 'setAside' }, to: { kind: 'drawDeckTop' } });
/** "place the top card of your deck on this event" (#2190, #2317): the verb place, the top `count` of the draw deck. */
export const topOnThis = (count: number): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'drawDeckTop', count },
  to: { kind: 'onThis' },
});
/** "place this event beneath your Ferenginar" (#2190, #2316): the verb place, the title the row's. */
export const beneathMission = (title: string): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'thisCard' },
  to: { kind: 'beneathMission', title },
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
/** "shuffle each … that has been removed from the game into his or her owner's deck" (#2282, #2360): the verb take, each one. */
export const removedToDeck = (testText: string, test: DownloadTest[]): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'eachFromSource', source: { kind: 'removedFromGame' }, test, testText },
  to: { kind: 'drawDeck' },
});
/** "take one of your personnel from an opponent's brig or from your discard pile into hand" (#2264, #2360): the verb take. */
export const fromDiscardOrBotBrigToHand = (upTo: number, testText: string, test: DownloadTest[]): TakeInstruction => ({
  kind: 'take',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, orFrom: { kind: 'botBrig' }, test, testText },
  to: { kind: 'hand' },
});
/**
 * "take a card from your discard pile and place it on top of your deck" (#2190, #2359): the verb place, no shuffle. With
 * a test (#2604, Diversionary Tactics' "a [Fed] card"), only a card that passes it.
 */
export const fromDiscardToDeckTop = (testText?: string, test?: DownloadTest[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, ...(test && testText ? { test, testText } : {}) },
  to: { kind: 'drawDeckTop' },
});
/**
 * "Place an equal number of [Baj] personnel and non-[Baj] personnel from your discard pile on top of your deck in any
 * order." (#2620, Lasting Peace): any number of cards of the discard pile that pass `test`, as many that pass `equallyOf`
 * as do not, in the order picked, the last one on top.
 */
export const equallyFromDiscardToDeckTop = (testText: string, test: DownloadTest[], equallyOf: DownloadTest[]): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: Infinity, test, testText, equallyOf },
  to: { kind: 'drawDeckTop' },
});
/**
 * "take a personnel from your discard pile and place him or her on the bottom of his or her owner's deck" (#2402, Old
 * Feelings, Signs of Sentience): the verb place, one card of the discard pile that passes `test`, or up to `upTo` (#2822),
 * to the bottom of the draw deck, in the order picked.
 */
export const fromDiscardToDeckBottom = (testText: string, test: DownloadTest[], upTo = 1): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo, test, testText },
  to: { kind: 'drawDeckBottom' },
});
export const chooseOne = (...options: ChooseOneOption[]): ChooseOneInstruction => ({ kind: 'chooseOne', options });
export const beginCombat = (
  testText: string,
  test: DownloadTest[],
  ifWin: CombatInstruction['ifWin'],
  opts: {
    count?: number;
    byHand?: string;
    otherwise?: CombatInstruction['otherwise'];
    otherwiseByHand?: string;
    compare?: CombatInstruction['compare'];
    preventable?: CombatInstruction['preventable'];
    source?: CombatInstruction['source'];
  } = {},
): CombatInstruction => ({
  kind: 'combat',
  involving: { testText, test, count: opts.count ?? 1 },
  ...(opts.source ? { source: opts.source } : {}),
  ifWin,
  ...(opts.byHand ? { ifWinByHand: opts.byHand } : {}),
  ...(opts.otherwise?.length ? { otherwise: opts.otherwise } : {}),
  ...(opts.otherwiseByHand ? { otherwiseByHand: opts.otherwiseByHand } : {}),
  ...(opts.compare ? { compare: opts.compare } : {}),
  ...(opts.preventable ? { preventable: opts.preventable } : {}),
});
export const beginEngagement = (
  testText: string,
  test: DownloadTest[],
  ifWin: CombatInstruction['ifWin'],
  opts: {
    weapons?: number;
    byHand?: string;
    otherwise?: CombatInstruction['otherwise'];
    costShip?: true;
    placedShip?: true;
    source?: CombatInstruction['source'];
  } = {},
): CombatInstruction => ({
  ...beginCombat(testText, test, ifWin, { byHand: opts.byHand, otherwise: opts.otherwise, source: opts.source }),
  engagement: {
    ...(opts.weapons ? { weapons: opts.weapons } : {}),
    ...(opts.costShip ? { costShip: true as const } : {}),
    ...(opts.placedShip ? { placedShip: true as const } : {}),
  },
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
export const removeDilemmaFromGame = (): RemoveFromGameInstruction => ({ kind: 'removeFromGame', of: { kind: 'pickedDilemma' } });
/** "Remove this event from the game." (#2545): the resolving event, as the last instruction of its resolve model. */
export const removeThisFromGame = (): RemoveFromGameInstruction => ({ kind: 'removeFromGame', of: { kind: 'thisCard' } });
/** "remove it from the game" of a trigger row (#2457): the row's own card, wherever it now is. */
export const removeSourceFromGame = (): RemoveFromGameInstruction => ({ kind: 'removeFromGame', of: { kind: 'sourceCard' } });
export const removeTopDilemmasFromGame = (count: number): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'dilemmaPileTop', count },
});
/** "Remove each revealed dilemma that has a copy beneath your planet mission from the game." (#2308) */
export const removeRevealedDilemmasFromGame = (withCopyBeneath: 'planet'): RemoveFromGameInstruction => ({
  kind: 'removeFromGame',
  of: { kind: 'revealedThisWay', withCopyBeneath },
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
export const takeNamedDilemmas = (
  options: Pick<TakeNamedDilemmasInstruction, 'removeOne' | 'removeChosen'> = {},
): TakeNamedDilemmasInstruction => ({
  kind: 'takeNamedDilemmas',
  ...options,
});
/** "place that ship at your mission" (#2021, #2347): the verb place, the cost's ship to a mission's ship row. */
export const placeShip = (atText: string, at?: ShipRowTo['at']): PlaceInstruction => ({
  kind: 'place',
  of: { kind: 'costShip' },
  to: { kind: 'shipRow', atText, ...(at ? { at } : {}) },
});
export const kill = (upTo: number, testText: string, test: DownloadTest[]): KillInstruction<KillPickedOf> => ({
  kind: 'kill',
  of: { kind: 'picked', upTo, test, testText },
  may: true,
});
export const killRandom = (): KillInstruction => ({ kind: 'kill', of: { kind: 'randomAboutToFace' } });
/** "kill this personnel" of an effect (#3043): the verb kill on the ability's own card. */
export const killThis = (): KillInstruction => ({ kind: 'kill', of: { kind: 'thisCard' } });
export const preventAndOvercomeUnrevealed = (): UnrevealedDilemmaInstruction => ({ kind: 'unrevealedDilemma', to: 'overcome' });
export const unrevealedToStackBottom = (): UnrevealedDilemmaInstruction => ({ kind: 'unrevealedDilemma', to: 'stackBottom' });
export const shuffleAndReplaceStack = (): UnrevealedDilemmaInstruction => ({ kind: 'unrevealedDilemma', to: 'shuffleStack' });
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

/** Whether the player's pick of an unstop fits the instruction: Fel Hands-on's two groups, and each a different species. */
export function unstopPickFits(
  step: Pick<UnstopInstruction, 'upTo' | 'test' | 'pairedWith' | 'differentSpecies'>,
  cards: (DownloadedCard | null | undefined)[],
): boolean {
  if (step.differentSpecies && !eachDifferentSpecies(cards)) return false;
  return pairedPickFits(step, cards);
}

/**
 * Whether no two of `cards` share a species (#2507, #2875): each card's whole `species` value, as `score`'s
 * `perSpeciesOf` counts it. A card with no species shares none. The pick rule of an unstop's and a download's
 * `differentSpecies`.
 */
export function eachDifferentSpecies(cards: readonly (DownloadedCard | null | undefined)[]): boolean {
  const species = cards
    .map((c) =>
      String(c?.species ?? '')
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
  return new Set(species).size === species.length;
}

/**
 * Whether `cards` split into Fel Hands-on's two groups (#2197): every card passes one test, and some `n` of them, no
 * more than `upTo`, pass the first test while the other `n` pass the second. A card that passes both may go either way.
 */
export function pairedPickFits(
  step: Pick<UnstopInstruction, 'upTo' | 'test' | 'pairedWith'>,
  cards: (DownloadedCard | null | undefined)[],
): boolean {
  if (!step.pairedWith) return true;
  if (cards.length % 2 !== 0 || cards.length / 2 > step.upTo) return false;
  const n = cards.length / 2;
  const first = cards.map((c) => downloadTakes({ test: step.test }, c));
  const second = cards.map((c) => downloadTakes({ test: step.pairedWith!.test }, c));
  if (first.some((f, i) => !f && !second[i])) return false;
  const onlyFirst = first.filter((f, i) => f && !second[i]).length;
  const onlySecond = second.filter((f, i) => f && !first[i]).length;
  return onlyFirst <= n && onlySecond <= n;
}

/**
 * Whether a card is a Damage card (#2019): its game text holds a "Damage - " clause. The card data gives no Damage
 * keyword. Rulebook v4, Other Important Rules › Damage (p. 14): "Some cards … instruct you to place them on an
 * opponent's ship, then use the word **Damage** before describing the effects they have on that ship." A card that
 * only names Damage cards ("remove a Damage card") is not one. The loaded card data is lowercase, so the test
 * ignores case.
 */
export const isDamageCard = (card: { gametext?: unknown } | undefined): boolean => /\bDamage\s*-\s/i.test(String(card?.gametext ?? ''));

/**
 * Whether a place runs with no pick of the player (#2316): it follows from its selector, the unchosen dilemmas a pick,
 * the cost's ship a pick of its mission (#2347), the faced dilemma a pick of its mission (#2491), the hand a pick of
 * its cards (#2354) and the cards of a source a pick of them (#2359).
 */
export const placeNeedsNoPick = (step: PlaceInstruction): boolean => {
  switch (step.of.kind) {
    // Playing by the Rules (#2491): the mission it goes beneath is a pick; the attempted mission (#2621) is none.
    case 'overcomeDilemma':
      return !beneathPickedMission(step.to) || !!step.to.attempted;
    // Ja'chuq (#2734): the top of the dilemma pile beneath a mission the player picks; the attempted mission (#2839) is none.
    case 'dilemmaPileTop':
      return !beneathPickedMission(step.to) || !!step.to.attempted;
    case 'thisCard':
    case 'fromSource':
    case 'drawDeckTop':
    // Quantum Incursions (#2569): the cards the draw before it set aside, in the order of its pick.
    case 'setAside':
    // Holding Cell (#2696): each card of the selector.
    case 'selected':
      return true;
    // Field Studies (#2548): it runs with the reveal before it, and the stage's input names the mission.
    case 'revealedThisWay':
      return true;
    case 'unchosenDilemmas':
    case 'costShip':
    case 'yourShip':
    case 'fromHand':
    case 'pickedFromSource':
    case 'placedShipCrew':
    case 'atOneMission':
      return false;
  }
};

/** Whether a destroy runs with no pick of the player (#2347): this card does, the events in play wait for the pick. */
export const destroyNeedsNoPick = (step: DestroyInstruction): boolean => step.of.kind === 'thisCard';

/** Whether an instruction runs on its own, with no input of the player, so it joins the stage of the instruction before it. */
export const isAutomaticInstruction = (step: Instruction): boolean => {
  switch (step.kind) {
    case 'shuffle':
      return !step.may;
    case 'discard':
      return step.of.kind === 'drawDeckTop' || step.of.kind === 'drawDeckBottom' || step.of.kind === 'randomFromHand';
    case 'changeDraw':
      return !step.upTo;
    case 'changeSpend':
      return !step.may;
    case 'place':
      return placeNeedsNoPick(step);
    case 'exchange':
      return exchangeNeedsNoPick(step);
    case 'flipMission':
    case 'beginSegment':
    case 'flipPile':
    case 'restoreRange':
    case 'endAttempt':
    case 'stop':
      return true;
    case 'kill':
      return step.of.kind === 'thisCard';
    case 'lose':
      return step.of !== 'requirementSkill';
    case 'removeFromGame':
      return step.of.kind !== 'pickedDilemma' && step.of.kind !== 'pickedFromSource' && step.of.kind !== 'randomFromSource';
    case 'modify':
      return (
        // A modify of the picked card's cost (#2689) runs with the instruction that picked it; one of a ship the player picks
        // does not.
        (step.byPickedCost !== undefined && step.of.kind !== 'yourShip') ||
        step.of.kind === 'downloaded' ||
        // A gain of the skills of the card the reveal before it revealed (#2949) runs with the reveal.
        step.gainsSkillsOfPicked !== undefined
      );
    case 'destroy':
      return destroyNeedsNoPick(step);
    case 'score':
      return step.perPick === true;
    case 'draw':
      return (
        step.count.kind === 'fixed' ||
        step.count.kind === 'ifPicked' ||
        step.count.kind === 'perMission' ||
        step.count.kind === 'perUser' ||
        step.count.kind === 'perAffiliation' ||
        step.count.kind === 'pickedCost' ||
        step.count.kind === 'perPick' ||
        step.count.kind === 'selectedCost' ||
        step.count.kind === 'perSourceCard' ||
        step.count.kind === 'recordedCost'
      );
    // Not automatic: each of these leads a stage of its own.
    case 'playAsIfInHand':
    case 'searchDilemmaPile':
    case 'chooseOne':
    case 'combat':
    case 'join':
    case 'preventEngagement':
    case 'takeNamedDilemmas':
    case 'chooseValue':
    case 'removeDamage':
    case 'nameCard':
    case 'take':
    case 'return':
    case 'forbid':
    case 'reveal':
    case 'examine':
    case 'download':
    case 'unrevealedDilemma':
    case 'unstop':
      return false;
    default:
      unhandledKind(step);
      return false;
  }
};

/** The points of a score instruction after an instruction that picked `picks` cards: `points`, or `points` for each pick. */
export const scorePoints = (step: Pick<ScoreInstruction, 'points' | 'perPick'>, picks: number): number =>
  step.perPick ? step.points * picks : step.points;

/** A stage: the instruction the player acts on (`lead`), then the automatic instructions after it, and whether it is a "may". */
export interface EffectStage {
  index: number;
  lead: Instruction;
  steps: Instruction[];
  may: boolean;
}

/**
 * The stages of a list of instructions, in order: a new stage at the first instruction and at every instruction that is not automatic.
 * A `chooseOne` instruction (#2018) is a stage of its own, and `choices` are the options picked so far, in order: after the
 * stage of a choice come the stages of the picked option's instructions, then those of the instructions after it. The stages end at
 * a choice not made yet, or at a choice of no option, since what follows depends on it.
 *
 * A `combat` instruction (#2649) is its begin, its result, the stages of its `ifWin` on a win or of its `otherwise` on a loss
 * or a tie (#2653), and its end, each a stage of its own. Its result is a choice of `choices` too, 1 for a win and 0 for
 * a loss or a tie (`orderChoicesOf`), and 2 for a combat the opponent prevented (#2736), which runs neither: the stages
 * end at a result not entered yet.
 */
export function stagesOf(steps: Instruction[], choices: number[] = []): EffectStage[] {
  const stages: EffectStage[] = [];
  let chosen = 0;
  const push = (step: Instruction) =>
    stages.push({ index: stages.length, lead: step, steps: [step], may: 'may' in step && step.may === true });
  const add = (list: Instruction[]): boolean => {
    for (const [i, step] of list.entries()) {
      const last = stages[stages.length - 1];
      if (i > 0 && last && last.lead.kind !== 'chooseOne' && isAutomaticInstruction(step)) {
        last.steps.push(step);
        continue;
      }
      push(step);
      if (step.kind === 'combat' && !step.stage) {
        push({ ...step, stage: 'result' });
        const won = choices[chosen++];
        if (won === undefined || !add(won === 1 ? step.ifWin : won === 2 ? [] : (step.otherwise ?? []))) return false;
        push({ ...step, stage: 'end' });
      }
      if (step.kind === 'chooseOne') {
        const option = step.options[choices[chosen++]];
        if (!option || !add(option.steps)) return false;
      }
    }
    return true;
  };
  add(steps);
  return stages;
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

/** The first instruction of `kind` of a list of instructions, or undefined. */
export function instructionOf<K extends InstructionKind>(steps: Instruction[], kind: K): Extract<Instruction, { kind: K }> | undefined {
  return steps.find((s): s is Extract<Instruction, { kind: K }> => s.kind === kind);
}

/** The cards a draw instruction draws, before the clamp to the draw deck, or null for a count the player picks. */
export function drawWanted(
  count: DrawCount,
  facts: {
    anyCompleted: boolean;
    picked?: DownloadedCard | null;
    played?: DownloadedCard | null;
    reader?: TableReader;
    /** The played card's place, which an `instead` condition reads (#2874); none with no reader. */
    at?: ConditionAt;
  },
): number | null {
  if (count.kind === 'perMission') return facts.reader ? missionsCounted(facts.reader, count) : 0;
  if (count.kind === 'fixed' && count.instead && facts.reader && count.instead.while.holds(facts.reader, facts.at))
    return count.instead.count;
  if (count.kind === 'fixed') return !facts.anyCompleted && count.withoutCompleted !== undefined ? count.withoutCompleted : count.count;
  if (count.kind === 'pickedCost') return facts.picked ? Number(facts.picked.cost) || 0 : 0;
  if (count.kind === 'ifPicked')
    return downloadTakes(count, facts.picked) && (!count.andPlayed || downloadTakes(count, facts.played)) ? count.count : 0;
  return null;
}

/**
 * The most cards a download of `upTo` takes: with the missions of `reader` for a `perMission` count (#2022, #2877), and
 * `discarded` the cards the effect's discard took for a `perDiscarded` one (#2877).
 */
export const downloadMost = (upTo: DownloadCount, facts: { reader?: TableReader; discarded?: number }): number => {
  if (typeof upTo === 'number') return upTo;
  if (upTo.kind === 'perDiscarded') return facts.discarded ?? 0;
  return facts.reader ? upTo.each * missionsCounted(facts.reader, upTo.test) : 0;
};

/** The words of a download's count of 0 (#2022, #2877), which the panel shows as it ends the stage. */
export const downloadNoneText = (upTo: DownloadCount): string =>
  typeof upTo === 'object' && upTo.kind === 'perDiscarded'
    ? 'You discarded no card: nothing to download.'
    : typeof upTo === 'object' && upTo.test.completed === true && Object.keys(upTo.test).length === 1
      ? 'You command no completed mission: nothing to download.'
      : 'You command no such mission: nothing to download.';

/** The cards a draw of `wanted` takes from a draw deck of `deck` cards, the count clamped to `0..most`. */
export const drawUpToCount = (most: number, wanted: number, deck: number): number => Math.max(0, Math.min(Math.floor(wanted), most, deck));

/** The cards a hand instruction asks for: the instruction's number, or the whole hand when it holds fewer. */
export const handCount = (step: { count: number }, hand: number): number => Math.min(step.count, hand);

/** The cards of the hand a discard instruction may take (#1904): those that pass its test, or every card. */
export const discardableFromHand = <C extends { card?: DownloadedCard | null }>(of: Pick<FromHand, 'test'>, hand: C[]): C[] =>
  of.test ? hand.filter((c) => downloadTakes({ test: of.test! }, c.card)) : hand;

/**
 * Whether a first instruction that is no "may" has nothing in the hand to take, so the player may end it: an empty hand (#1808),
 * or a discard whose test no card of the hand passes (#2872, Trellium-D's "discard a non-personnel card" with only
 * personnel). "you may take that action even if it will have no effect" (Glossary › actions › Effects, p. 15).
 */
export const handHasNoneFor = <C extends { card?: DownloadedCard | null }>(lead: Instruction, hand: C[]): boolean => {
  const of = discardFromHandOf(lead);
  return hand.length === 0 || (!!of && !of.upToSource && !of.anyNumber && discardableFromHand(of, hand).length === 0);
};

/** The discard selector of an instruction that discards cards of the hand the player picks (#2353), or undefined. */
export const discardFromHandOf = (step: Instruction | undefined): FromHand | undefined =>
  step?.kind === 'discard' && step.of.kind === 'fromHand' ? step.of : undefined;

/** The cards an examine looks at: the instruction's number, or the whole draw deck when it holds fewer. */
export const examineCount = (step: Pick<ExamineDrawDeckInstruction, 'count'>, deck: number): number =>
  Math.max(0, Math.min(step.count, deck));

const words = (value: unknown): string[] =>
  String(value ?? '')
    .toLowerCase()
    .split('.')
    .map((k) => k.trim())
    .filter(Boolean);

/** Whether the examine may take `card`: every card for an instruction with no test, else a card that passes one of its tests. */
export function examineTakes(step: Pick<ExamineDrawDeckInstruction, 'test'>, card: DownloadedCard | null | undefined): boolean {
  return !step.test || downloadTakes({ test: step.test }, card);
}

/**
 * The most cards the examine may take: the fixed number, or one for each different title of the core with the keyword.
 * An examine that `leaves` cards for a later instruction takes no more than the `examined` cards it does not leave.
 */
export function examineTakeMax(
  step: Pick<ExamineDrawDeckInstruction, 'take' | 'leaves'>,
  facts: { coreCards?: CostCoreCard[] },
  examined = Infinity,
): number {
  const most = step.take.kind === 'fixed' ? step.take.count : keywordTitles(facts.coreCards ?? [], step.take.keyword);
  return step.leaves === undefined ? most : Math.max(0, Math.min(most, examined - step.leaves));
}

const keywordTitles = (coreCards: CostCoreCard[], keyword: string): number =>
  new Set(coreCards.filter((c) => c.keywords.includes(keyword)).map((c) => c.title.toLowerCase())).size;

/**
 * The fewest cards the examine takes of `examined`: one for a "take one" when a card may be taken, else none; for an
 * examine that `leaves` cards, exactly its most, or each card it may take when fewer.
 */
export const examineTakeMin = (
  step: Pick<ExamineDrawDeckInstruction, 'mustTake' | 'leaves' | 'test'>,
  examined: (DownloadedCard | null | undefined)[],
  max: number,
): number => {
  const takeable = examined.filter((c) => examineTakes(step, c)).length;
  if (step.leaves !== undefined) return Math.min(max, takeable);
  return step.mustTake && max > 0 && takeable > 0 ? 1 : 0;
};

/** The species of a card row, lowercased, each of a "Human/Vulcan" cell. */
const speciesWords = (card: DownloadedCard): string[] =>
  String(card.species ?? '')
    .toLowerCase()
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

/** Whether a row's instructions read the card of its `played` event (#2512): a `notSpeciesOfPlayed` download or an `andPlayed` draw. */
export const readsPlayedCard = (steps: readonly { kind: string }[]): boolean =>
  steps.some((s) => {
    const step = s as Instruction;
    return (
      (step.kind === 'download' && step.of.kind === 'test' && step.of.notSpeciesOfPlayed === true) ||
      (step.kind === 'draw' && step.count.kind === 'ifPicked' && step.count.andPlayed === true)
    );
  });

/** Whether a download may take `card`: it passes one of the tests. */
export function downloadTakes(of: { test: DownloadTest[] }, card: DownloadedCard | null | undefined): boolean {
  if (!card) return false;
  const type = String(card.type ?? '').toLowerCase();
  const title = rowCardTitleOf(card);
  const affiliation = String(card.affiliation ?? '').toLowerCase();
  const icons: string[] =
    String(card.icons ?? '')
      .toLowerCase()
      .match(/\[[a-z0-9]+\]/g) ?? [];
  // A keyword with a value ("Decay: 3.") counts as its name too, "decay", for "a Decay event" (#1960).
  const keywords = words(card.keywords).flatMap((k) => (k.includes(':') ? [k, k.slice(0, k.indexOf(':')).trim()] : [k]));
  const species = speciesWords(card);
  // The skills as words, the counts dropped, as `skillWordsOf` reads them.
  const skills = String(card.skills ?? '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  const passes = (t: DownloadTest): boolean =>
    (!t.titles || t.titles.includes(title)) &&
    (!t.names || t.names.includes(stripVersionSuffix(String(card.name ?? '')).toLowerCase())) &&
    (!t.types || t.types.includes(type)) &&
    (!t.notTypes || !t.notTypes.includes(type)) &&
    (!t.affiliations || t.affiliations.some((a) => affiliation.includes(a))) &&
    (!t.notAffiliations || !t.notAffiliations.some((a) => affiliation.includes(a))) &&
    (!t.icons || t.icons.some((i) => icons.includes(i))) &&
    (!t.allIcons || t.allIcons.every((i) => icons.includes(i))) &&
    (!t.notIcons || !t.notIcons.some((i) => icons.includes(i))) &&
    (!t.keywords || t.keywords.some((k) => keywords.includes(k))) &&
    (!t.species || t.species.some((sp) => species.includes(sp))) &&
    (!t.skills || t.skills.some((sk) => skills.includes(sk))) &&
    (!t.notKeywords || !t.notKeywords.some((k) => keywords.includes(k))) &&
    (!t.notSpecies || !t.notSpecies.some((sp) => species.includes(sp))) &&
    (!t.notSkills || !t.notSkills.some((sk) => skills.includes(sk))) &&
    (t.costAtLeast === undefined || (Number(card.cost) || 0) >= t.costAtLeast) &&
    (t.cost === undefined || (Number(card.cost) || 0) === t.cost) &&
    (t.costBelow === undefined || (Number(card.cost) || 0) < t.costBelow) &&
    (!t.unique || String(card.unique ?? '').toLowerCase() === 'y') &&
    (!t.notUnique || String(card.unique ?? '').toLowerCase() !== 'y') &&
    (!t.damage || isDamageCard(card)) &&
    (!t.commanderOf || t.commanderOf.some((ship) => isCommanderOf(String(card.keywords ?? ''), ship))) &&
    (!t.shipOf || t.shipOf.some((commander) => isCommanderOf(commander, title)));
  return of.test.some(passes);
}

/**
 * Where the played card stands (#1810): the mission slot and its instance id, for "at this mission", and (#2878) the ship
 * whose crew it joined, for "When you play this personnel aboard your ship".
 */
export interface PlayedAt {
  missionIndex?: number;
  id?: string;
  shipId?: string;
}

/** A ship of the player as a download destination (#1811): its instance id, its affiliation and its mission slot. */
export interface DownloadShip {
  id: string;
  affiliation: string;
  missionIndex: number;
}

/**
 * The ships a download may place its card aboard (#1811), the ships of the played card's mission slot first,
 * then the rest in slot order: for `'aboardShip'` the ships of its affiliation, for `'aboardThis'` the played ship
 * alone, and none otherwise.
 */
export function downloadPlaceShips<S extends DownloadShip>(to: DownloadTo, ships: S[], played: PlayedAt): S[] {
  if (to.kind !== 'aboardShip' && to.kind !== 'aboardThis') return [];
  if (to.kind === 'aboardThis') return ships.filter((s) => s.id === played.id);
  const affiliation = to.affiliation;
  if (affiliation === undefined) return [];
  const own = ships.filter((s) => s.affiliation.toLowerCase().includes(affiliation));
  return [...own.filter((s) => s.missionIndex === played.missionIndex), ...own.filter((s) => s.missionIndex !== played.missionIndex)];
}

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
  }
}
