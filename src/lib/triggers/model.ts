// The triggers (#1903, part 1 of #1867): a card text that waits for an event of the game, "When you complete a
// mission, score 5 points", "When this personnel is killed, …". This file holds the game-event vocabulary and the
// kind of a trigger row, plain data like the modifier rows (`src/lib/modifiers/model.ts`), so the card definitions
// (`src/lib/cards/`) and the helpers of `titles/` build their rows from it with no import of `index.ts`, the registry.
//
// A game event is read from one log entry of the practice table and the table it left (`gameEventsOf` in
// `src/app/decks/practice/gameEvents.ts`), and the offers are derived from the log, never stored
// (`pendingTriggersOf` in `src/app/decks/practice/triggers.ts`). It imports no React and no reducer.

import type { TimingEvent } from '../cards/model';
import type { CardSelector, DiscardOf, Instruction, ExamineOf, ExchangePlace, PlaceTo, RemoveOf, TakeTo } from '../effectSteps';
import type { CostTurnPlay } from '../costModels/model';
import type { Cost } from '../costSteps';
import type { Condition, MissionQuery, TableView, ViewCard, ViewMission, ViewTableCard } from '../tableView';
import type { UseLimit } from '../useLimit';

/** A card an event names: its display name as the log keeps it, and its instance id where the table still holds it. */
export interface GameEventCard {
  id?: string;
  name: string;
}

/** The segments of a turn, as `TurnSegment` of the practice table names them. */
export type GameEventSegment = 'playAndDraw' | 'orders' | 'discard';

/** Where a played card landed. */
export type PlayedPlace = 'awayTeam' | 'crew' | 'shipRow' | 'core' | 'missionCard' | 'placed' | 'resolving' | 'other';

