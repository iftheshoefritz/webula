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
//   the Game (p. 6), "Shuffle your deck" (#2356, `game/instructions/shuffle.ts`): the hand joins through the move primitive, and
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
// - `removeDamage`: the verb remove damage (#2297, `game/instructions/removeDamage.ts`; Other Important Rules › Damage, p. 14): a
//   Damage card placed on the ship the order's card is aboard, to its owner's discard pile, a dilemma to the bottom of
//   the dilemma pile (#2019, B'Elanna Torres Straightforward Engineer). Its event is `damageRemoved`.
// - `take`: the verb take (#2360, `game/instructions/take.ts`) of the cards of its selector (`TakeOf`) into the hand, revealed to all
//   players (Glossary › discarding, p. 17), or into the draw deck: the cards of the discard pile the player picks that
//   pass a test (#2197, U.S.S. Phoenix), with a source after them (#2264, the bot's brig), or each card removed from
//   the game that passes it (#2282, Elder T'Pol). Its event is `taken`. A pick into the draw deck or onto its top is the
//   verb place (#2359).
// - `removeFromGame`: the verb remove from the game (#2297, `game/instructions/removeFromGame.ts`; Glossary › remove from the game,
//   p. 19) of the cards of its selector (`RemoveOf`): one dilemma with no card placed on it, in the core or placed on a
//   mission card of the player (#2013, Borg Nanoprobes); the top cards of the player's own dilemma pile, no pick (#2284,
//   Rayva Bureaucratic Ally); or the cards the stage's reveal revealed "this way" that have a copy beneath one of the
//   player's planet missions, no pick (#2308, Joachim Sensible Challenger); or the resolving event itself, no pick
//   (#2545, Common Purpose). Its event is `removedFromGame`, never `discarded`.
// - `nameCard`: a recorded name (#2024): a dilemma title, a dilemma or an event title, or the card title of a personnel
//   the player commands that passes a test, kept on the order's or the played card as its `named` until the card
//   moves or the order is executed again (Data From the City of Rateg, Roger Korby, the play of an event placed on a
//   mission card). A later row reads it (`namedHere` of `triggers/events/dilemmaRevealed.ts`); nothing else enforces it.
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
import type { AmountQuantity } from './modifiers/model';
import { missions, requiresSkill, type TableReader } from './tableView';
import type { DrawCount, DrawInstruction } from './instructions/draw';
import { isKnownInstruction, specOf } from './instructions';
import { coverUsers, words, type EventsInPlayOf, type ExamineOf, type FromHand } from './instructions/shared';
import type { ExchangeInstruction } from './instructions/exchange';
import type { RevealInstruction } from './instructions/reveal';
import type { ExamineDrawDeckInstruction, ExamineInstruction } from './instructions/examine';
import type { ShuffleInstruction } from './instructions/shuffle';
import type { DiscardInstruction } from './instructions/discard';
import type { KillInstruction } from './instructions/kill';
import type { DestroyInstruction } from './instructions/destroy';
import type { StopInstruction } from './instructions/stop';
import type { UnstopInstruction } from './instructions/unstop';
import type { LoseInstruction } from './instructions/lose';
import type { ForbidInstruction } from './instructions/forbid';
import type { ReturnInstruction } from './instructions/return';
import type { RemoveFromGameInstruction } from './instructions/removeFromGame';
import type { ScoreInstruction } from './instructions/score';
import type { CombatInstruction } from './instructions/combat';
import type { JoinInstruction } from './instructions/join';
import type { PreventEngagementInstruction } from './instructions/preventEngagement';
import type { FlipMissionInstruction } from './instructions/flipMission';
import type { BeginSegmentInstruction } from './instructions/beginSegment';
import type { FlipPileInstruction } from './instructions/flipPile';
import type { RestoreRangeInstruction } from './instructions/restoreRange';
import type { EndAttemptInstruction } from './instructions/endAttempt';
import type { UnrevealedDilemmaInstruction } from './instructions/unrevealedDilemma';
import type { ChangeDrawInstruction } from './instructions/changeDraw';
import type { ChangeSpendInstruction } from './instructions/changeSpend';
import type { PlayAsIfInHandInstruction } from './instructions/playAsIfInHand';
import type { NameCardInstruction } from './instructions/nameCard';
import type { RemoveDamageInstruction } from './instructions/removeDamage';
import type { ChooseValueInstruction } from './instructions/chooseValue';
import type { TakeInstruction } from './instructions/take';
import type { ModifyEffectInstruction } from './instructions/modify';
export {
  type DownloadInstruction,
  type DownloadPick,
  downloadMayTakeNone,
  downloadTakesCount,
  downloadPlayCost,
  downloadPlaceText,
  download,
  downloadEach,
  downloadWithUsedSkill,
  downloadSameAffiliationAsDiscarded,
  downloadCorresponding,
  downloadCostOfCardsOnThis,
  downloadCopyOfRevealed,
  downloadToDiscard,
} from './instructions/download';
import type { DownloadInstruction, DownloadPick } from './instructions/download';
import type { ChooseOneInstruction } from './instructions/chooseOne';
import type { SearchDilemmaPileInstruction } from './instructions/searchDilemmaPile';
import type { TakeNamedDilemmasInstruction } from './instructions/takeNamedDilemmas';
import type { PickedFromSourceOf, PlaceTo, PlaceInstruction } from './instructions/place';
export {
  type PlaceOf,
  type AtOneMissionOf,
  type ShipToShipOf,
  type PlacedShipCrewOf,
  type SelectedOf,
  type YourShipOf,
  type FromSourceOf,
  type RevealedThisWayOf,
  type HandPick,
  type PickedFromSourceOf,
  type UnchosenDilemmasOf,
  type PlaceTo,
  type AboardShipTo,
  type HeadquartersTo,
  type BeneathPickedMissionTo,
  type ShipRowTo,
  type PlaceInstruction,
  beneathPickedMission,
  bottomFromHand,
  fromHandOnThis,
  overcomeDilemmaToPile,
  facedDilemmaBeneathMission,
  facedDilemmaOvercome,
  revealedBeneathMission,
  unchosenOnThis,
  unchosenTypeTakes,
  discardAwayTeamHere,
  fromBotBrigPerUser,
  eventInPlayToDeck,
  fromDiscardToDeck,
  fromCompletedMissionToDiscard,
  setAsideOnTop,
  topOnThis,
  beneathMission,
  fromDiscardToDeckTop,
  equallyFromDiscardToDeckTop,
  fromDiscardToDeckBottom,
  placeShip,
  placeNeedsNoPick,
} from './instructions/place';