/**
 * One event of the game, with its subjects:
 * - `played`: a play of the player's: the card, its lowercased type, the traits a standing rule tests (absent in an
 *   entry from before #1703), and where it landed. An interrupt's play gives it too (#2520), in the resolving zone,
 *   whether it is played by an order, as a response from the hand or as an attempt ability: "Interrupts have no cost."
 *   (Types of Cards › Interrupt, p. 5);
 * - `aboutToPlay` (#2057): the play of a card that enters play (a personnel, a ship, an equipment, an event that plays in
 *   the core or on a card), pending (`TableState.heldPlay`): its cost is paid (step 4) and the card is not in play yet.
 *   It carries what `played` carries, the place the player dropped it on, so one filter reads both. The prevents of
 *   steps 5–6 answer it; Skip or Pass then lands the card (step 7), and its `played` event follows (steps 8–9). Only a
 *   play that a row of this kind answers is held, so with none every play lands at once, as before;
 * - `drew`: cards into the hand, from the draw deck (`opening` for Draw 7), by the manual Draw or by a card's verb draw
 *   (#2355, `drewEventsOf`). No row listens yet;
 * - `aboutToDrawCard` (#2439): the counter draw, "You may pay one counter to draw a card." (Play and Draw Cards, p. 8),
 *   held before its card moves (`TableState.heldDraw`) while a "When you spend 1 counter to draw a card" row listens: the
 *   held `draw` entry gives it in place of `drew`. A free draw (Draw 7, a card's verb draw) gives none. Not
 *   `aboutToDrawDilemmas`;
 * - `attemptStarted`: the mission slot, the ship at a space mission, the attempting personnel; `bot` in a bot game;
 * - `aboutToDrawDilemmas`: step 2.a of an attempt (#2151), "When . . . about to draw dilemmas", after the start and
 *   before any dilemma is drawn for it: the slot, the ship, the attempting personnel, the attempt's draw and spend as
 *   they stand now, and `bot` in a bot game. No entry gives it: the window is derived from the table
 *   (`aboutToDrawEventOf`), and a 2.a response's `changeDraw` or `changeSpend` changes the numbers the draw then uses;
 * - `missionCompleted`: the slot, its quadrant, its type and its requirements, and the personnel involved;
 * - `attemptFailed`: an attempt ended with its mission not completed (#2195), 5.c: "If he or she cannot, all of the
 *   personnel involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt
 *   fails" triggers process." (Rulebook v4, Glossary › attempting missions, p. 16). The slot and the personnel
 *   involved, found by the instance ids the entry recorded wherever they are now. They are its subjects, so a `self`
 *   row reads "involving this personnel". A `stopped` (not by a dilemma) of the 5.c stop follows it;
 * - `aboutToFail`: the fail of the attempt in progress and its stop, pending (#2196), while the attempt is failing
 *   (`Attempt.failing`): the slot, `cards`, the personnel the stop of 5.c would stop, less those a prevent took out ("he
 *   is not stopped"), and `involved`, every unstopped personnel of the attempting row. The "When … about to fail a
 *   mission attempt" responses answer it, before the stop, and no `stopped` subscriber hears it. No entry gives it
 *   (`aboutToFailEventOf`);
 * - `checkingRequirements`: step 5.b of the attempt in progress (#2672), "b. "(When/While) . . . checking . . . mission
 *   requirements" triggers process and may be used until the end of the mission attempt." (Rulebook v4, Glossary ›
 *   attempting missions, p. 16): the stack of an attempt in `'face'` is empty, the attempt is not failing, its mission
 *   is not completed and some attempting personnel is unstopped. The slot, the ship at a space mission, the unstopped
 *   attempting personnel, its subjects, and `skills`, the skills the mission's requirements name as the cards in play
 *   and the subtractions of this attempt leave them. No entry gives it (`checkingRequirementsEventOf`);
 * - `dilemmasDrawn`: step 2.c, dilemmas drawn for an attempt: the bot's draw at Start (`bot`), or, in a solo game
 *   (#2657), the player's whole draw in the choice, once it is done and before 2.d forms the stack, with the slot and
 *   the dilemmas drawn. No entry gives the solo one: the window is derived from the table (`drawnDilemmasEventOf`);
 * - `dilemmasChosen`: step 2.e of an attempt (#2176), "When . . . (choose/chosen) dilemmas", once 2.d formed the stack
 *   and "places the rest face up on the bottom of the dilemma pile" (Rulebook v4, Glossary › attempting missions,
 *   p. 16): the slot, the chosen dilemmas (the stack) and the unchosen ones, found by the instance ids the entry
 *   recorded wherever they are now, and `bot` in a bot game. A solo game's move to facing gives it, and a bot's Start;
 * - `dilemmaRevealed`: the top card of the facing stack turned face up, its type, the kept picks, its card title
 *   (`rowCardTitleOf`, lowercased) and the attempted mission's slot; in a bot attempt, `revealed`, the dilemmas the
 *   attempt revealed so far, in order, this one last (#2140), and `facing`, the personnel unstopped in its reveal
 *   snapshot (`RevealSnapshot.personnel`), who face it whatever stops them later (#2141). They are subjects of the
 *   event with the dilemma, so a `self` row of a personnel listens to the dilemmas it faces;
 * - `aboutToRevealDilemma`: step 3.b of a bot attempt (#2186), "When . . . dilemma . . . about to (be) reveal(ed)",
 *   while the top card of the stack is face down and not yet revealed: that card by its instance id alone (the player
 *   has not seen it, so no offer and no log names it), the slot, the ship at a space mission, and the unstopped
 *   attempting personnel, its subjects. No entry gives it: the window is derived from the table
 *   (`aboutToRevealEventOf`), and a press of Reveal declines its offers;
 * - `aboutToFaceDilemma`: step 3.g of a bot attempt (#2185), "When . . . about to face . . . dilemma", after the cost
 *   check of 3.f and before the first action of the revealed dilemma: the dilemma, the slot, the ship at a space
 *   mission, the unstopped attempting personnel about to face it, and `faced`, its place among the dilemmas the attempt
 *   faces (1 for the first; a dilemma prevented, returned or overcome unfaced does not count). No entry gives it: the
 *   window is derived from the table (`aboutToFaceEventOf`), and its offers stand at the flip that revealed the dilemma.
 *   `dilemmaType` is the dilemma's `dilemmatype`, lowercased ("d" for a dual dilemma), and `underUnfaced` the dilemmas
 *   beneath the attempted mission that no attempt faced this turn, each with its type (#2187, Telle Macet's Aide);
 * - `dilemmaResolved`: the bot's Resolve of a revealed dilemma;
 * - `facingDilemma`: a moment of the facing of a revealed dilemma, between two of its actions in a bot's stepped
 *   Resolve (#2075): the dilemma, the mission slot and the unstopped personnel facing it, the "When … facing a
 *   dilemma" responses' moment ("2. Execute Orders" › "Facing Dilemmas", p. 11: "only before or after any of these
 *   actions, not in the middle of one");
 * - `aboutTo`: a pending action of a dilemma in a bot's stepped Resolve (#2076), the next of its list after the
 *   progress, which has not happened: the op (`stop`, `kill`, `brig`, or a place's), its personnel, the dilemma, the
 *   mission slot and the action's index in the dilemma's list. The "When … is about to be …" responses wait for it, and
 *   no subscriber of `stopped`, `killed` or `brigged` hears it. "In the case of dilemmas, "prevent" response actions
 *   can be taken before or after any action of the dilemma" (Glossary › actions › Response actions, p. 15);
 * - `dilemmaOvercome`: a dilemma overcome (#2168, part A of #2087), once it is beneath the attempted mission: "4. Overcoming
 *   Dilemmas a. After all dilemma actions are processed, if the Active Player has not been instructed to place it
 *   somewhere, it is overcome." (Rulebook v4, Glossary › attempting missions, p. 16). The dilemma, the mission slot,
 *   `how` (`OvercomeHow`), `prevented`, the card that prevented it, and, for a bot's Resolve, the personnel its ops
 *   killed and stopped, by name. A dilemma placed anywhere else gives none;
 * - `aboutToOvercome`: the overcome of the faced dilemma, pending (#2170, part C of #2087): "When … about to be
 *   overcome" responses answer it, and one may place the dilemma elsewhere instead, so that it is not overcome. In a bot
 *   game, while the next action of the dilemma's Resolve is its `overcome`; in a solo game, while the attempt faces the
 *   face-up top dilemma of the stack, before the player moves it. The dilemma, the mission slot, `bot` in a bot game, and
 *   `action`, the index of the overcome in the dilemma's list (0 in a solo game). No entry gives it
 *   (`aboutToOvercomeEventOf`);
 * - `aboutToReturn`: the return of the faced dilemma to the dilemma pile, pending (#2491): "When a dilemma is about to be
 *   returned to a dilemma pile during a mission attempt in which it was faced", and a response may place it elsewhere
 *   instead. Only in a bot game, while the next action of the dilemma's Resolve is its own `return`: in a solo game the
 *   player moves the dilemma by hand. The dilemma, the mission slot, `action`, the index of the return in the
 *   dilemma's list, and `personnel`, the unstopped personnel facing it (#2621), as `facingDilemma` lists them. No entry
 *   gives it (`aboutToReturnEventOf`);
 * - `stopped`, `killed`, `brigged`: the personnel, and whether a dilemma did it. Only a dilemma Resolve's `kill` is a
 *   kill: a drag to the discard pile is not. One of a bot's Resolve names the dilemma (#2166), by the instance id its
 *   entry records; an entry of a save from before #2166 records none for a dilemma resolved at one press;
 * - `commandLost`: the player's personnel an opponent took command of (#2452), from a dilemma Resolve's `takeCommand`
 *   op alone: "It is possible for an opponent to take command of one of your cards during a game. … You remain the
 *   owner of a card for the entire game" (Play and Draw Cards › Important Game Terms, p. 9). The cards, the dilemma
 *   that did it, and `owner`, the side of the cause: `'bot'`, because a bot's Resolve plays the bot's pile. A stop is
 *   not a loss of command: "When your card is stopped, you do not "lose command" of that card." (Glossary › stopped,
 *   p. 19);
 * - `shipMoved`: a ship of the player's moved by the Move a Ship order (#2153), after it is at its destination: the
 *   ship, and the mission it left and the one it reached, each with its quadrant and whether it is a headquarters.
 *   A ship moved as a fix of the table gives none (`shipMovedEvents` in `gameEvents.ts`);
 * - `combatBegan`, `combatResult`, `combatEnded`: a combat a card's text began (#2649, Other Important Rules › Combat,
 *   pp. 13–14), read back from the records of its effect (`combatEventsOf` in `gameEvents.ts`): the mission, the group's
 *   ship for a crew, and the personnel involved; the totals, who won and the begin's personnel, "When you win combat …"
 *   (#2651, Call to Arms and The Warrior's Anthem listen; Ja'chuq, #2734); and the involved personnel at the end, which a `stopped` of
 *   their stop follows;
 * - `engagementBegan`, `engagementResult`, `engagementEnded`: an engagement between ships a card's text began (#2650,
 *   Other Important Rules › Engagements, p. 14), read back from the same records: the mission, the involved ships and
 *   the personnel aboard; the totals, who won and the begin's ships and personnel (Call to Arms listens, #2651; Ja'chuq, #2734); and the
 *   involved ships and personnel at the end, which a `stopped` follows. A combat gives no engagement event, nor an
 *   engagement a combat event;
 * - `inCombat`: a combat a card's text began is in progress and has no result yet (#2655), "When your … personnel is in
 *   combat": the mission, the group's ship for a crew, and the personnel the begin involved still in play. No entry
 *   gives it: the window is derived from the table (`inCombatEventOf`), and a use there adds to the total the result
 *   reads, so it closes at the result;
 * - `exchanged`: an exchange of the verb `exchange` (#2303, Glossary › exchange, p. 17), once both cards moved: the
 *   original cards, from `originalPlace`, and their replacements, from `replacementPlace` (an `ExchangePlace` kind each),
 *   each with its instance id where the table still holds it at its new place. A replacement the record does not name,
 *   the top card of the draw deck taken into hand (as a draw names none), is absent. An exchanged card is not played
 *   (Glossary › play and place, p. 18), so it gives no `played`. The Trial Never Ended's overcome of the replacement
 *   (`dilemmaOvercome`, `how: 'exchanged'`) follows it;
 * - `placed`: a place of the verb `place` (#2316, Glossary › play and place, p. 18), once its cards moved: the cards,
 *   each with its instance id where the table still holds it at its new place, and the `PlaceTo` kind they went to,
 *   with the mission's slot for a place beneath a mission, aboard a ship there or on its ship row (#2347). The cards of
 *   the hand on the bottom of the draw deck (#2354) are the bottom cards of the deck, as many as the record counts. The
 *   cards of the discard pile into the draw deck or on its top (#2359) are in the draw deck. A placed card is not played, so it gives no `played`. No row
 *   listens yet;
 * - `taken`: a take of the verb `take` into the hand (#2360), read back from its record (`takenEventsOf` in
 *   `gameEvents.ts`): the cards, each with its instance id where the hand holds it. A card taken from the discard pile
 *   is revealed to all players (Glossary › discarding, p. 17), so the event names it. The hand is not in play, so it is
 *   not `placed`; the take into the draw deck (#2282) wrote the record of a place there, so it gives `placed`. A take of
 *   no card gives none. No row listens yet;
 * - `aboutToTake` (#2439): a take of the verb `take` from the discard pile into the hand, before its cards move, one
 *   event for each picked card of the discard pile, with its lowercased type (`aboutToTakePreventsOf` in `triggers.ts`). The take verb applies
 *   the prevents of its rows itself, as the take runs inside an effect, where no offer stands; no entry gives it;
 * - `cardsExamined`, `cardsRevealed`: a use of the verb `examine` or `reveal` (#2307, Glossary › examine, p. 17, and ›
 *   reveal, p. 19), once per use, read back from its record (`shownEventsOf` in `gameEvents.ts`): the selector's kind
 *   (`from`) and how many cards were shown. An examine is shown to the player alone, so its event carries a count and,
 *   where the record has them, ids, never a name of a bot's dilemma (#1561); a reveal is shown to all, and its event
 *   names the cards. Not the bot attempt's `dilemmaRevealed`, the flip of the dilemma stack (3.c). No row listens yet;
 * - `destroyed`, `discarded`: a use of the verb `destroy` or `discard` (#2329, Play and Draw Cards › Important Game
 *   Terms, p. 9), read back from its record (`destroyedEventsOf`, `discardedEventsOf` in `gameEvents.ts`): the cards
 *   destroyed, each with its instance id where the discard pile holds it, and the count of the cards discarded with
 *   the `DiscardOf` kind they came from, named where the record names them, for the top of the draw deck (#2958,
 *   Four of Twelve Standardization Drone, Tajor); or (#2353) from the `hand`, the player's pick,
 *   named as its record names them: Glossary › discarding (p. 17), "cards are discarded one at a time so all players
 *   can see what is being discarded". The kill of the verb `kill` is `killed`;
 * - `returned`: a use of the effect verb `return` (#2553), read back from its record (`returnedEventsOf` in
 *   `gameEvents.ts`): the events returned to their owner's hand, each with its instance id where the hand holds it. A
 *   cost's return gives none. No row listens yet;
 * - `removedFromGame`: a use of the verb `removeFromGame` (#2297, Glossary › remove from the game, p. 19), read back
 *   from its record (`removedFromGameEventsOf` in `gameEvents.ts`): the cards removed, each with its instance id where
 *   the discard pile holds it flagged, and the `RemoveOf` kind they came from, or `instead` for a prevent's
 *   removal in a dilemma's place (#2868), or `dilemma` for a dilemma's own removal (#2974). A card removed from the game is placed in no discard pile, so it gives no
 *   `discarded`. No row listens yet;
 * - `damageRemoved`: a use of the verb `removeDamage` (#2297, Other Important Rules › Damage, p. 14), read back from its
 *   record (`damageRemovedEventsOf`): the Damage card, with its instance id where the discard pile or the dilemma pile
 *   holds it, the ship it left, and where it went. A removal that took no card gives none. No row listens yet;
 * - `downloaded`: a use of the verb `download` (#2357, Play and Draw Cards › Important Game Terms, p. 9: "you may search
 *   your deck for that card and put that card into play (or, if stated, into your hand)"), read back from its record
 *   (`downloadedEventsOf` in `gameEvents.ts`): the cards, each with its instance id where the place holds it, and where
 *   they went (`DownloadedTo`, #2358). A download with `play` gives `played` as well, from the move of its play;
 * - `shuffled`: a use of the verb `shuffle` (#2356, Setting Up the Game, p. 6: "Shuffle your dilemma pile … Shuffle your
 *   deck"), read back from its record (`shuffledEventsOf` in `gameEvents.ts`): the pile shuffled, and whether the hand
 *   joined the draw deck before it. No row listens yet;
 * - `skillGained`: a use of the verb `gain` of an attempt ability (#2331, Play and Draw Cards › Skills, p. 9), read
 *   back from its `attemptAbilityUsed` entry: the personnel, with its instance id where the table still holds it, and
 *   the skill it gained, and whether it had the skill already (`alreadyHad`, #2974);
 * - `unstopped`: a use of the verb `unstop` (#2347, Glossary › stopped, p. 19), read back from its record
 *   (`stoppedEventsOf` in `gameEvents.ts`): the personnel unstopped, each with its instance id where the table still
 *   holds it. Not the unstop of every stopped card at the end of the turn. No row listens yet;
 * - `turnStarted` (the first turn too, at Draw 7), `segmentStarted`, `segmentEnded`;
 * - `turnEnding`: the turn `turn` came to its discard segment, where "at the end of this turn" actions are done
 *   before the turn ends and stopped cards unstop (#1946; rulebook v4, "3. Discard Excess Cards", p. 13).
 */
export type GameEvent = GameEventBody & {
  /** The step of the rulebook's timing sequences the event is (#2005); `gameEventsOf` sets it, `stepOfEvent` gives it. */
  step?: TimingEvent;
};

/**
 * Where a download put its cards (#2357, #2358): the hand, the top of the draw deck, the away team of a mission's spend,
 * a ship's crew (with or without `play`), the core, the discard pile, on a card, present with a card, or beneath a
 * mission (#2538).
 */
export type DownloadedTo =
  'hand' | 'drawDeckTop' | 'awayTeam' | 'aboard' | 'core' | 'discardPile' | 'on' | 'presentWith' | 'beneathMission';

type GameEventBody =
  | {
      kind: 'played';
      card: GameEventCard;
      type: string;
      traits?: CostTurnPlay;
      place: PlayedPlace;
      missionIndex?: number;
      shipId?: string;
      // `attempt` (#2950): the attempt in progress at the play, as a stop's (#2643), so a row hears a play "if this
      // personnel is attempting a mission" (K'rad). Absent outside an attempt.
      attempt?: { missionIndex: number; shipId?: string };
    }
  | {
      kind: 'aboutToPlay';
      card: GameEventCard;
      type: string;
      traits?: CostTurnPlay;
      place: PlayedPlace;
      missionIndex?: number;
      shipId?: string;
    }
  | { kind: 'drew'; count: number; opening?: true }
  | { kind: 'aboutToDrawCard'; count: number }
  | { kind: 'attemptStarted'; missionIndex: number; shipId?: string; personnel: string[]; bot?: true }
  | {
      kind: 'aboutToDrawDilemmas';
      missionIndex: number;
      shipId?: string;
      personnel: GameEventCard[];
      draw: number;
      spend: number;
      bot?: true;
    }
  | {
      kind: 'missionCompleted';
      missionIndex: number;
      quadrant: string;
      type: string;
      requirements: string;
      involved: string[];
      // The cover of the completion (#2262): who used which skills to meet the requirements, and the index of the met
      // branch among `parseRequirementBranches(requirements)` when there is more than one. Absent: an entry from before.
      usedSkills?: SkillUse[];
      branch?: number;
      // (#2643) A completion during an attempt there: how many unstopped personnel the attempt began with (1.b of
      // Glossary › attempting missions, p. 16). Absent: no attempt, or an entry from before.
      began?: number;
      // (#2671) A completion during an attempt there: the ids of the player's personnel who became stopped during that
      // attempt, stopped at its end and not as it began. Absent: no attempt, or an entry from before.
      stoppedDuring?: string[];
    }
  // `began` (#2643) and `stoppedDuring` (#2671): as the completion's. A fail's are read after the stop of 5.c, so they
  // hold the personnel it stopped.
  | { kind: 'attemptFailed'; missionIndex: number; involved: GameEventCard[]; began?: number; stoppedDuring?: string[] }
  | { kind: 'checkingRequirements'; missionIndex: number; shipId?: string; personnel: GameEventCard[]; skills: string[] }
  | { kind: 'aboutToFail'; missionIndex: number; cards: GameEventCard[]; involved: GameEventCard[] }
  | { kind: 'dilemmasDrawn'; count: number; bot?: true; missionIndex?: number; dilemmas?: GameEventCard[] }
  | { kind: 'dilemmasChosen'; missionIndex: number; chosen: GameEventCard[]; unchosen: GameEventCard[]; bot?: true }
  | {
      kind: 'dilemmaRevealed';
      dilemma: GameEventCard;
      dilemmaType: string;
      picks: string[][];
      cardTitle?: string;
      missionIndex?: number;
      revealed?: RevealedDilemmaFacts[];
      facing?: GameEventCard[];
    }
  | { kind: 'aboutToRevealDilemma'; dilemma: GameEventCard; missionIndex: number; shipId?: string; personnel: GameEventCard[]; bot: true }
  | {
      kind: 'aboutToFaceDilemma';
      dilemma: GameEventCard;
      missionIndex: number;
      shipId?: string;
      personnel: GameEventCard[];
      faced: number;
      bot: true;
      dilemmaType?: string;
      underUnfaced?: (GameEventCard & { dilemmaType: string })[];
    }
  | { kind: 'dilemmaResolved'; dilemma: GameEventCard }
  | { kind: 'facingDilemma'; dilemma: GameEventCard; missionIndex: number; personnel: GameEventCard[] }
  | {
      kind: 'dilemmaOvercome';
      dilemma: GameEventCard;
      missionIndex: number;
      how: OvercomeHow;
      prevented?: string;
      killed?: string[];
      stopped?: string[];
    }
  | { kind: 'aboutToOvercome'; dilemma: GameEventCard; missionIndex: number; action: number; bot?: true }
  | { kind: 'aboutToReturn'; dilemma: GameEventCard; missionIndex: number; action: number; personnel: GameEventCard[] }
  // `attempt` (#2643): the attempt in progress at the stop, its slot and its ship, so a row hears a stop "while
  // attempting a mission". Absent outside an attempt, and on the stop of a fail (5.c), which comes after it ended.
  | (PersonnelRemovedEvent<'stopped'> & { attempt?: { missionIndex: number; shipId?: string } })
  // `attempt` (#2882, #2866): as a stop's, the attempt the dilemma's kill came from, so a row reads "present" there (William T.
  // Riker Skilled Commander, Laavros Kreetassan Civil Servant), the killed personnel being in the discard pile by then.
  | (PersonnelRemovedEvent<'killed'> & { attempt?: { missionIndex: number; shipId?: string } })
  | PersonnelRemovedEvent<'brigged'>
  | (PersonnelRemovedEvent<'commandLost'> & { owner: 'player' | 'bot' })
  | {
      kind: 'aboutTo';
      op: AboutToOp;
      cards: GameEventCard[];
      byDilemma: boolean;
      dilemma: GameEventCard;
      missionIndex: number;
      action: number;
      /** The printed cost of the dilemma (#2617), Dear Friends' "by a dilemma that costs 3 or more". */
      dilemmaCost?: number;
      /**
       * Whether the dilemma requires a skill (#2864), Neelix "Fearless Warrior"'s "by a dilemma that does not require a
       * skill": the fact of `RevealedDilemmaFacts.requiresSkill` (`dilemmaRequiresSkill`), read when first asked.
       * Absent outside a bot attempt, where no row that reads it qualifies.
       */
      readonly dilemmaRequiresSkill?: boolean;
    }
  | { kind: 'shipMoved'; ship: GameEventCard; from: ShipMoveEnd; to: ShipMoveEnd }
  | { kind: 'combatBegan'; missionIndex: number; shipId?: string; personnel: GameEventCard[] }
  | { kind: 'inCombat'; missionIndex: number; shipId?: string; personnel: GameEventCard[] }
  | {
      kind: 'combatResult';
      missionIndex: number;
      result: 'won' | 'lost' | 'tied' | 'prevented';
      total: number;
      opponent: number;
      personnel: GameEventCard[];
    }
  | { kind: 'combatEnded'; missionIndex: number; personnel: GameEventCard[] }
  | { kind: 'engagementBegan'; missionIndex: number; ships: GameEventCard[]; personnel: GameEventCard[] }
  | {
      kind: 'engagementResult';
      missionIndex: number;
      result: 'won' | 'lost' | 'tied' | 'prevented';
      total: number;
      opponent: number;
      ships: GameEventCard[];
      personnel: GameEventCard[];
    }
  | { kind: 'engagementEnded'; missionIndex: number; ships: GameEventCard[]; personnel: GameEventCard[] }
  | {
      kind: 'exchanged';
      original: GameEventCard[];
      replacement: GameEventCard[];
      originalPlace: ExchangePlace['kind'];
      replacementPlace: ExchangePlace['kind'];
    }
  | { kind: 'placed'; cards: GameEventCard[]; to: PlaceTo['kind']; missionIndex?: number }
  | { kind: 'taken'; cards: GameEventCard[]; to: TakeTo['kind'] }
  | { kind: 'aboutToTake'; cards: GameEventCard[]; types: string[]; from: 'discardPile'; to: TakeTo['kind'] }
  | { kind: 'cardsExamined'; from: ExamineOf['kind']; count: number; ids?: string[] }
  | { kind: 'cardsRevealed'; from: ExamineOf['kind']; cards: GameEventCard[] }
  // `placedOn` (#2959): the cards that were placed on each destroyed card, in the order of `cards`, found in the discard
  // pile where the destroy sent them; absent when none had any.
  | { kind: 'destroyed'; cards: GameEventCard[]; placedOn?: GameEventCard[][] }
  | { kind: 'returned'; cards: GameEventCard[]; to: 'hand' }
  // `cards` (#2958): the cards of a discard of the top of the draw deck, where its record names them, so a row reads the
  // discarded card (Four of Twelve Standardization Drone, Tajor).
  | { kind: 'discarded'; from: Exclude<DiscardOf['kind'], 'fromHand'>; count: number; cards?: GameEventCard[] }
  | { kind: 'discarded'; from: 'hand'; cards: GameEventCard[]; count: number }
  | { kind: 'removedFromGame'; from: RemoveOf['kind'] | 'instead' | 'dilemma'; cards: GameEventCard[] }
  | { kind: 'damageRemoved'; cards: GameEventCard[]; ship?: GameEventCard; to: 'discard' | 'dilemmaPileBottom' }
  | { kind: 'downloaded'; cards: GameEventCard[]; to: DownloadedTo }
  | { kind: 'shuffled'; pile: 'drawDeck' | 'dilemmaPile'; withHand: boolean }
  // `alreadyHad` (#2974): the personnel had the skill before the gain, read as more levels of it on the table after the
  // gain than the gain gave; absent, it did not, Synergy Drone's "a skill he does not already have".
  | { kind: 'skillGained'; cards: GameEventCard[]; skill: string; alreadyHad?: true }
  | { kind: 'unstopped'; cards: GameEventCard[] }
  | { kind: 'turnStarted'; turn: number; first?: true }
  | { kind: 'turnEnding'; turn: number }
  | { kind: 'segmentStarted' | 'segmentEnded'; segment: GameEventSegment };