// The data half of the moved instruction kinds (#3219), re-exported so that no file that imports from here changes.
export {
  type DrawCount,
  type DrawInstead,
  type DrawInstruction,
  draw,
  drawUpTo,
  drawPersonnelCost,
  drawIfPicked,
  drawPickedCost,
  eachPlayerDraws,
  drawPerMission,
  drawPerUser,
  drawPerStaffedShipHere,
  drawPerCommanded,
  drawPerDifferentCommanded,
  drawPerAffiliationCommanded,
  drawPerDiscardCard,
  drawPerPick,
  drawForSetAside,
} from './instructions/draw';
export { coverUsers, type EventsInPlayOf, type ExamineOf, type FromHand, type ShownCount } from './instructions/shared';
export {
  type DiscardOf,
  type DrawDeckBottomDiscard,
  type DrawDeckTopDiscard,
  type DiscardInstruction,
  discardFromHand,
  discardRandomFromHand,
  discardTopByDownloadedCost,
} from './instructions/discard';
export { type KillOf, type KillPickedOf, type KillInstruction, kill, killRandom, killThis } from './instructions/kill';
export {
  type DestroyOf,
  type DestroyInstruction,
  destroyEvent,
  destroyEvents,
  destroyThis,
  destroyNeedsNoPick,
} from './instructions/destroy';
export { type StopInstruction, stopEachUser, stopEventSubject, stopThis, stopRandomPresent } from './instructions/stop';
export { type UnstopInstruction, unstop } from './instructions/unstop';
export {
  type LoseInstruction,
  type LoseCharacteristicInstruction,
  type LoseRequirementSkillInstruction,
  namedCannotUseUntilTurnEnd,
  subtractRequirementSkill,
} from './instructions/lose';
export {
  type ForbidInstruction,
  type ForbidStopInstruction,
  type PickedPersonnelOf,
  type ForbidRandomSelectionInstruction,
  type ForbidAttemptInstruction,
  type ForbidCombatInstruction,
  cannotAttemptEventMissionThisTurn,
  cannotBeginCombatThisTurn,
} from './instructions/forbid';
export { type ReturnOf, type ReturnInstruction, returnEvent, returnRandomPresent } from './instructions/return';
export {
  type RemoveOf,
  type RemoveFromGameInstruction,
  removeFromDiscardUpTo,
  removeEachFromDiscard,
  removeDilemmaFromGame,
  removeThisFromGame,
  removeSourceFromGame,
  removeEventSubjectFromGame,
  removeTopDilemmasFromGame,
  removeRevealedDilemmasFromGame,
} from './instructions/removeFromGame';
export { type ScoreInstruction, score, losePoints, scorePerPick, scorePerUserSpecies } from './instructions/score';
export { type RevealInstruction, revealCards } from './instructions/reveal';
export {
  type ExamineTakeCount,
  type ExamineRest,
  type ExamineDrawDeckInstruction,
  type ExamineInPlaceInstruction,
  type ExamineInstruction,
  examineOf,
  examinesDrawDeck,
  examineCount,
  examineReplace,
  examineDilemmaPileReplace,
  examineCards,
} from './instructions/examine';
export {
  type ShuffleInstruction,
  shuffle,
  shuffleHandIntoDeck,
  mayShuffleHandIntoDeckUnless,
  shuffleDilemmaPile,
} from './instructions/shuffle';
export { type CombatInstruction, beginCombat, beginEngagement } from './instructions/combat';
export { type JoinInstruction, joinEngagement } from './instructions/join';
export { type PreventEngagementInstruction, preventEngagement } from './instructions/preventEngagement';
export { type FlipMissionInstruction, flipThisMission } from './instructions/flipMission';
export { type BeginSegmentInstruction, beginDiscardKeepingAnyHand } from './instructions/beginSegment';
export { type FlipPileInstruction, flipDilemmaPile } from './instructions/flipPile';
export { type RestoreRangeInstruction } from './instructions/restoreRange';
export { type EndAttemptInstruction, endAttemptReturningStack } from './instructions/endAttempt';
export {
  type UnrevealedDilemmaInstruction,
  preventAndOvercomeUnrevealed,
  unrevealedToStackBottom,
  shuffleAndReplaceStack,
} from './instructions/unrevealedDilemma';
export { type ChangeDrawInstruction, changeDraw } from './instructions/changeDraw';
export { type ChangeSpendInstruction, changeSpend, maySpendIfCommands } from './instructions/changeSpend';
export { type PlayAsIfInHandInstruction, playFromDiscardAsIfInHand } from './instructions/playAsIfInHand';
export { type NameableCardType, type NameCardOf, type NameCardInstruction, nameCard } from './instructions/nameCard';
export { type RemoveDamageInstruction, removeDamage } from './instructions/removeDamage';
export {
  type ChooseValueOf,
  type SkillOfPersonnel,
  type ChooseValueInstruction,
  chooseSkill,
  chooseAffiliation,
} from './instructions/chooseValue';
export {
  type TakeOf,
  type TakeTo,
  type TakeInstruction,
  fromDiscardToHand,
  fromDiscardIntoDeck,
  removedToDeck,
  fromDiscardOrBotBrigToHand,
} from './instructions/take';
export { type ModifyOf, type ModifyEffectInstruction, pickedAttributeChangesOf, addToCombatTotal } from './instructions/modify';
export { type ChooseOneOption, type StopOneCost, type OptionCost, type ChooseOneInstruction, chooseOne } from './instructions/chooseOne';
export { type SearchDilemmaPileInstruction, searchDilemmaPile } from './instructions/searchDilemmaPile';
export { type TakeNamedDilemmasInstruction, takeNamedDilemmas } from './instructions/takeNamedDilemmas';
export {
  type ExchangePlace,
  type ExchangeFilter,
  type ExchangeSide,
  type ExchangeInstruction,
  type PresentExchangeInstruction,
  type HandBeneathExchangeInstruction,
  exchangeWithPileTop,
  exchangeWithDualUnder,
  exchangeDiscardWithDeck,
  exchangeWithTop,
  exchangePersonnelFromHand,
  exchangePresentWithAnotherMission,
  exchangePresentForSameCost,
  exchangePresentWithDiscard,
  exchangeHandForBeneath,
  exchangeTopForBeneath,
  exchangeHandWithDiscard,
  exchangeThisWithDiscard,
  exchangeAffiliationOf,
  exchangeKeywordTakes,
  exchangeNeedsNoPick,
} from './instructions/exchange';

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