/**
 * A personnel who used skills to meet a requirement (#2262): its instance id and the skills it provided ("Science").
 * A completion records its cover as a list of these; a dilemma's requirement may record one too, later.
 */
export interface SkillUse {
  id: string;
  skills: string[];
}

// One member for each kind, so `GameEventOf<'stopped'>` finds it (#2166).
type PersonnelRemovedEvent<K extends 'stopped' | 'killed' | 'brigged' | 'commandLost'> = {
  kind: K;
  cards: GameEventCard[];
  byDilemma: boolean;
  dilemma?: GameEventCard;
};

export type GameEventKind = GameEvent['kind'];

/** One end of a ship's move (#2153): the mission slot, its quadrant, and whether it is a headquarters mission. */
export interface ShipMoveEnd {
  missionIndex: number;
  quadrant: string;
  headquarters: boolean;
}

/**
 * A dilemma a bot attempt revealed (#2140): its instance id, its printed cost, and whether it requires a skill
 * (`dilemmaRequiresSkill`: the bot's model where one exists, the text otherwise), read when first asked, since it plays
 * the dilemma's model.
 */
export interface RevealedDilemmaFacts {
  id: string;
  cost: number;
  readonly requiresSkill: boolean;
  /** The skills it requires (#2827, `dilemmaRequiredSkills`), lower case, read when first asked. */
  readonly requiredSkills: readonly string[];
  /**
   * Whether it "has requirements you cannot meet" (#3024, `dilemmaRequirementsUnmet`): a check of the group's
   * requirements of its bot model that the attempting personnel do not meet, read when first asked.
   */
  readonly requirementsUnmet: boolean;
}

/**
 * How a dilemma was overcome (#2087): `faced`, after all its actions (4.a); or not faced, as "2. Execute Orders" ›
 * "Facing Dilemmas" lists (p. 12): `noOneLeft`, "If all the personnel you have attempting a mission are killed,
 * stopped, or otherwise removed … the remaining dilemmas in your opponent's dilemma stack are overcome"; `copy`, a
 * second copy of a dilemma in the stack; `wrongType`, a dilemma of the wrong mission type; `overCost`, a dilemma whose
 * cost takes the total past what may be spent, "along with any remaining dilemmas". The table gives no `copy` or
 * `wrongType` yet: it never pulls those from a stack on its own. `exchanged` (#2170): the dilemma a "When … about to
 * be overcome" response exchanged for the faced one, The Trial Never Ended's "(The new dilemma is overcome.)".
 */
export type OvercomeHow = 'faced' | 'noOneLeft' | 'copy' | 'wrongType' | 'overCost' | 'exchanged';

/** The op of a pending action of a dilemma (#2076), as the Resolve names it. */
export type AboutToOp = 'stop' | 'kill' | 'remove' | 'brig' | 'takeCommand' | 'holdInCore' | 'returnToHand' | 'topOfDeck';

/**
 * The step each kind of event is (#2005): Glossary › playing a card, step 8 (p. 18), for a play; Glossary › attempting
 * missions (pp. 15–16): 1.b, 2.a, 2.c, 2.e, 3.b, 3.d, 3.g, 3.i, 4.a (and just before it), 5.b and 5.d; the turn's start, its segments and its end (Turn Sequence, p. 8;
 * Discard Excess Cards, p. 13); a ship's move (2. Execute Orders › Order – Move a Ship, p. 10).
 */
export const STEP_OF_EVENT: Readonly<Record<GameEventKind, TimingEvent>> = {
  played: 'play.played',
  aboutToPlay: 'play.prevent',
  aboutToDrawCard: 'cards.aboutToDraw',
  drew: 'cards.drawn',
  attemptStarted: 'attempt.begins',
  aboutToDrawDilemmas: 'attempt.aboutToDrawDilemmas',
  dilemmasDrawn: 'attempt.drawnDilemmas',
  dilemmasChosen: 'attempt.chosenDilemmas',
  aboutToRevealDilemma: 'dilemma.aboutToReveal',
  dilemmaRevealed: 'dilemma.revealed',
  aboutToFaceDilemma: 'dilemma.aboutToFace',
  dilemmaResolved: 'dilemma.resolved',
  facingDilemma: 'dilemma.action',
  aboutTo: 'dilemma.action',
  aboutToOvercome: 'dilemma.aboutToOvercome',
  aboutToReturn: 'dilemma.aboutToReturn',
  dilemmaOvercome: 'dilemma.overcome',
  missionCompleted: 'mission.completed',
  checkingRequirements: 'attempt.checkingRequirements',
  aboutToFail: 'attempt.aboutToFail',
  attemptFailed: 'attempt.failed',
  shipMoved: 'ship.moved',
  combatBegan: 'combat.begins',
  inCombat: 'combat.inProgress',
  combatResult: 'combat.result',
  combatEnded: 'combat.ends',
  engagementBegan: 'engagement.begins',
  engagementResult: 'engagement.result',
  engagementEnded: 'engagement.ends',
  exchanged: 'cards.exchanged',
  placed: 'cards.placed',
  aboutToTake: 'cards.aboutToTake',
  taken: 'cards.taken',
  cardsExamined: 'cards.examined',
  cardsRevealed: 'cards.revealed',
  destroyed: 'cards.destroyed',
  returned: 'cards.returned',
  discarded: 'cards.discarded',
  removedFromGame: 'cards.removedFromGame',
  damageRemoved: 'damage.removed',
  downloaded: 'cards.downloaded',
  shuffled: 'cards.shuffled',
  skillGained: 'skill.gained',
  stopped: 'stopped',
  unstopped: 'unstopped',
  killed: 'killed',
  brigged: 'brigged',
  commandLost: 'command.lost',
  turnStarted: 'turn.start',
  segmentStarted: 'segment.started',
  segmentEnded: 'segment.ended',
  turnEnding: 'turn.end',
};