/** "A card that has a cost of 4 or more", as a download, a discard or a win involving cards tests it (#1904, #2651). */
export const COST_4_OR_MORE: DownloadTest[] = [{ costAtLeast: 4 }];

/**
 * A selector of cards that a row names (#2315), read by the interpreter when the stage runs (`selectedCardsOf`,
 * `game/instructions/stop.ts`):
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

/** Whether the picked `cards` keep the download's `pick` rule (#2876), with `cardsInHand` the cards of the hand. */
export function downloadPickAllows(pick: DownloadPick | undefined, cards: readonly DownloadedCard[], cardsInHand: number): boolean {
  if (!pick) return true;
  if (pick.totalCostAtMostCardsInHand && cards.reduce((sum, c) => sum + (Number(c.cost) || 0), 0) > cardsInHand) return false;
  if (pick.differentTitles && new Set(cards.map((c) => rowCardTitleOf(c))).size !== cards.length) return false;
  return !pick.differentSpecies || eachDifferentSpecies(cards);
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
  // With `aboardShipAtSpaceMission` (#3274), only the crews of the ships the player commands at space missions: Tarquin
  // Lonely Exile's "one of your personnel aboard your ship at a space mission".
  | { kind: 'commandedPersonnel'; aboardShipAtSpaceMission?: true }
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
      return source.aboardShipAtSpaceMission ? 'your personnel aboard your ships at space missions' : 'the personnel you command';
    case 'drawnDilemmas':
      return 'the dilemmas you drew';
    case 'core':
      return 'your core';
    case 'onYourEvents':
      return source.text;
  }
};