/** The step of an event: its own, or its kind's. */
export const stepOfEvent = (event: GameEvent): TimingEvent => event.step ?? STEP_OF_EVENT[event.kind];

/** The event of kind `K`. */
export type GameEventOf<K extends GameEventKind> = Extract<GameEvent, { kind: K }>;

/**
 * The cards an event is about, for "this personnel": the played card, the stopped, killed, placed in the brig or taken command of, the
 * personnel facing a dilemma or about to face one (#2185), the attempting personnel about to have dilemmas drawn against them (#2151), the dilemma
 * overcome ("When this dilemma is overcome", #2087).
 */
export function eventSubjects(event: GameEvent): GameEventCard[] {
  switch (event.kind) {
    case 'played':
    case 'aboutToPlay':
      return [event.card];
    case 'stopped':
    case 'killed':
    case 'brigged':
    case 'commandLost':
    case 'aboutTo':
    case 'aboutToFail':
      return event.cards;
    case 'dilemmaRevealed':
      return [event.dilemma, ...(event.facing ?? [])];
    case 'dilemmaResolved':
    case 'dilemmaOvercome':
    case 'aboutToOvercome':
    case 'aboutToReturn':
      return [event.dilemma];
    case 'facingDilemma':
    case 'aboutToRevealDilemma':
    case 'aboutToFaceDilemma':
    case 'aboutToDrawDilemmas':
    case 'checkingRequirements':
      return event.personnel;
    case 'attemptFailed':
      return event.involved;
    case 'combatBegan':
    case 'inCombat':
    case 'combatResult':
    case 'combatEnded':
      return event.personnel;
    case 'engagementBegan':
    case 'engagementResult':
    case 'engagementEnded':
      return [...event.ships, ...event.personnel];
    case 'shipMoved':
      return [event.ship];
    case 'exchanged':
      return [...event.original, ...event.replacement];
    case 'placed':
    case 'taken':
    case 'returned':
    case 'aboutToTake':
    case 'destroyed':
      return event.cards;
    case 'discarded':
      // The discarded cards (#2958), "When you discard this personnel from the top of your deck".
      return event.cards ?? [];
    case 'cardsRevealed':
    case 'removedFromGame':
    case 'damageRemoved':
    case 'skillGained':
    case 'unstopped':
      return event.cards;
    default:
      return [];
  }
}

/** The mission slot an event is at, where it has one: a moved ship's destination. */
export const eventMissionIndex = (event: GameEvent): number | undefined => {
  if (event.kind === 'shipMoved') return event.to.missionIndex;
  return event.kind === 'missionCompleted' ||
    event.kind === 'attemptFailed' ||
    event.kind === 'aboutToFail' ||
    event.kind === 'checkingRequirements' ||
    event.kind === 'attemptStarted' ||
    event.kind === 'aboutToDrawDilemmas' ||
    event.kind === 'dilemmasChosen' ||
    event.kind === 'played' ||
    event.kind === 'aboutToPlay' ||
    event.kind === 'facingDilemma' ||
    event.kind === 'aboutToRevealDilemma' ||
    event.kind === 'aboutToFaceDilemma' ||
    event.kind === 'aboutTo' ||
    event.kind === 'dilemmaRevealed' ||
    event.kind === 'dilemmaOvercome' ||
    event.kind === 'aboutToOvercome' ||
    event.kind === 'aboutToReturn' ||
    event.kind === 'combatBegan' ||
    event.kind === 'inCombat' ||
    event.kind === 'combatResult' ||
    event.kind === 'combatEnded' ||
    event.kind === 'engagementBegan' ||
    event.kind === 'engagementResult' ||
    event.kind === 'engagementEnded'
    ? event.missionIndex
    : undefined;
};

/**
 * Where the source card must be for its row to listen:
 * - `core`: in the core;
 * - `missionCard`: placed on a mission card of the player's;
 * - `mission`: the mission card of a slot;
 * - `table`: a personnel or an equipment of an away team or a crew, or a ship on a ship row;
 * - `hand`: in the hand, an interrupt;
 * - `self`: the event's own subject, wherever it now is ("When this personnel is killed", in the discard pile);
 * - `botDeck`: the `Deck:` section of the bot's pile, with no card on the table;
 * - `damagedShipAtHeadquarters`: a ship of the player's with a Damage card placed on it, on the ship row of a
 *   headquarters mission where that ship could be played (#2188). Only a rule of the table (`RULE_TRIGGER_ROWS`) has
 *   it: its source is no card of its title.
 * - `placedBotDilemma`: a dilemma of the bot's of its title, placed on a mission card or a ship of the player's in a bot
 *   game, whose `turn.end` hook would act (#2191). Only a rule of the table has it.
 */
// `beneathMission` (#2568): a card among those beneath one of the player's missions (a slot's `underMission`), with
// that slot as `sourceSlot`, so a row reads the mission's title in its filter ("if this event is beneath your
// {Ferenginar}").
// `drawDeck` (#2958): a card in the player's draw deck, "(This ability may be used while this personnel is in your
// deck.)" (Tuvok Coldly Logical Soldier). The copies there are one source: their rows are the same.
// `discardPile` (#2815): a card in the player's discard pile, not removed from the game: an interrupt whose use set up a
// delayed row (`afterAbility`), Cluttering Irrelevancies' "At the end of this mission attempt, return that Hologram …".
export type TriggerSource =
  | 'drawDeck'
  | 'core'
  | 'missionCard'
  | 'mission'
  | 'table'
  | 'hand'
  | 'self'
  | 'botDeck'
  | 'damagedShipAtHeadquarters'
  | 'placedBotDilemma'
  | 'beneathMission'
  | 'discardPile';

/** What the source card is, for a filter: its view card, and the slot of a `missionCard` or `mission` source. */
export interface TriggerContext {
  view: TableView;
  source: ViewCard | null;
  /** The slot of a `missionCard` or `mission` source, or of a `table` source's place. */
  sourceSlot?: ViewMission;
}

/**
 * The event a row waits for: its kind and a filter on it.
 * - `self`: the source card is a subject of the event ("When this personnel is killed"); a `self` source always is;
 * - `byDilemma`: a stop, a kill or a brig of a dilemma's (true) or of the player's (false);
 * - `mission`: the event's mission slot passes the query ("When you complete a space mission");
 * - `cover` (#2262), a `missionCompleted` row that reads the cover, `usedSkills`: `'user'`, the source is one of its
 *   personnel ("When this personnel uses a skill to complete a mission"); `'any'`, the row's instructions read the users (Risa
 *   Shore Leave's species), and it waits for a cover with at least one user. A row with it reads the cover, so the
 *   completion asks for one when the row is on the table (`coverReadersOnTable`), never because of a title;
 * - `where`: any other test, over the event and the source.
 */
export interface TriggerEvent<K extends GameEventKind = GameEventKind> {
  kind: K;
  self?: true;
  byDilemma?: boolean;
  mission?: MissionQuery;
  cover?: 'user' | 'any';
  where?: (event: GameEventOf<K>, context: TriggerContext) => boolean;
}

/**
 * An instruction only the bot takes (#1906), from a `botDeck` row: "return the drawn dilemmas to the bottom of the pile, face
 * up, and draw as many". `botRedraws` in `useBotAttemptStart.ts` decides it by the row's `botPolicy` and the
 * `redrawn` of `botAttempt` applies it; no effect subject of the player ever runs it. It stays a kind of its own
 * (#2332), not a verb on the dilemma pile: it runs inside the draw of the attempt, at "When . . . drawn dilemmas"
 * (Glossary › attempting missions, 2.c, p. 16), before the stack is formed, and the bot's search answers it.
 */
export interface BotRedrawDilemmasInstruction {
  kind: 'botRedrawDilemmas';
}

/**
 * An instruction that changes the kept roll of the revealed dilemma (#1905): `selectAgain` rolls the reveal snapshot's picks
 * again (Let's Try That Again, Shall We?), `replacePick` swaps one pick that passes `replaced` for an unstopped,
 * unpicked personnel present with it that is `replacement` (#2917): one that passes a test (Dessert Disaster's [Stf]
 * personnel), or the row's source card itself (Weyoun "Defective" Clone, Jack Crusher Beloved Father). Their rows are offered on the revealed card's own buttons, never as offer
 * chips (`onRevealedCard`), and the actions `selectAgain` and `replacePick` of `tableReducer.ts` take them, with the
 * roll that `withShuffleOrders` makes.
 *
 * Two verbs, not one with the picks as a selector (#2333): "ignore its results and select again" makes the whole
 * selection again (Rulebook v4, Glossary › selections, p. 19), and "replace" puts another card into one pick, "any
 * effects that were about to happen to the original card are transferred to the replacement" (Glossary › replace,
 * p. 19).
 */
export interface RevealedCardInstruction {
  kind: 'selectAgain' | 'replacePick';
  /** `replacePick`: the picked personnel it may replace. Absent: any. */
  replaced?: (p: ViewTableCard) => boolean;
  /** `replacePick`: the replacement, `'thisCard'` (the row's source) or a personnel that passes the test. Absent: any. */
  replacement?: 'thisCard' | ((p: ViewTableCard) => boolean);
}

/**
 * "Return it to its owner's dilemma pile" (#1789): the revealed dilemma has no effect and goes to the bottom of the
 * dilemma pile, face up. The bot's Resolve of the revealed dilemma takes it (`revealedDilemmaReturnOf` in
 * `src/app/decks/practice/triggers.ts`), and the bot's search plays the dilemma that way (`PileTable.returnedHere`),
 * so it is never an offer chip. A game by hand applies nothing. It stays a kind of its own (#2332), not the verb place
 * with the revealed dilemma as its selector: the return is the move of the dilemma's Resolve, "returned face up to the
 * bottom of its owner's dilemma pile" (Other Important Rules › Damage, p. 14; Facing Dilemmas, p. 11), in place of its
 * effect, and no stage runs it.
 */
export interface ReturnRevealedDilemmaInstruction {
  kind: 'returnRevealedDilemma';
}

/** An instruction of a trigger row: an effect's, one of the bot's own, or one on the revealed dilemma. */
export type TriggerInstruction = Instruction | BotRedrawDilemmasInstruction | RevealedCardInstruction | ReturnRevealedDilemmaInstruction;

/** Whether a row returns the revealed dilemma to its owner's dilemma pile (#1789). */
export const returnsRevealedDilemma = (row: TriggerRow): boolean => row.steps.some((s) => s.kind === 'returnRevealedDilemma');

/**
 * Whether a row is taken on the revealed dilemma itself rather than as an offer chip: on its own buttons (#1905), or
 * in its Resolve (`returnsRevealedDilemma`).
 */
export const onRevealedCard = (row: TriggerRow): boolean =>
  row.steps.some((s) => s.kind === 'selectAgain' || s.kind === 'replacePick') || returnsRevealedDilemma(row);

export interface TriggerRow {
  /** The title, less its version suffix, as the card data names it ("Distant Exploration"). */
  title: string;
  /** The clause, for the offer: "When you complete a mission …, score 5 points." */
  text: string;
  event: TriggerEvent;
  source: TriggerSource;
  /** The row offers only while it holds, read from the view at the event's mission, or the source's slot when the event has none (#2149). */
  condition?: Condition;
  /** "You may": the player may skip it. The table never forces an offer either way. */
  may: boolean;
  /**
   * What using the trigger costs (#2341): cost steps, paid in order before the effect, all or nothing
   * (`src/lib/costSteps.ts`). The offer stands only while the table can pay their counts (`triggerCostPayable`).
   */
  useCost?: Cost;
  /**
   * "You may do this only once each turn" (#1834): at most `times` uses of the card's row each turn. Every row is
   * offered once per event in any case.
   */
  limit?: UseLimit;
  /**
   * A delayed trigger (#1835): the row is offered only when the source card used its attempt ability of this index
   * earlier in the turn of the `turnEnding` event, with a kill at the end of the turn, as its `attemptAbilityUsed`
   * entry records (#1946). A save from before #1946 may hold a turn that ended with no discard segment after the
   * use: the row is then offered at the `turnStarted` event of the next turn instead.
   *
   * On the end of an attempt (#2197) the use is one of that attempt. There a row whose instructions act on `eventSubject`
   * (#2815) acts on the target of that use, "that Hologram", as the use recorded it (`AttemptAbilityFields.targetId`),
   * with no pick. With that card in no away team and no crew any more, the row is not offered.
   */
  afterAbility?: number;
  /**
   * A prevent of an "about to" action for one of its personnel (#2082), the one the use names
   * (`useTrigger`'s `subject`), among those that pass the row's filter alone (`event.where` on the event narrowed to
   * that card): Revised Chakotay's "When one of your personnel present is about to be stopped … to prevent that".
   * Absent, a `self` row prevents the action for its own card and any other row prevents it whole.
   */
  preventsOne?: true;
  /**
   * A prevent for up to this many of those personnel (#2083), as `preventsOne` reads them, which the use names
   * (`useTrigger`'s `subjects`): The Central Command's "to prevent up to three of those personnel from being stopped".
   */
  preventsUpTo?: number;
  /**
   * A prevent for every one of those personnel (#2499), as `preventsOne` reads them, with no pick: Accumulated
   * Knowledge's "When any number of your [SF] personnel are about to be stopped … to prevent that" prevents the stop of
   * its [SF] personnel, and the others of the action are still stopped.
   */
  preventsEach?: true;
  /**
   * The action a prevent does in place of the prevented one (#2083): `stop`, to the same personnel, Escape's "Those
   * personnel are stopped instead.", the card's effect, not the dilemma's (Glossary › instead, p. 17); `overcome`, to the
   * dilemma (#2397), Bridge Officer's Test's "to prevent and overcome that dilemma" (Analyze's "overcome that dilemma
   * instead" is a second card of the data): the use prevents the whole dilemma from that action on, which the Resolve
   * then overcomes with no further effect and puts beneath the mission (`RevealSnapshot.preventedBy`), as a prevent of
   * the revealed dilemma does (`preventRevealed`). "If a card, action, or effect is prevented, no further response
   * actions to that card, action, or effect may be taken" (Glossary › actions › Response actions, p. 15).
   * `placeOnThis` (#2505), to the same personnel, Medical Teams' "you may place him or her on this event instead.": the
   * use places them on the row's own card (`placedOn`), out of play, so the dilemma's later actions skip them.
   * `killRandomPresent` (#2617), Twist of Fate's "randomly select another of your personnel present to be killed
   * instead": the use kills one other unstopped personnel of the player's in the subject's away team or crew, rolled on
   * the page (`insteadKillCandidatesOf`, `withShuffleOrders`), the card's kill and not the dilemma's.
   * `remove` (#2868), to the same personnel, Future Enterprise Displaced Starship's "you may remove that personnel from
   * the game instead": the use removes them from the game (`game/removeFromGame.ts`), the card's removal and not the
   * dilemma's, which gives the `removedFromGame` event, so the dilemma's later actions skip them.
   * `topOfDeck` (#2961), to the same personnel, Roga Danar Decorated Subhadar's "place him on top of his owner's deck
   * instead": the use places them on top of the draw deck, out of play, so the dilemma's later actions skip them.
   */
  instead?: 'stop' | 'overcome' | 'placeOnThis' | 'killRandomPresent' | 'remove' | 'topOfDeck';
  /**
   * The stop of `instead: 'stop'` is part of the use's cost, not a replacement (#2458): Borg Nanoprobes' "destroy this
   * equipment and stop that personnel to prevent that". The use stops the same personnel, and its log reads the stop
   * among the costs, "stopped Data", not "stopped instead".
   */
  insteadIsCost?: true;
  /**
   * An interrupt's use plays it from the hand (#2083): the card then goes to the discard pile, "destroyed after you
   * follow their instructions" (Types of Cards › Interrupt, p. 5), or, with this, is removed from the game.
   */
  removeFromGame?: true;
  /**
   * When the bot uses a `botDeck` row of a `botRedrawDilemmas` instruction (#2113): it drew at least `minDrawn` dilemmas
   * and the search of its stack ended in `mode` ('cannot-fail': no stack can end the attempt). Absent: never. A
   * reasoned entry of the row (#2332), not a general bot rule: the rulebook leaves the use of a "you may" to its player,
   * and each card's row says when the bot takes it.
   */
  botPolicy?: { minDrawn: number; mode: 'cannot-fail' };
  /**
   * How the table shows the instructions, as `ResolveModel`'s `prompt` (#2463): `'inPlace'` puts the draws on the prompt bar,
   * and the download and the exchange's table side in the carousel. The hand-arc instructions are on the prompt bar for every
   * row (#3160).
   */
  prompt?: 'inPlace';
  /**
   * The part of the row's effect the player does by hand (#2735), the twin of `CombatInstruction.ifWinByHand`: an effect on an
   * opponent's cards, which are not on the table (#2242), Ferocity's "randomly kill an opponent's personnel involved".
   * The use's entry keeps the words, and its log line tells the player to do it.
   */
  byHand?: string;
  steps: TriggerInstruction[];
}