/** Whether a pick keeps the balance of `equallyOf` (#2620): as many of its cards pass the test as do not. */
export const equallySplit = (of: Pick<PickedFromSourceOf, 'equallyOf'>, cards: readonly { card?: DownloadedCard | null }[]): boolean =>
  !of.equallyOf || cards.filter((c) => downloadTakes({ test: of.equallyOf! }, c.card)).length * 2 === cards.length;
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
/**
 * "subtract up to `upTo` dilemmas from the number of dilemmas you may draw and add that same number to the total cost you
 * may spend on dilemmas" (#2152, #2333): a pick off the draw, and the spend changed by what the draw lost, one stage.
 */
export const drawToSpend = (upTo: number): [ChangeDrawInstruction, ChangeSpendInstruction] => [
  { kind: 'changeDraw', n: -upTo, upTo: true },
  { kind: 'changeSpend', n: 1, perDrawLost: true },
];
/** The k of an `upTo` change of the draw (#2152): the player's pick, clamped to `0..upTo` and to the attempt's draw. */
export const drawToSpendCount = (upTo: number, wanted: number, draw: number): number =>
  Math.max(0, Math.min(Math.floor(wanted), upTo, draw));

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
 * Whether an instruction runs on its own, with no input of the player, so it joins the stage of the instruction before it.
 * Each kind answers from its module (#3219); a kind of a saved game that the code no longer knows is not automatic.
 */
export const isAutomaticInstruction = (step: Instruction): boolean => isKnownInstruction(step) && specOf(step).follows(step);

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

/** The first instruction of `kind` of a list of instructions, or undefined. */
export function instructionOf<K extends InstructionKind>(
  steps: readonly Instruction[],
  kind: K,
): Extract<Instruction, { kind: K }> | undefined {
  return steps.find((s): s is Extract<Instruction, { kind: K }> => s.kind === kind);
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