/** The fields of a row beside the four that `trigger` takes in turn. */
export type TriggerExtra = Partial<
  Pick<
    TriggerRow,
    | 'condition'
    | 'may'
    | 'useCost'
    | 'limit'
    | 'preventsOne'
    | 'preventsUpTo'
    | 'preventsEach'
    | 'instead'
    | 'insteadIsCost'
    | 'removeFromGame'
    | 'botPolicy'
    | 'prompt'
    | 'byHand'
  >
>;

/** The most personnel a row prevents an "about to" action for, or 0 for a row that does not name them. */
export const preventCountOf = (row: TriggerRow): number => row.preventsUpTo ?? (row.preventsOne ? 1 : 0);

/**
 * Whether a row's instructions act on the personnel the use names (#2600, the selector `eventSubject`): a place of them too
 * (#2881), Emergency Transport Unit's and Phlox Alien Physiologist's "place that personnel".
 */
export const namesEventSubject = (row: TriggerRow): boolean =>
  row.steps.some(
    (s) =>
      (s.kind === 'stop' && s.of.kind === 'eventSubject') ||
      (s.kind === 'place' && s.of.kind === 'selected' && s.of.of.kind === 'eventSubject') ||
      // Or a gain of one of that personnel's skills (#2865, Lursa Romulan Conspirator).
      (s.kind === 'modify' && (s.of.kind === 'eventSubject' || s.gainsSkillOf?.kind === 'eventSubject')) ||
      // Or of the personnel present it names (#2949): T'Les Syrrannite's gain of Dissident, Hoshi Sato's of a skill.
      (s.kind === 'modify' && (s.of.kind === 'presentSubject' || s.gainsSkillOf?.kind === 'presentSubject')) ||
      // The personnel the use named, back to the hand or into the deck (#2880, Phlox Damaged Doctor, Katherine Pulaski).
      (s.kind === 'return' && s.of.kind === 'eventSubject') ||
      (s.kind === 'forbid' && 'of' in s && (s.of.kind === 'eventSubject' || s.of.kind === 'presentSubject')) ||
      (s.kind === 'draw' && typeof s.count === 'object' && s.count.kind === 'selectedCost' && s.count.of.kind === 'eventSubject') ||
      // A download of the named personnel's affiliation (#2866, Laavros Kreetassan Civil Servant).
      (s.kind === 'download' && s.of.kind === 'test' && !!s.of.sameAffiliationAsSubject),
  );

/** The `presentSubject` selector a row's instructions read (#2869, George Primmin Starfleet Security), or undefined. */
export const presentSubjectOf = (row: TriggerRow): Extract<CardSelector, { kind: 'presentSubject' }> | undefined => {
  for (const s of row.steps) {
    if (s.kind === 'forbid' && 'of' in s && s.of.kind === 'presentSubject') return s.of;
    // A modify of that personnel, or a gain of one of his or her skills (#2949).
    if (s.kind === 'modify' && s.of.kind === 'presentSubject') return s.of;
    if (s.kind === 'modify' && s.gainsSkillOf?.kind === 'presentSubject') return s.gainsSkillOf;
  }
  return undefined;
};

/**
 * The most personnel a use of `row` names (#2600): those of a prevent for some personnel, or one an `eventSubject` reads.
 * A `preventsEach` row names none: it is for each personnel its filter accepts, which its `eventSubject` reads (#2880).
 */
export const subjectCountOf = (row: TriggerRow): number => preventCountOf(row) || (namesEventSubject(row) && !row.preventsEach ? 1 : 0);

/** A row with no title, which `defineCard` stamps: it waits for `event` of `kind` while its card is in `source`. */
export function triggerRow<K extends GameEventKind>(
  text: string,
  source: TriggerSource,
  event: TriggerEvent<K>,
  steps: TriggerInstruction[],
  extra: TriggerExtra = {},
): Omit<TriggerRow, 'title'> {
  return { text, source, event: event as unknown as TriggerEvent, steps, may: false, ...extra };
}

/** A row of `title` that waits for `event` of `kind` while its card is in `source`. */
export function trigger<K extends GameEventKind>(
  title: string,
  text: string,
  source: TriggerSource,
  event: TriggerEvent<K>,
  steps: TriggerInstruction[],
  extra: TriggerExtra = {},
): TriggerRow {
  return { title, ...triggerRow(text, source, event, steps, extra) };
}
