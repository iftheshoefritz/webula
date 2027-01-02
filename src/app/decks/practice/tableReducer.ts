// Table state for the practice draw page. Kept in a `useReducer` (see the parent design in
// issue #130) rather than several `useState` calls so every zone move goes through one place
// and later slices can add zones/actions without touching how existing zones behave.

import { facedDilemmaOf, faceUpTopOf } from './facedDilemma';
import type { TimedChange } from '../../../lib/modifiers/model';
import { beneathRulesOf } from '../../../lib/modifiers';
import type { CostSource, CostUse } from '../../../lib/costModels/model';
import { arrayMove } from '@dnd-kit/sortable';
import { shuffleArray } from '../deckBuilderUtils';
import { botPileHasTrigger, type BotPileInfo } from '../../../lib/dilemmaBot/botPiles';
import type { PileModifiers } from '../../../lib/dilemmaBot/pile/model';
import { placedFailOf } from '../../../lib/dilemmaBot/pile/placedFail';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import type { PileAction, PileSteps, PreventedAction } from '../../../lib/dilemmaBot/pile/resolve';
import { moveSpanOnceUsed, moveSpanTotal, printedRange, printedSpan } from './shipRange';
import { drawSpend } from './drawSpend';
import { commanderInPlayOf, inPlayCards, mayLoseCommandTo, ownerOf, type RuleWarning } from './playRules';
import { cardTitleOf } from '../../../lib/cardTitle';
import {
  replacePickOf,
  triggerRowsFor,
  type GameEventOf,
  type RevealedCardInstruction,
  type SkillUse,
  type TriggerContext,
} from '../../../lib/triggers';
import { tableViewOf, viewCardOf } from './tableView';
import type { ChargeTarget, EffectStepRecord, PlayEffectRecord, RecordPlace, TriggerTarget } from './game/record/entries';

export { facedDilemmaOf };

export type Face = 'up' | 'down';
// The core and the brig (#603) are two more flat, top-level zones: the core for any card not at
// a mission (usually events), the brig for captured personnel, though the zone rules are
// advisory, so both accept any card type, the same as the discard pile.
export type FlatZone =
  | 'drawDeck'
  | 'hand'
  | 'discard'
  | 'core'
  | 'brig'
  | 'dilemmaPile'
  | 'dilemmaHand'
  | 'dilemmaStack'
  // The bot's brig (#1580): the player's personnel the bot holds captive. A hidden zone: nothing on
  // the table draws it, and it is no drop target. `brig` stays the player's own brig.
  | 'botBrig'
  // The player's cards the bot has taken command of (#2450), as Space Seed does: "It is possible for an opponent to
  // take command of one of your cards during a game" (Play and Draw Cards › Important Game Terms, p. 9). Hidden like
  // `botBrig`, no drop target, and outside the player's play; `commanderOf` gives the bot for a card here.
  | 'botCommanded';

// The resolving zone (#1727, #2594): the cards the player played whose text is resolving, latest last, before each
// goes to the discard pile: an event, or an interrupt while the order or response that played it runs (#2595). The last
// card is the top (`resolvingTop`): only its effect runs. It is no `FlatZone`: a `move` into it is refused while it
// holds a card (only a use puts an interrupt on top, `playIntoResolving`), and the turn waits while it does.
export type Zone = FlatZone | 'resolving';

// The mission row always has exactly 5 positional slots (see the parent design in issue #130
// and the plan for #597), regardless of how many missions the deck has. A slot holds a
// CardInstance or, for a deck with fewer than 5 missions, null.
export const MISSION_SLOTS = 5;

// A side of the solo table (#2449): the player, or the bot that plays the opponent's dilemmas.
export type Side = 'player' | 'bot';

export interface CardInstance {
  id: string;
  card: any;
  face: Face;
  // A ship's crew (#600): personnel/equipment aboard it. Hidden from the table; shown face up
  // in the ship's preview instead. Only meaningful on a ship instance, and only set once a ship
  // has at least one crew member (absent, not an empty array, otherwise).
  crew?: CardInstance[];
  // Whether a personnel card is stopped (#679): shown with a greyed-out image everywhere it
  // appears. Absent on a card that is not stopped, the same as `crew`. Only a card on the table
  // is stopped (#903): a move into an off-table zone (see `OFF_TABLE_ZONES`) clears the flag, and
  // a move between two places on the table keeps it.
  stopped?: boolean;
  // Whether a card in the discard pile is removed from the game (#1564): shown with the stopped
  // look and a "Removed from game" label. Absent when false, the same as `stopped`. Any card type
  // can carry it, and the next turn leaves it alone. Only a card in the discard pile gains it, and
  // any move out of the discard pile clears it; a drop back into the discard pile keeps it.
  removedFromGame?: boolean;
  // The card a card named (#1789, #2024), "Wavefront": the title a `nameCard` step of its play or of its order
  // recorded. Absent when it named none. Any move of the card clears it, so a card named again names it again.
  // A name with `namedTurn` is the exception (#2141).
  named?: string;
  // The turn a `nameDilemma` cost choice of the card's play named `named` in (#2141): "name a dilemma. Each copy of
  // that dilemma this personnel faces this turn …". Such a name lasts while the card stays in play: a move between
  // two places in play keeps both, and a move out of play clears both. Absent for every other name.
  namedTurn?: number;
  // A name that lasts while the card stays in play (#2954, a `nameCard` step with `until: 'inPlay'`): Wixiban Old
  // Friend's region. A move between two places in play keeps it, and a move out of play clears it. Absent otherwise.
  namedInPlay?: true;
  // The affiliation a card became (#2025), lowercased as the card data writes it: Mitena Haro Planted Observer's
  // order "this personnel becomes that affiliation … until this order is executed again". It replaces the printed
  // affiliation: "When a card becomes a different affiliation, it loses its previous affiliation" (How the Card Types
  // Fit Together › Affiliations, p. 6). Read it only through `inPlayRowOf` (`keptAffiliation.ts`). It ends when the card
  // leaves play (`pruneOutOfPlay`), and survives a move inside play, a beam or a ship's move between rows.
  keptAffiliation?: string;
  // Whether a double-sided mission shows its back face (#765): the image named by the card's
  // `backimagefile`, not the generic card back. It is not `face`: `face: 'down'` means "show
  // cardback.jpg" for every card, and `flip` never applies to a mission. Absent when the front is
  // up, the same as `stopped`. A card that leaves the mission row loses it, so a mission off its
  // slot always shows its front.
  flipped?: boolean;
  // The cards placed on this card (#809): any card, face up. A card in the core or the brig, a
  // mission card, or a ship on a ship row can take a placed card. Absent when nothing is on it,
  // the same as `crew`. The stack is one level deep, so a placed card never carries `placedOn`
  // itself.
  placedOn?: CardInstance[];
  // Whether a card placed on a core card is not in play (#1943). Rulebook v4, "In Play/Not In Play", p. 8:
  // "Cards placed directly from one of these locations on an event, dilemma or in a brig are not in play unless
  // specifically specified", and the Glossary's "play and place", p. 18: a card placed on an event from anywhere
  // under a player's command "remains under that player's command; otherwise, it is under no player's command."
  // A `move` onto a core card from outside play (`OUTSIDE_PLAY`) sets it, a move from on one card to on a core
  // card keeps it, and every other move clears it. Absent when false, the same as `stopped`, so a save from
  // before #1943 counts its placed cards as in play.
  notInPlay?: boolean;
  // Who owns the card (#2449): "You remain the owner of a card for the entire game, even if an opponent takes command
  // of that card" (Play and Draw Cards › Important Game Terms, p. 9). Absent means the player, so a save from before
  // #2449 owns every card. Nothing clears it. Read it only through `ownerOf` (`playRules.ts`).
  owner?: Side;
  // Who took command of the card (#2449), when not its owner: "You command each card you have in play. You do not
  // command cards which are in your deck, dilemma pile, hand, or discard pile" (p. 9). Absent means its owner commands
  // it while it is in play. A card that leaves play loses it (`pruneOutOfPlay`), so it comes back under its owner's
  // command. Read it only through `commanderOf` (`playRules.ts`).
  commander?: Side;
  // The turn the card was placed on the core card it is on (#2738), Silent Strike's "a staffed ship that has been on
  // {Engage Cloak} since the start of your turn". A move onto a core card from another place sets it, and any other
  // move clears it. Absent: not on a core card, or placed there in a save from before #2738, which counts as an earlier
  // turn, so a ship placed on the event and saved still qualifies.
  placedTurn?: number;
}

// A mission slot holds the mission card dealt into that position (#597), the ships placed on
// that mission's ship row (#599), the away team (#602), and the permanent, face-up pile of
// dilemmas moved under the mission (#606). The events at a mission are placed on the mission card
// itself (#813), in its `on` array, so a slot has no event pile of its own. The mission
// row always has MISSION_SLOTS of these, regardless of how many missions the deck has; a slot
// with no dealt mission still has room for its own ship row and piles.
export interface MissionSlot {
  mission: CardInstance | null;
  ships: CardInstance[];
  awayTeam: CardInstance[];
  underMission: CardInstance[];
  // The player marked the mission complete (#991). Absent or false means not complete, so a slot
  // built before this field, or loaded from a save made before it, reads as not complete.
  completed?: boolean;
  // The ids of the personnel involved in the last attempt at this mission (#1757): the unstopped
  // personnel of the attempting row when the attempt ended. A later attempt here replaces them. Absent
  // is none, as in a save from before #1757.
  involved?: string[];
}

// A ship row is one of MISSION_SLOTS possible move destinations, not a single top-level zone
// the way drawDeck/hand/discard are, so a move into (or out of) one needs the mission index
// alongside the zone name.
export interface ShipRowLocation {
  zone: 'shipRow';
  missionIndex: number;
}

// A ship's crew (#600) is addressed by the ship's own instance id, not by mission index, so a
// crew stays reachable by the same key regardless of which mission's ship row currently holds
// the ship (a ship move between ship rows keeps its `crew` field attached; see `move` below).
export interface CrewLocation {
  zone: 'crew';
  shipId: string;
}

// A mission's away team and under-mission piles, addressed by mission index like a ship row, plus
// which pile. A card dropped on the away team badge files into the away team (#602, #813).
// The rulebook away team is the personnel at a planet mission, and its pair is the crew aboard a
// ship. This code uses the one name at every mission type; see docs/ubiquitous-language.md.
// A dilemma dropped on a mission, from anywhere, goes under it instead, face up, permanently
// (#606, #733). Any other card dropped on the mission card is placed on it (#813).
export type MissionPileName = 'awayTeam' | 'underMission';

export interface MissionPileLocation {
  zone: 'missionPile';
  missionIndex: number;
  pile: MissionPileName;
}

// The cards placed on a card (#809), addressed by that card's own instance id the same way a crew
// is addressed by its ship's, so the collection stays reachable wherever that card sits.
export interface PlacedOnLocation {
  zone: 'on';
  targetId: string;
}

export type MoveTarget = Zone | ShipRowLocation | CrewLocation | MissionPileLocation | PlacedOnLocation;

// A `shuffle` action (#680) only ever targets one of the zones a `CardListPanel` shows: the core,
// the brig, the draw deck, the dilemma pile (#690), the dilemma stack (#733), a ship's crew, one
// of a mission's two piles, or a mission's own ship row (#713, once it holds enough ships to
// open its own list panel) — never one of the other flat zones (hand/discard/dilemmaHand) a
// `CardListPanel` never opens for.
export type ShuffleLocation =
  'core' | 'brig' | 'drawDeck' | 'dilemmaPile' | 'dilemmaStack' | CrewLocation | MissionPileLocation | ShipRowLocation;

// The ordered zones a `reorder` action (#632, #1070) rearranges: the dilemma stack, from its own
// panel, and the draw deck and the dilemma pile, from the reveal panel of their top cards.
export type ReorderZone = 'dilemmaStack' | 'drawDeck' | 'dilemmaPile';

export interface TableState {
  drawDeck: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  core: CardInstance[];
  brig: CardInstance[];
  // The dilemma pile and the dilemma hand (#604) are two more flat zones: the pile starts
  // shuffled and face down like the draw deck, and a tap moves one card to the hand, face up.
  // A dilemma sent to the bottom of the pile is face up until the next shuffle (#987).
  dilemmaPile: CardInstance[];
  dilemmaHand: CardInstance[];
  // The dilemma stack (#733): a face-down stack of dilemmas, no longer tied to a mission slot.
  // This issue only adds the state; #630 gives it a place on the table.
  dilemmaStack: CardInstance[];
  // The bot's brig (#1580): never drawn, never a drop target. Only a `move` fills it.
  botBrig: CardInstance[];
  // The bot's commanded cards (#2450): never drawn, never a drop target. Only a `takeCommand` resolve op fills it.
  botCommanded: CardInstance[];
  // The cards that are resolving (#1727, #2594), latest last; the last is the top (`resolvingTop`). A `move` into it
  // is refused while it holds a card (a use puts its interrupt on top, #2595), and `advanceSegment` and `nextTurn` wait while it does. Each card's play and
  // progress is its own record, `effect.resolving`.
  resolving: CardInstance[];
  missions: MissionSlot[];
  // The turn counter (#718): starts at 1 on a new game and on reset, and only ever changes via
  // `nextTurn` below.
  turn: number;
  // The segment of the turn (#1605): play and draw, orders or discard. A new game, a reset and
  // `nextTurn` start in play and draw; only `advanceSegment` and an attempt started in play and draw
  // move it. It never refuses a move.
  segment: TurnSegment;
  // The score counter (#719): starts at 0 on a new game and on reset, and only ever changes via
  // `adjustScore` below, which clamps it to the 0-140 range.
  score: number;
  // The mission attempt in progress (#1163), or absent when none is. Only one runs at a time.
  attempt?: Attempt;
  // A game against the dilemma bot (#1289). Absent in a game of one player. Only a new game
  // (`reset`, `resetWithPiles`) sets or clears it.
  opponent?: 'bot';
  // The bot's dilemma pile of a bot game (#1520): the deck the player chose it from, and the
  // affiliations of that deck's personnel. Absent in a bot game: the Chula pile, as `?fixture=bot`
  // and a save from before #1520 deal. Only a new game sets or clears it.
  botPile?: BotPileInfo;
  // The range each ship has used this turn (#1634), by the ship's instance id: the span total
  // (`moveSpanTotal`, #1635) of every move of the ship from one mission's ship row to another's. Only
  // that `move` adds to it, and `nextTurn` clears it. Absent when no ship has used range.
  rangeUsed?: Record<string, number>;
  // The "once each turn" span reductions a move used this turn (#2957, Shuttlepod Two), by `spanOnceKeyOf`: a `move`
  // with the card text on adds them, and `nextTurn` clears them. Absent when there is none.
  spanOnce?: string[];
  // The changes an ability made "until the end of the turn" (#2398, Neural Transceiver), `TimedChange`s as the attempt's
  // `timed` holds them, which outlast the attempt; `nextTurn` clears them. Absent when there is none.
  turnTimed?: TimedChange[];
  // The mission slots the player completed this game, in order (#2968): `setMissionCompleted` adds a slot and removes it
  // again, so the attribute readers, which have no log, read Columbia's "the first mission you completed this game".
  // The trigger views read `gameCompletionsOf` of the log instead. Absent when there is none.
  completions?: number[];
  // The additions to the player's total of a combat or engagement in progress (#2655, `game/combat.ts`), each keyed to
  // its combat by `combatKeyOf`: the combat's end removes them, and so does `nextTurn`. Absent when there is none.
  combatTotals?: CombatTotalAddition[];
  // The hand limit of this turn (#2640), when an ability changed it: `'any'`, "you may keep any number of cards in hand"
  // (Quick Trip). `handLimitOf` reads it, and `nextTurn` clears it. Absent: `HAND_LIMIT`.
  handLimit?: 'any';
  // A new game waits for its opening hand (#1736): the turn controls show only "Draw 7" until
  // `drawOpeningHand` (or `nextTurn`) clears it. Only `reset` sets it, so absent means drawn: a
  // fixture that deals its own hand and a save from before it never show the button.
  openingHand?: 'pending';
  // A counter draw held before its card moves (#2439): the counter is spent and the "When you spend 1 counter to draw
  // a card" responses (`aboutToDrawCard`) stand. `drawCard` with `held` sets it; the next draw from the draw deck into
  // the hand completes it at no charge, and a use of a response that replaces the draw clears it. Absent: none held.
  heldDraw?: true;
  // A play of a card that enters play, pending (#2057, Glossary › playing a card, steps 3–9, p. 18): its cost is paid
  // (step 4) in the play's `move` entry with `held`, and the card is not in play yet: it stays in the hand (or the
  // discard pile) while the prevents of its `aboutToPlay` event stand. `moves` are the play moves of the action, as the
  // page dispatched them, less any card a prevent took out. `gameReducer` sets it only while an offer of the play
  // stands, applies `moves` on Skip or Pass (step 7), and clears it. Absent: none pending.
  heldPlay?: { moves: Extract<TableAction, { type: 'move' }>[] };
  // The effect in progress (#2220), one of each kind at most. `gameReducer` sets, advances and clears it, so
  // the readers of the game model (`pendingOrderOf`) read it and walk no record. It rides the undo and redo
  // snapshots with the rest of the table. Absent when nothing is in progress.
  effect?: EffectInProgress;
}

// An addition to the player's total of a combat or engagement (#2655): the card whose ability made it, the combat it is
// for (`combatKeyOf` of its begin), and the amount, Vision of Violence's Strength of a personnel of the discard pile.
export interface CombatTotalAddition {
  title: string;
  sourceId: string;
  combat: string;
  amount: number;
}

// The effects in progress (#2220): an order (#1866) holds the entry of its `orderUsed`, its card, the order and
// the stage records taken so far; a trigger (#1904) the entry of its `triggerUsed`, its offer's address, its card and
// the stage records. The model or row, the instance, the condition and the next stage stay computed.
// The plays of the play and draw segment (#1800) are kept, latest last, each with the stage records of its "when you
// play" effect: the latest is the one in progress, and a Cancel of it (#1728) takes it out, so the play before it is
// the latest again. A play of a card with no effect is kept too, since a later play ends the effect of an earlier one.
// Each card of the resolving zone (#2594) keeps its own record, keyed by its instance id, for its stay there: the
// gameReducer adds it when a move puts the card in and drops it when the card leaves by any path.
export interface EffectInProgress {
  order?: OrderInProgress;
  trigger?: TriggerInProgress;
  plays?: PlayInProgress[];
  resolving?: ResolvingInProgress[];
}

// A card of the resolving zone (#2594): its instance id, the charge of the play that put it there (none for an
// uncharged move), whether that move came from the discard pile (a Recall, #1764, when charged), and the stage records
// of its resolve model taken so far. A card beneath the top keeps it unchanged until it is the top again. An interrupt
// a use played (#2595) names its `driver` instead: the effect in progress whose stages resolve its text, which takes it
// out when it ends. A save from before #2595 holds no driver. An interrupt a use played names that `use` too (#2596): the
// entry of the use, whose `played` event opens the card's response window, and whether it leaves removed from the game.
// One with no driver leaves when its window closes. The window of an event is that of its `play`'s entry. A save from
// before #2596 holds no use, and its interrupt has no window. While a response's card is on top of it, the order or
// trigger in progress that drives it waits in `held` (#2675), so each card keeps its own effect in progress; it goes
// back to `EffectInProgress` when the card is the top again.
export interface ResolvingInProgress {
  id: string;
  play?: Required<ChargeTarget>;
  fromDiscard?: true;
  driver?: ResolvingDriver;
  use?: ResolvingUse;
  held?: ResolvingHeld;
  // A response placed the card on the bottom of the draw deck while it resolves (#2950, Eleven of Eighteen
  // Augmentation Drone's "place that interrupt on the bottom of your deck"): it goes there when its resolve ends, in
  // place of the discard pile (`finishResolving`).
  toDeckBottom?: true;
  // A response put the event in the hand instead of destroying it (#2960, Sarin Charmer): it goes there when its
  // resolve ends, in place of the discard pile (`finishResolving`).
  toHand?: true;
  steps: EffectStepRecord[];
}

// The effect in progress of a card beneath the top of the resolving zone (#2675): the order or trigger that drives it,
// held there while a response resolves on top of it. `EffectInProgress` holds the top card's alone.
export interface ResolvingHeld {
  order?: OrderInProgress;
  trigger?: TriggerInProgress;
}

// The use that played an interrupt into the resolving zone (#2596): the index of its `orderUsed` or `triggerUsed` entry,
// and whether the card is removed from the game when it leaves, or placed on the bottom of the draw deck (#2689).
export interface ResolvingUse {
  entry: number;
  removed?: true;
  toDeckBottom?: true;
}

// The effect in progress that resolves an interrupt's text (#2595): an order, by its `orderUsed` entry, or a trigger,
// by its offer's address; or an attempt ability played from the hand (#2675), with the player's choices of its use,
// whose change applies when the window of its play closes (`withAttemptAbilityResolved`).
export type ResolvingDriver =
  | { kind: 'order'; entry: number }
  | { kind: 'trigger'; target: TriggerTarget }
  | { kind: 'attemptAbility'; choices: AttemptAbilityChoices };

// The choices of an attempt ability's use (#2675) that its change reads: the ability's index, its target, the key of
// each gain, the cards its cost took, the printed cost its cost discarded, the replacement, the requirement's skill and
// the kept roll of a selection change. A save keeps them on the card's record while the window of its play stands.
export interface AttemptAbilityChoices {
  index: number;
  targetId: string;
  targetName: string;
  gains: string[];
  costIds: string[];
  discardedCost: number;
  /** The cards that were on the cards its cost took (#2799), counted before the payment; absent with none. */
  onPaid?: number;
  replacementId?: string;
  handIds?: string[];
  requirementSkill?: string;
  revealPicks?: string[][];
}

export interface PlayInProgress {
  target: Required<ChargeTarget>;
  card: string;
  to: RecordPlace;
  condition?: PlayEffectRecord['condition'];
  steps: EffectStepRecord[];
}

export interface TriggerInProgress {
  entry: number;
  target: TriggerTarget;
  card: string;
  steps: EffectStepRecord[];
}

export interface OrderInProgress {
  entry: number;
  id: string;
  card: string;
  order: number;
  steps: EffectStepRecord[];
}

// The three segments of a turn (#1605): Play and Draw Cards, Execute Orders and Discard Excess
// Cards. Not a "phase": `AttemptPhase` is the dilemma choice and facing dilemmas.
export type TurnSegment = 'playAndDraw' | 'orders' | 'discard';

export const TURN_SEGMENTS: readonly TurnSegment[] = ['playAndDraw', 'orders', 'discard'];

// The most cards the hand holds at the end of the turn before the discard segment (#1605).
export const HAND_LIMIT = 7;

// The hand limit of the turn (#2640): `HAND_LIMIT`, or none for the rest of the turn once an ability lifted it.
export const handLimitOf = (state: Pick<TableState, 'handLimit'>): number => (state.handLimit === 'any' ? Infinity : HAND_LIMIT);

// The cards the "Draw 7" button draws at the start of a game (#1736), at no cost.
export const OPENING_HAND = 7;

// Where a tap of the next-turn button goes from `state` (#1605): orders after play and draw, then
// discard only when the hand holds more than the turn's hand limit (`handLimitOf`) or `endOfTurn`, an offer at the end of this
// turn (#1946, #2188, `endOfTurnOffered`), waits for it, then the next turn.
export function nextSegmentOf(state: Pick<TableState, 'segment' | 'hand' | 'handLimit'>, endOfTurn = false): TurnSegment | 'nextTurn' {
  if (state.segment === 'playAndDraw') return 'orders';
  if (state.segment === 'orders' && (state.hand.length > handLimitOf(state) || endOfTurn)) return 'discard';
  return 'nextTurn';
}

// A mission attempt (#1163): the mission's slot index, the attempting ship at a space mission
// (absent at a planet mission), and the two numbers the player confirmed in the popup. The numbers
// are frozen once the attempt starts: the table enforces no rules, so a personnel who joins or a
// ship that leaves changes nothing about it.
//
// An attempt has a phase (#1189): `'choose'`, the dilemma choice, where the opponent draws dilemmas
// into the dilemma hand and the stack is face up, and `'face'`, facing dilemmas, where the stack is
// face down. `drawn` counts the dilemmas the choice-phase draw took; nothing else changes it, and
// the table never stops a draw at the attempt's draw/spend number.
export type AttemptPhase = 'choose' | 'face';

export interface Attempt {
  missionIndex: number;
  shipId?: string;
  personnel: number;
  subtract: number;
  phase: AttemptPhase;
  drawn: number;
  // The opponent's draw and spend (#1759), every attempt's: N (`drawSpend`), the bot's numbers in a
  // bot game, or N changed by the attempted mission (`attemptMissions.ts`). A save from before #1759
  // restores them as `botDraw`/`botSpend`, else N.
  draw: number;
  spend: number;
  // A bot game's draw and spend (#1291), set by the player in the popup. Absent in a game with a
  // deck's dilemmas, where both are N.
  botDraw?: number;
  botSpend?: number;
  // A bot game's attempt whose stack the bot left empty at Start (#1536), so the empty stack reads
  // "No dilemmas chosen" and not as a stack the player has faced. Only `botAttempt` sets it.
  botChoseNone?: true;
  // A bot game's record of the stack (#1556): the card ids the bot chose, in stack order, and each
  // card the table revealed in `'face'`, a fetched one too, in reveal order. The bot's label counts
  // the cost of the cards revealed before the top card from them. Only `botAttempt` and `flip` set
  // them; a save from before #1556 has neither, and reads as two empty lists.
  botStack?: string[];
  botRevealed?: string[];
  // A bot game's reveal snapshot (#1587): the dilemma the table revealed last in `'face'`, and the
  // attempting personnel as it turned face up, in row order, each with its stopped flag. Equipment is
  // not in it. `flip` sets it under the condition that adds to `botRevealed`, and `resolveDilemma`
  // marks it `resolved`, once. A restore takes a fresh one for a face-up top card it does not name.
  revealSnapshot?: RevealSnapshot;
  // What the resolved dilemmas of a bot game's attempt changed in how the personnel are read, for the
  // rest of the attempt (#1597): abilities off, blocked skills, attribute changes, Overwhelmed, changed
  // requirements. Only `resolveDilemma` sets it, so one undo takes it back; it ends with the attempt.
  // Absent: none, as in a save from before #1597.
  modifiers?: PileModifiers;
  // The changes the player's abilities made for the rest of the attempt (#1835), "Weapons +5 until the end of
  // this mission attempt": only `useAttemptAbility` adds one, so one undo takes it back, and it ends with the
  // attempt, or, keyed to a dilemma, when that dilemma is no longer faced (#1956, `pruneDilemmaTimed`). Absent:
  // none, as in a save from before #1835.
  timed?: TimedChange[];
  // The attempt is about to fail (#2196): Attempt done on a mission that is not completed, while a "When … about to fail
  // a mission attempt" response answers the fail (`failAttempt`). The pending stop of 5.c is derived from it
  // (`aboutToFailEventOf`), and the next Attempt done applies the fail (`endAttempt`). `notStopped` holds the personnel a
  // prevent of the stop took out: "he is not stopped". Absent: not failing, as in a save from before #2196.
  failing?: { notStopped?: string[] };
  // How many unstopped personnel attempted as the attempt began (#2643), 1.b of Glossary › attempting missions, p. 16: the
  // attempt's end events carry it, for "a mission attempt that began with six or more personnel". One who joins later
  // does not count. Absent: a save from before, whose end gives no count.
  began?: number;
  // How many dilemmas were beneath the player's missions as the attempt began (#2928, `dilemmasBeneathMissionsOf`), for
  // "When you begin a mission attempt here, reduce … for each dilemma beneath your missions until the end of the mission
  // attempt": one placed beneath later does not count. Absent: none, or a save from before.
  beganBeneath?: number;
  // The mission slots the player completed this game as the attempt began, in order (#2964, `gameCompletionsOf` of the
  // log), which the game layer stamps on the start (`withShuffleOrders`): Maxwell Forrest's "if the first mission you
  // completed this game was a space mission". Absent: none known.
  completions?: number[];
  // The ids of the player's personnel stopped as the attempt began (#2671, `stoppedPersonnelIdsOf`): the attempt's end
  // entries name the personnel stopped at the end and not here, "who became stopped during that mission attempt"
  // (Indomitable). Absent: a save from before, whose end names none.
  stoppedAtStart?: string[];
}

/** How many dilemmas are beneath the player's missions (#2928): the cards of type dilemma under each mission card. */
export const dilemmasBeneathMissionsOf = (table: Pick<TableState, 'missions'>): number =>
  table.missions.reduce((n, slot) => n + slot.underMission.filter((c) => c.card?.type === 'dilemma').length, 0);

/** The ids of the player's stopped personnel on the table (#2671): of the away teams and the crews, never the brig. */
export const stoppedPersonnelIdsOf = (table: Pick<TableState, 'missions'>): string[] =>
  table.missions.flatMap((slot) =>
    [...slot.awayTeam, ...slot.ships.flatMap((sh) => sh.crew ?? [])]
      .filter((c) => c.card?.type === 'personnel' && c.stopped)
      .map((c) => c.id),
  );

// What a start of an attempt carries besides the attempt's fields (#1759).
export interface AttemptStartExtras {
  draw?: number;
  spend?: number;
  drawCards?: number;
  changes?: string[];
  // A download as the attempt begins (#1828, #2099): the card of the draw deck it takes into the hand, and the order
  // the page chose for the shuffle after it.
  downloadId?: string;
  downloadOrder?: string[];
  // The rules the attempt breaks as it begins (#1917, `attemptWarningsOf`), which `withShuffleOrders` stamps while
  // "Check uniqueness and limits" is on. The reducer ignores them and the log keeps them.
  ruleWarnings?: RuleWarning[];
  // The bot's dilemmas in the player's core that it used as the attempt begins (#3191, Inferiority's "remove this
  // dilemma from the game"): the start removes them, in a bot game only, and refuses an id that is no dilemma of the core.
  removedDilemmas?: string[];
}

export interface RevealSnapshot {
  dilemmaId: string;
  personnel: { id: string; stopped: boolean }[];
  resolved?: true;
  // The roll of a dilemma that selects at random (#1594, #1628), as the `flip` that took the snapshot
  // carries it: the card ids of each random select, in call order. The Resolve plays with it, so the
  // preview, the press and a reload name the same personnel.
  picks?: string[][];
  // The attempt's modifiers as the card turned face up (#1597), which the label and the Resolve of this
  // card read, so a Resolve that changes them does not count again for the card that changed them.
  // Absent: none.
  modifiers?: PileModifiers;
  // The dilemma was overcome over the spend at its reveal (#1760), with the rest of the stack, by its
  // Resolve: the strip then points to Done.
  overcome?: true;
  // The progress of its Resolve (#2059): the actions applied so far, in order, each as it was applied (its
  // kind and card ids, and for a check who met it). A re-play keeps them and reads the table only for the
  // actions after them (`pileResolveOf`'s `applied`). Absent: nothing applied, as in a save from before #2059.
  applied?: PileAction[];
  // The actions of its Resolve that a "prevent" response prevented before they applied (#2076), next to `applied`: the
  // re-play leaves their personnel untouched (`pileResolveOf`'s `prevented`), and the rest of the dilemma goes on. The
  // use of the response writes it; an undo takes it back with the table. Absent: none prevented.
  preventedActions?: PreventedAction[];
  // The card that prevented the whole dilemma (#2140), by a use of a `dilemma.revealed` prevent row
  // (`preventsRevealedDilemma`), as the log names it, by its card title. The use writes it; an undo takes it back with
  // the table. Absent: no such use; a standing mandatory one still prevents it (`revealedPreventionOf`).
  preventedBy?: string;
  // The player's choice of a dilemma that has the player choose (#2077), card ids, recorded by a press that stops
  // before the action the choice feeds, because an "about to" response answers it (`botResolveSplitOf`). The Resolve
  // then plays with it in place of the selection, so the pending action and its offers stand on the table. Absent:
  // the selection of the attempting row is the choice, as before.
  chosen?: string[];
  // The stops of the placed dilemmas' `dilemma.aboutToFace` hooks (#2185), step 3.g, which the `flip` applied before it
  // took the snapshot, so its personnel are stopped here: the label and the Resolve play the dilemma with `hooksDone`.
  // Absent: none, and a save from before #2185 plays the hooks as before.
  hooks?: FaceHookStop[];
  // The player answered the dilemma's own reveal offer (#3309, `revealOfferOf`): destroyed events of the core, or skipped.
  // The offer is gone, and the Resolve no longer waits on it. Absent: not answered yet.
  revealOfferTaken?: true;
}

// A stop of a placed dilemma's 3.g hook (#2185): the placed dilemma, as the bot's pile names it, and the card ids.
export interface FaceHookStop {
  by: string;
  ids: string[];
}

// The effects of a dilemma on the attempting cards (#1587), each one or two table actions:
// `stop` a `setStopped`, `kill` a `move` to the discard pile, `remove` that move and then a
// `setRemovedFromGame`, `brig` a `move` to the bot's brig, `takeCommand` a `move` to the bot's commanded cards with
// `commander: 'bot'` (#2450), `holdInCore` a `move` to the core, and
// `returnToHand` a `move` to the hand, and `topOfDeck` a `move` to the top of the draw deck (#1846). An exchange (#3310)
// is an `aboard`, a `move` from the attempt into the crew of the change's `ship`, and a `joinFromShip`, a `move` from that
// crew into the attempt.
export type ResolveOp =
  'stop' | 'kill' | 'remove' | 'brig' | 'takeCommand' | 'holdInCore' | 'returnToHand' | 'topOfDeck' | 'join' | 'aboard' | 'joinFromShip';

export interface ResolveChange {
  op: ResolveOp;
  ids: string[];
  /** The card id of the ship of an exchange (#3310). */
  ship?: string;
}

// What the log of a `resolveDilemma` needs beside the changes, as the page computed it: a count of
// the cards of an op the player had already done by hand, or a card whose effect goes by the table.
export type ResolveNote = { kind: 'alreadyDone'; op: ResolveOp; done: number; of: number } | { kind: 'byTable'; text: string };

// The score counter's range (#719) and the amount each button press changes it by.
export const SCORE_MIN = 0;
export const SCORE_MAX = 140;
export const SCORE_STEP = 5;

export type TableAction =
  // A tap on a face-down pile moves its top card to a hand. The draw deck and the hand are one
  // pair (#596); the dilemma pile and the dilemma hand are the other (#604).
  // `counted` marks the draw of the dilemma choice (#1189): during an attempt it adds 1 to
  // `attempt.drawn` when a card moved. Outside an attempt it is a plain draw.
  // `order` is the shuffle of a draw that `drawReshuffles` (#1283): the instance ids of the dilemma
  // pile in the order the page chose (#1401), so the reducer calls no random function.
  // `cost` is the charge of the draw in the play and draw segment (#1606, `drawCharge`), which the
  // page adds before the dispatch for the log. The reducer ignores it, as it ignores `counted`.
  // `held` (#2439) holds a counter draw before its card moves (`TableState.heldDraw`); `gameReducer` sets it.
  | {
      type: 'drawCard';
      from: FlatZone;
      to: FlatZone;
      counted?: boolean;
      order?: string[];
      cost?: number;
      ruleWarnings?: RuleWarning[];
      held?: true;
    }
  // `position` chooses which end of the destination array the moved card lands on: 'bottom'
  // (the default, when omitted) keeps every existing call site's behaviour — the moved card (and
  // any crew it releases) goes after the destination's existing cards, same as always. 'top'
  // puts it before them instead, so it becomes index 0 — the card a later `draw` takes first
  // (#607). Only the dilemma pile's two drop halves pass this; every other destination is
  // unordered from the player's point of view, so nothing else needs it.
  // `cost` is the printed cost of a card played from the hand in the play and draw segment (#1606,
  // `moveCharge`), which the page adds before the dispatch for the log. The reducer ignores it.
  // `costSource` is where a cost the table suggested came from (#1654): a cost model or a download.
  // `costUses` are the uses the cards on the table offer for the play (#1713), for the log.
  // `costReveal` are the cards of the opponent's dilemma pile the play reveals (#1738), which the moves
  // after it in the same batch put on the bottom of that pile; the page opens the reveal panel on them.
  // `costDiscard` are the cards of the draw deck the play discards from its top (#1744), which the moves
  // after it in the same batch put in the discard pile.
  // `ruleWarnings` are the play rules the move breaks (#1821, `ruleWarningsOf` in `playRules.ts`), which the
  // page stamps on it while "Check uniqueness and limits" is on, for the log. The reducer ignores them.
  // `becomes` is the affiliation a play makes the card (#3091, `playedBecomesOf`), which the page stamps on the play; the
  // reducer keeps it on the landed card as its `keptAffiliation`. `usesHost` is the ship whose own host clause of one play
  // each turn the play uses (#3091, `usesHostOfTurn`), stamped the same way: marked on `turnTimed`, which the next turn clears.
  | {
      type: 'move';
      id: string;
      to: MoveTarget;
      position?: 'top' | 'bottom';
      cost?: number;
      costSource?: CostSource;
      costUses?: CostUse[];
      costReveal?: string[];
      costDiscard?: string[];
      ruleWarnings?: RuleWarning[];
      becomes?: string;
      usesHost?: string;
    }
  // `picks` is the roll the page made for the reveal snapshot this flip takes (#1594,
  // `withShuffleOrders` in `game/withShuffleOrders.ts`), which the snapshot keeps, so the reducer stays pure.
  // `hooks` (#2185): the stops the placed dilemmas' `dilemma.aboutToFace` hooks make before the revealed dilemma is
  // faced (`faceHooksOf`), rolled by the page too. The reducer stops them before it takes the snapshot, and the
  // snapshot keeps them.
  | { type: 'flip'; id: string; picks?: string[][]; hooks?: FaceHookStop[] }
  // Let's Try That Again, Shall We? (#1847, `selectAgainEventOf`): the event `eventId` of the core goes
  // to the discard pile and the reveal snapshot's roll is `picks`, a fresh roll the page made
  // (`withShuffleOrders`), so the reducer stays pure.
  | { type: 'selectAgain'; eventId: string; picks?: string[][] }
  // Dessert Disaster (#1847, `replacePickOptionsOf`): the interrupt `cardId` of the hand goes to the
  // discard pile and `to`, a [Stf] personnel of the row, takes the place of `from` in the snapshot's roll.
  | { type: 'replacePick'; cardId: string; from: string; to: string }
  // The answer to the revealed dilemma's own reveal offer (#3309, `revealOfferOf`): the events `ids` of the core go to the
  // discard pile, destroyed, and the snapshot marks the offer taken. No ids is the Skip.
  | { type: 'destroyRevealEvents'; ids: string[] }
  // Turns a double-sided mission over (#765): toggles its `flipped` flag. Does nothing to a
  // mission with no `backimagefile`, or to a card that is not a mission card in its slot.
  | { type: 'flipMission'; id: string }
  // Puts the cards of one card list panel's location in a random order (#680): the order in the table
  // state itself, not just the panel's display order, so the table and the next time the panel
  // opens both show the same shuffled order. Never changes a ship's crew or any other field of a
  // card instance, and changes a card's face only in the dilemma pile, which it turns face down
  // (#987). `order` is the result, the instance ids in the order the page chose (#1401,
  // `withShuffleOrders` in `game/withShuffleOrders.ts`), so the reducer stays pure and a redo or a replay gives
  // the same order. With no order the cards keep their order.
  | { type: 'shuffle'; location: ShuffleLocation; order?: string[] }
  // Moves one card of the dilemma stack to sit where another card of the same stack currently
  // sits (#632): a drag inside the stack's own popup, dropped on top of a neighbour, reorders the
  // stack in the table state itself — the popup's array order, closing and reopening the popup
  // keeps the new order, and the reveal order (#630/#733's index-0-is-first-revealed convention)
  // changes with it. `overId` names the card being dropped on, rather than a raw index, since
  // that is what a drop event on the popup naturally resolves to; a no-op (dropping a card on
  // itself, or on a card no longer in the stack) leaves the state unchanged. Since #1070 it also
  // reorders the draw deck and the dilemma pile, from the reveal panel of their top cards, so it
  // names the zone.
  | { type: 'reorder'; zone: ReorderZone; id: string; overId: string }
  // Sets one or more personnel cards' `stopped` flag to a single value (#681), wherever each
  // currently sits — including aboard a ship as crew, the same reach `flip` lacks. `ids` lets
  // the card list panel's "Stop"/"Unstop" button (a selection of more than one card) and the card
  // preview's own single-card button (#679) share one action; a per-card toggle would go out of
  // step on a mixed selection (some stopped, some not), so this always sets the same explicit
  // value on every id, rather than flipping each one's current value. Reuses `cardsAt`/
  // `withCardsAt` (the same helpers `move` uses) instead of per-zone branches, since setting
  // `stopped` has no zone-dependent behaviour to encode.
  | { type: 'setStopped'; ids: string[]; stopped: boolean }
  // Sets one or more cards' `removedFromGame` flag to a single value (#1564), the same way
  // `setStopped` does: the discard pile panel's Remove from game button acts on its selection.
  | { type: 'setRemovedFromGame'; ids: string[]; removedFromGame: boolean }
  // Sets the card a card named (#1789), or clears it with no `named`. The game reducer logs it, or amends
  // the move that just placed the card, so the placement and its name are one undo.
  | { type: 'setNamed'; id: string; named?: string; namedTurn?: number; namedInPlay?: true }
  // Sets the affiliation a card became (#2025), or clears it with no `affiliation`, as `setNamed` sets a name.
  | { type: 'setKeptAffiliation'; id: string; affiliation?: string }
  // Marks a mission complete or not complete (#991), by its slot index, to an explicit value like
  // `setStopped`. Does nothing to an index out of range or a slot with no mission card. It never
  // changes the score: the points a mission earns vary, so scoring stays manual (`adjustScore`).
  // `usedSkills` and `branch` (#2262): the cover the player chose for a completion; absent, the record takes the
  // default cover (`defaultCoverOf`). The table keeps no cover: only the record and its event do.
  | { type: 'setMissionCompleted'; missionIndex: number; completed: boolean; usedSkills?: SkillUse[]; branch?: number }
  // Raises the turn counter by one and unstops every stopped personnel card, in every zone
  // (#718): the flat zones, every mission's piles, every ship row, and every ship's crew.
  | { type: 'nextTurn' }
  // The "Draw 7" button of a new game (#1736): moves the top `OPENING_HAND` cards of the draw deck
  // (fewer when it is short) to the end of the hand in one step, and clears `openingHand`. It carries
  // no `cost`, so it spends no counter. Does nothing on an empty draw deck.
  | { type: 'drawOpeningHand' }
  // The next-turn button (#1605): moves the turn to the segment `nextSegmentOf` names, or, at the end
  // of the turn, does what `nextTurn` does. `endOfTurn`, which the game reducer fills in from the log
  // (#1946), sends orders to discard for an end-of-turn trigger.
  | { type: 'advanceSegment'; endOfTurn?: boolean }
  // Changes the score counter by `delta` (#719), clamped to SCORE_MIN..SCORE_MAX: a delta that
  // would take the score past either limit stops there instead.
  | { type: 'adjustScore'; delta: number }
  // Starts a mission attempt (#1163). Does nothing while an attempt is in progress, or at a slot
  // with no mission card. The Attempt button's visibility (`canAttempt`) owns every other rule.
  // A new attempt starts in the choice phase with no dilemma drawn (#1189).
  // `draw` and `spend` default to `botDraw`/`botSpend`, else N. `drawCards` (#1759) draws that
  // many cards of the draw deck into the hand, free, fewer when it is short, in the same step, and
  // `changes` names the mission's changes for the log.
  // `botSplit` (#2151): the start of a bot game's Start that waits in step 2.a for a response before the bot
  // draws (`botDrawDilemmas`); only the log reads it.
  | ({ type: 'startAttempt' } & Omit<Attempt, 'phase' | 'drawn' | 'draw' | 'spend'> & AttemptStartExtras & { botSplit?: true })
  // Switches the attempt in progress to a phase (#1189). To `'face'` it turns every card of the
  // dilemma stack face down and sends every card of the dilemma hand to the bottom of the dilemma
  // pile, face up, in hand order. To `'choose'` it turns the stack face up and moves no card. Does
  // nothing with no attempt in progress, or when the attempt is already in that phase.
  | { type: 'setAttemptPhase'; phase: AttemptPhase }
  // Start in a bot game (#1299): one player action. The page drew the dilemmas and the bot chose the
  // stack before the dispatch, so the reducer stays deterministic. `pile` is the dilemma pile after
  // the draw, `drawn` the ids of the drawn cards in draw order, taken out of the current pile, and
  // `stack` the ids the bot put in the stack, in stack order. `random` says the bot chose at random.
  // `redrawn`, when the bot used a `botDeck` row on `dilemmasDrawn` (#1563, #1906), holds the ids of its
  // first draw, which it put on the bottom of the pile before it drew `drawn`; `pile` is then the pile
  // after both draws. It refuses exactly when `startAttempt` does, and when a drawn id is not in the
  // pile, and a redraw when its deck lacks the row. The row's once-a-game limit is counted from the log,
  // so the game layer refuses a second redraw (`botRedrawUseOf` in `game/pending.ts`, #2113).
  | ({ type: 'botAttempt' } & AttemptStartExtras &
      Omit<
        Attempt,
        'phase' | 'drawn' | 'draw' | 'spend' | 'botDraw' | 'botSpend' | 'botChoseNone' | 'botStack' | 'botRevealed' | 'revealSnapshot'
      > & {
        botDraw: number;
        botSpend: number;
        pile: CardInstance[];
        drawn: string[];
        stack: string[];
        random: boolean;
        redrawn?: string[];
        // The label of the mission that let the bot search its pile for `drawn` (#2907); only the log reads it.
        chosenBy?: string;
      })
  // The bot's draw of a split Start (#2151): the second half of `botAttempt`, for a bot attempt that
  // `startAttempt` began and that waited in step 2.a ("about to draw dilemmas") while a response was
  // offered. The page drew `attempt.draw` and searched with `attempt.spend`, as the responses left them.
  // `pile`, `drawn`, `stack`, `random` and `redrawn` are `botAttempt`'s. It refuses unless the attempt is
  // a bot game's, in the choice, with nothing drawn.
  | {
      type: 'botDrawDilemmas';
      pile: CardInstance[];
      drawn: string[];
      stack: string[];
      random: boolean;
      redrawn?: string[];
      chosenBy?: string;
    }
  // Ends the attempt in progress, and moves every dilemma still in the dilemma stack under the
  // attempted mission, face up, in stack order (#1170). Does nothing when no attempt is in progress.
  // `notFailed` (#2982): an end by a card's text before the check of the requirements, which does not fail.
  | { type: 'endAttempt'; notFailed?: true }
  // The attempt is about to fail (#2196): `Attempt.failing`, on a mission that is not completed.
  | { type: 'failAttempt' }
  // Applies the effects of the revealed top card of a bot game's stack (#1587), in order, to the
  // cards still in the attempting row, and marks the reveal snapshot resolved. It never unstops a
  // card and never moves one back, but for a `join` (#3189), which frees a captive of the bot's brig into the row. It does nothing unless the snapshot names `dilemmaId`, the face-up
  // top card of the stack in `'face'`, and is not resolved yet. `dilemma` and `notes` are for the log.
  // `modifiers`: the attempt's whole modifiers after the dilemma (#1597), when it changed them.
  // `modifiersClause`: the log's words for what the dilemma added to them (#1598). `move`: where the
  // dilemma goes after the personnel changes (#1599), a `move` of `dilemmaId`; absent, it stays.
  // `restToPile`: the rest of the stack, which a dilemma that ends it sends to the bottom of the dilemma
  // pile (#1600). `fetchedId`: the card a fetch puts on top of the stack, face down (#1600). `steps`:
  // the selection and the checks of a kept roll (#1628), as card ids, for the log (#1629). `overcome`:
  // the mission's cost change took the dilemma past the spend (#1760), "Stakoron II raised the cost past
  // the spend"; `restUnder`, the rest of the stack, goes beneath the mission after it, face up, in stack
  // order, and the snapshot records the overcome.
  | {
      type: 'resolveDilemma';
      dilemmaId: string;
      changes: ResolveChange[];
      dilemma: string;
      notes?: ResolveNote[];
      steps?: PileSteps;
      modifiers?: PileModifiers;
      modifiersClause?: string;
      move?: { to: MoveTarget; position?: 'top' | 'bottom' };
      fetchedId?: string;
      restToPile?: string[];
      overcome?: string;
      restUnder?: string[];
      // The card that prevented and overcame the dilemma (#1761), for the log: the action has no
      // changes and its move goes beneath the mission.
      prevented?: string;
      // The card that named the dilemma at the mission (#1789), the source of a `returnRevealedDilemma` row, for the log:
      // the action has no changes and its move goes to the bottom of the dilemma pile.
      returned?: string;
      // The limit its placement breaks (#1821), stamped by the page as on a `move`, for the log.
      ruleWarnings?: RuleWarning[];
      // The dilemma's actions this press applies (#2059), from the snapshot's progress on, and `total`, the
      // length of the whole list. The reducer adds them to the snapshot's `applied`, and the dilemma is
      // resolved, and moves, only once the progress reaches `total`. Absent, as in a save from before
      // #2059: the press applies every action and resolves it.
      actions?: PileAction[];
      total?: number;
      // The player's choice (#2077), which a press with no actions records on the snapshot (`RevealSnapshot.chosen`).
      chosen?: string[];
      // The cards of the dilemma pile a Consume places beneath the attempted mission (#2485, `consumeOf`), face up, in
      // pile order, after the dilemmas already there, before the press's first action. Only the first press carries it.
      consumed?: string[];
    }
  | { type: 'reset'; cards: CardInstance[]; missions: CardInstance[]; dilemmas: CardInstance[]; opponent?: 'bot'; botPile?: BotPileInfo }
  // Replaces the whole table with a saved game (#975). `fromSavedGame` in `savedGame.ts` builds the
  // state, and the caller passes its max instance ID to `seedInstanceIds` first.
  | { type: 'restore'; state: TableState }
  // The fixture deal of `/decks/practice?fixture=piles` (#802): deals like `reset`, with a hand of
  // `FIXTURE_HAND` cards of its own, since `reset` deals no hand (#1115, #1116). It puts
  // `FIXTURE_AWAY_TEAM` personnel into the first mission's away team, and a ship with
  // `FIXTURE_CREW` personnel aboard into the third mission's ship row (#802, #1166), a space mission
  // of the fixture deck. It also puts `FIXTURE_BRIG` personnel into the brig, `FIXTURE_CORE` events
  // into the core, and `FIXTURE_PLACED` events on the crewed ship, and deals `FIXTURE_UNDER_MISSION`
  // dilemmas under the same third mission (#1024). It deals no dilemma stack (#1170): the stack
  // holds cards only during an attempt, so the next `FIXTURE_DILEMMA_STACK` dilemmas stay on top of
  // the dilemma pile, where `fixtureAttemptStack` takes them for `?fixture=attempt`. The cards come
  // from the deck itself, taken in deck order, so a deck in a fixed order places the same cards
  // every time. `extraHand` and `extraCrew` (#1654, `?fixture=costs`) join the hand after its own
  // cards and the crewed ship's crew after its personnel, and `extraCore` (#1666,
  // `?fixture=attributes`) the core after its events. `extraDrawTop` (#1763, `?fixture=dissident`) goes on
  // top of the draw deck, and `extraDiscard` (#1764, `?fixture=recall`) into the discard pile.
  // `extraShips` (#1856, `?fixture=playable`) puts each ship, with no crew, at the end of its slot's ship row.
  // `extraPlacedOnShip` (#2019, `?fixture=orders`) joins the cards placed on the crewed ship after its events.
  // `extraPlacedOnMission` (#2488, `?fixture=voyager`) places each slot's cards on its mission card.
  // `noHand` (#2518, `?fixture=watch-dog`) deals the hand of 7 into the draw deck, so the hand holds only `extraHand`.
  // `noCore` (#3309, `?fixture=bot-kobayashi`) deals the core's 4 events into the draw deck, so the core holds only `extraCore`.
  | {
      type: 'resetWithPiles';
      cards: CardInstance[];
      missions: CardInstance[];
      dilemmas: CardInstance[];
      opponent?: 'bot';
      botPile?: BotPileInfo;
      extraHand?: CardInstance[];
      extraCrew?: CardInstance[];
      extraCore?: CardInstance[];
      extraDrawTop?: CardInstance[];
      extraDiscard?: CardInstance[];
      extraShips?: { slot: number; ship: CardInstance }[];
      extraPlacedOnShip?: CardInstance[];
      extraPlacedOnMission?: { slot: number; cards: CardInstance[] }[];
      noHand?: boolean;
      noCore?: boolean;
    };

export const FIXTURE_HAND = 7;
export const FIXTURE_AWAY_TEAM = 20;
export const FIXTURE_CREW = 12;
export const FIXTURE_BRIG = 2;
export const FIXTURE_CORE = 4;
export const FIXTURE_PLACED = 1;
export const FIXTURE_UNDER_MISSION = 3;
export const FIXTURE_DILEMMA_STACK = 4;
// The mission whose ship row and `underMission` the fixture fills, not the away team's mission. It is
// Bilana System in the fixture deck, a space mission, where a ship can be (#1166).
export const FIXTURE_SHIP_SLOT = 2;

export const ZONE_FACE: Record<FlatZone, Face> = {
  drawDeck: 'down',
  hand: 'up',
  discard: 'up',
  core: 'up',
  brig: 'up',
  dilemmaPile: 'down',
  dilemmaHand: 'up',
  dilemmaStack: 'down',
  botBrig: 'up',
  botCommanded: 'up',
};

// The resolving event is face up (#1727).
const RESOLVING_FACE: Face = 'up';

// A ship row's face convention, kept apart from ZONE_FACE since a ship row is not a top-level
// Zone: a ship is always played face up (parent design, issue #130).
const SHIP_ROW_FACE: Face = 'up';

// A crew card's face convention: always face up, shown face up in the ship's preview (#600).
const CREW_FACE: Face = 'up';

// A placed card is always face up (#809).
const ON_FACE: Face = 'up';

// A mission pile's face convention: personnel/equipment go into the away team face down
// (matching the parent design's default for a personnel/equipment card in play). A dilemma moved
// under the mission is always face up, matching the parent design's zone for it (#606).
const MISSION_PILE_FACE: Record<MissionPileName, Face> = {
  awayTeam: 'down',
  underMission: 'up',
};

// The printed span of a mission card and the printed Range of a ship (#1634), both in `shipRange.ts`.
export { printedRange, printedSpan };

// The range a move of a ship between two ship rows uses (#1634): the span total of the move,
// `moveSpanTotal` (#1635), the printed spans of the mission it leaves and the mission it goes to,
// with the quadrant rule and the span models. A move that is not one
// uses none, so `undefined`.
export function moveRangeCost(state: TableState, from: TableZone, to: MoveTarget, ship: CardInstance): number | undefined {
  if (typeof from !== 'object' || from.zone !== 'shipRow' || !isShipRowLocation(to) || from.missionIndex === to.missionIndex) {
    return undefined;
  }
  return moveSpanTotal(state.missions, from.missionIndex, to.missionIndex, ship, state.core, state.spanOnce);
}

export const initialTableState: TableState = {
  drawDeck: [],
  hand: [],
  discard: [],
  core: [],
  brig: [],
  dilemmaPile: [],
  dilemmaHand: [],
  dilemmaStack: [],
  botBrig: [],
  botCommanded: [],
  resolving: [],
  missions: Array.from({ length: MISSION_SLOTS }, () => ({
    mission: null,
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
  turn: 1,
  segment: 'playAndDraw',
  score: 0,
};

let nextInstanceId = 0;

// A simple counter is enough here: ids only need to be unique within one dealt deck, and
// jsdom's crypto (used in tests) doesn't implement `randomUUID`.
const generateInstanceId = (): string => {
  nextInstanceId += 1;
  return `card-${nextInstanceId}`;
};

// Moves the counter past the largest `card-N` of a restored game (#975), so an instance created
// after a restore never repeats an ID. It never moves the counter back.
export function seedInstanceIds(maxId: number): void {
  nextInstanceId = Math.max(nextInstanceId, maxId);
}

// Gives each expanded deck row a stable, unique id so a specific copy of a duplicated card
// can be moved on its own. Defaults to face down (the draw deck's convention); callers dealing
// straight to a face-up zone (the missions) pass 'up' explicitly.
export function createCardInstances(cards: any[], face: Face = ZONE_FACE.drawDeck): CardInstance[] {
  return cards.map((card) => ({ id: generateInstanceId(), card, face }));
}

const isShipRowLocation = (value: MoveTarget): value is ShipRowLocation =>
  typeof value === 'object' && value !== null && value.zone === 'shipRow';

const isCrewLocation = (value: MoveTarget): value is CrewLocation => typeof value === 'object' && value !== null && value.zone === 'crew';

const isMissionPileLocation = (value: MoveTarget): value is MissionPileLocation =>
  typeof value === 'object' && value !== null && value.zone === 'missionPile';

const isPlacedOnLocation = (value: MoveTarget): value is PlacedOnLocation =>
  typeof value === 'object' && value !== null && value.zone === 'on';

const findZone = (state: TableState, id: string): Zone | null => {
  if (state.drawDeck.some((c) => c.id === id)) return 'drawDeck';
  if (state.hand.some((c) => c.id === id)) return 'hand';
  if (state.discard.some((c) => c.id === id)) return 'discard';
  if (state.core.some((c) => c.id === id)) return 'core';
  if (state.brig.some((c) => c.id === id)) return 'brig';
  if (state.dilemmaPile.some((c) => c.id === id)) return 'dilemmaPile';
  if (state.dilemmaHand.some((c) => c.id === id)) return 'dilemmaHand';
  if (state.dilemmaStack.some((c) => c.id === id)) return 'dilemmaStack';
  if (state.botBrig.some((c) => c.id === id)) return 'botBrig';
  if ((state.botCommanded ?? []).some((c) => c.id === id)) return 'botCommanded';
  if (state.resolving.some((c) => c.id === id)) return 'resolving';
  return null;
};

const findShipRow = (state: TableState, id: string): ShipRowLocation | null => {
  const missionIndex = state.missions.findIndex((slot) => slot.ships.some((s) => s.id === id));
  return missionIndex === -1 ? null : { zone: 'shipRow', missionIndex };
};

// Finds the ship instance with the given id in any mission's ship row, regardless of which
// mission currently holds it.
const findShipInstance = (state: TableState, shipId: string): CardInstance | null => {
  for (const slot of state.missions) {
    const ship = slot.ships.find((s) => s.id === shipId);
    if (ship) return ship;
  }
  return null;
};

// Finds the card with the given id that can take a placed card (#809): a card in the core or the
// brig, a mission card, or a ship on a ship row. A card anywhere else, including one already
// placed on another card, cannot take one, so this returns null for it.
const findPlacedOnTarget = (state: TableState, targetId: string): CardInstance | null => {
  const flat = state.core.find((c) => c.id === targetId) ?? state.brig.find((c) => c.id === targetId);
  if (flat) return flat;
  const slot = state.missions.find((s) => s.mission?.id === targetId);
  if (slot) return slot.mission;
  return findShipInstance(state, targetId);
};

// Every card on the table that can take a placed card, wherever it sits, for the searches that
// need to look inside each one's `placedOn` array.
const placedOnTargets = (state: TableState): CardInstance[] => [
  ...state.core,
  ...state.brig,
  ...state.missions.flatMap((slot) => [...(slot.mission ? [slot.mission] : []), ...slot.ships]),
];

const findOnLocation = (state: TableState, id: string): PlacedOnLocation | null => {
  const target = placedOnTargets(state).find((t) => t.placedOn?.some((c) => c.id === id));
  return target ? { zone: 'on', targetId: target.id } : null;
};

const findCrewLocation = (state: TableState, id: string): CrewLocation | null => {
  for (const slot of state.missions) {
    for (const ship of slot.ships) {
      if (ship.crew?.some((c) => c.id === id)) return { zone: 'crew', shipId: ship.id };
    }
  }
  return null;
};

// Finds a card in any of a mission's piles (the away team, #602; under the mission, #606),
// across all mission slots.
const findMissionPileLocation = (state: TableState, id: string): MissionPileLocation | null => {
  for (let i = 0; i < state.missions.length; i++) {
    const slot = state.missions[i];
    if (slot.awayTeam.some((c) => c.id === id)) return { zone: 'missionPile', missionIndex: i, pile: 'awayTeam' };
    if (slot.underMission.some((c) => c.id === id)) return { zone: 'missionPile', missionIndex: i, pile: 'underMission' };
  }
  return null;
};

// A card's location on the table, for callers (the flip action, and the page's preview) that
// need to find a card regardless of whether it sits in one of `move`'s zones, in the `missions`
// array as a mission card, in a mission's ship row, or aboard a ship as crew. `missions` is a
// positional array rather than a zone a card moves in and out of, so the mission card itself
// stays outside the `MoveTarget` union that `move` targets; a ship in a ship row, and a crew
// card aboard a ship, both do move, so their locations are a `ShipRowLocation`/`CrewLocation`.
export type TableZone = Zone | 'missions' | ShipRowLocation | CrewLocation | MissionPileLocation | PlacedOnLocation;

/** Whether the card `id` cannot be stopped until the end of the turn (#3090, `TimedChange.cannotBeStopped`). */
export const cannotBeStoppedOn = (table: Pick<TableState, 'turnTimed'>, id: string): boolean =>
  (table.turnTimed ?? []).some((t) => t.targetId === id && t.cannotBeStopped === true);

export function findInstanceAnywhere(state: TableState, id: string): { instance: CardInstance; zone: TableZone } | null {
  const zone = findZone(state, id);
  if (zone) {
    return { instance: cardsAt(state, zone).find((c) => c.id === id)!, zone };
  }
  const missionIdx = state.missions.findIndex((slot) => slot.mission?.id === id);
  if (missionIdx !== -1) {
    return { instance: state.missions[missionIdx].mission!, zone: 'missions' };
  }
  const shipRow = findShipRow(state, id);
  if (shipRow) {
    const ships = state.missions[shipRow.missionIndex].ships;
    return { instance: ships.find((s) => s.id === id)!, zone: shipRow };
  }
  const crewLocation = findCrewLocation(state, id);
  if (crewLocation) {
    const ship = findShipInstance(state, crewLocation.shipId)!;
    return { instance: ship.crew!.find((c) => c.id === id)!, zone: crewLocation };
  }
  const missionPile = findMissionPileLocation(state, id);
  if (missionPile) {
    const cards = state.missions[missionPile.missionIndex][missionPile.pile];
    return { instance: cards.find((c) => c.id === id)!, zone: missionPile };
  }
  const onLocation = findOnLocation(state, id);
  if (onLocation) {
    const target = findPlacedOnTarget(state, onLocation.targetId)!;
    return { instance: target.placedOn!.find((c) => c.id === id)!, zone: onLocation };
  }
  return null;
}

const flipFace = (face: Face): Face => (face === 'up' ? 'down' : 'up');

// Reads the cards at a move source or destination, regardless of whether it is a top-level
// zone (drawDeck/hand/discard), a mission's ship row, or a ship's crew.
// The top card of the resolving zone (#2594), the latest one in, whose effect runs; null when nothing resolves.
export const resolvingTop = (state: Pick<TableState, 'resolving'>): CardInstance | null =>
  state.resolving[state.resolving.length - 1] ?? null;

export const cardsAt = (state: TableState, location: MoveTarget): CardInstance[] => {
  if (isShipRowLocation(location)) return state.missions[location.missionIndex].ships;
  if (isCrewLocation(location)) return findShipInstance(state, location.shipId)?.crew ?? [];
  if (isMissionPileLocation(location)) return state.missions[location.missionIndex][location.pile];
  if (isPlacedOnLocation(location)) return findPlacedOnTarget(state, location.targetId)?.placedOn ?? [];
  return state[location];
};

// Writes the cards at a move source or destination, the counterpart to `cardsAt`.
const withCardsAt = (state: TableState, location: MoveTarget, cards: CardInstance[]): TableState => {
  if (isShipRowLocation(location)) {
    const missions = state.missions.map((slot, i) => (i === location.missionIndex ? { ...slot, ships: cards } : slot));
    return { ...state, missions };
  }
  if (isCrewLocation(location)) {
    const missions = state.missions.map((slot) => ({
      ...slot,
      ships: slot.ships.map((s) => (s.id === location.shipId ? { ...s, crew: cards } : s)),
    }));
    return { ...state, missions };
  }
  if (isMissionPileLocation(location)) {
    const missions = state.missions.map((slot, i) => (i === location.missionIndex ? { ...slot, [location.pile]: cards } : slot));
    return { ...state, missions };
  }
  if (isPlacedOnLocation(location)) {
    // The card that takes the placed cards can sit in the core, the brig, a mission slot, or a
    // ship row, so every one of them is checked; an empty `placedOn` goes back to absent.
    const placedOn = cards.length ? cards : undefined;
    const update = (c: CardInstance): CardInstance => (c.id === location.targetId ? { ...c, placedOn } : c);
    return {
      ...state,
      core: state.core.map(update),
      brig: state.brig.map(update),
      missions: state.missions.map((slot) => ({
        ...slot,
        mission: slot.mission && update(slot.mission),
        ships: slot.ships.map(update),
      })),
    };
  }
  return { ...state, [location]: cards };
};

// The face a card takes on entering a location, read from the state: the dilemma stack is face up
// during the dilemma choice of an attempt (#1189), and takes `ZONE_FACE.dilemmaStack` otherwise.
// A card placed beneath a mission whose card says so goes face down (#2863, Ferenginar Financial Hub's "When you place a
// card beneath this mission, place it face down", `beneathRulesOf`).
const entryFace = (state: TableState, location: MoveTarget): Face =>
  location === 'dilemmaStack' && state.attempt?.phase === 'choose'
    ? 'up'
    : isMissionPileLocation(location) &&
        location.pile === 'underMission' &&
        beneathRulesOf(state.missions[location.missionIndex]?.mission?.card).faceDown
      ? 'down'
      : faceForLocation(location);

const faceForLocation = (location: MoveTarget): Face => {
  if (isShipRowLocation(location)) return SHIP_ROW_FACE;
  if (isCrewLocation(location)) return CREW_FACE;
  if (isMissionPileLocation(location)) return MISSION_PILE_FACE[location.pile];
  if (isPlacedOnLocation(location)) return ON_FACE;
  if (location === 'resolving') return RESOLVING_FACE;
  return ZONE_FACE[location];
};

// A stable key per location, used to tell whether a move's source and destination are the same
// place (which keeps the card's current face instead of taking on the destination's).
const locationKey = (location: MoveTarget): string => {
  if (isShipRowLocation(location)) return `shipRow-${location.missionIndex}`;
  if (isCrewLocation(location)) return `crew-${location.shipId}`;
  if (isMissionPileLocation(location)) return `missionPile-${location.missionIndex}-${location.pile}`;
  if (isPlacedOnLocation(location)) return `on-${location.targetId}`;
  return location;
};

const sameLocation = (a: MoveTarget, b: MoveTarget): boolean => locationKey(a) === locationKey(b);

// The zones off the table (#903): a card in one of them is never stopped, so a move into one
// clears `stopped`. Every other location, the dilemma stack included, is on the table. The bot's
// brig (#1580) and the bot's commanded cards (#2450) are off the player's table too.
const OFF_TABLE_ZONES: ReadonlySet<MoveTarget> = new Set<Zone>([
  'discard',
  'hand',
  'dilemmaHand',
  'drawDeck',
  'dilemmaPile',
  'botBrig',
  'botCommanded',
]);

const isOffTable = (location: MoveTarget): boolean => typeof location === 'string' && OFF_TABLE_ZONES.has(location);

// The places whose cards are not in play (#1943), as `inPlay` of `src/lib/tableView.ts` counts them: the
// off-table zones, the brig, the dilemma stack, the resolving zone and the cards under a mission. A card placed
// on a core card from one of them is `notInPlay`.
const isOutsidePlay = (location: MoveTarget): boolean =>
  isOffTable(location) ||
  location === 'brig' ||
  location === 'dilemmaStack' ||
  location === 'resolving' ||
  (isMissionPileLocation(location) && location.pile === 'underMission');

// The `notInPlay` of a card after a move (#1943): only a card on a core card carries it. One placed there from
// outside play gains it, and one that moves there from on a card keeps what it had.
const notInPlayAfter = (state: TableState, from: MoveTarget, to: MoveTarget, card: CardInstance): boolean => {
  if (!isPlacedOnLocation(to) || !state.core.some((c) => c.id === to.targetId)) return false;
  return isPlacedOnLocation(from) ? !!card.notInPlay : isOutsidePlay(from);
};

// Clears `stopped` on a card that leaves the table, and leaves any other card untouched.
const unstopFor = (location: MoveTarget, c: CardInstance): CardInstance =>
  c.stopped && isOffTable(location) ? { ...c, stopped: undefined } : c;

// The cards in the order of a shuffle's ids (#1401). The page chose the order from a table that can
// be one render old, so an id that is not among the cards is ignored, and a card the order does not
// name keeps its place relative to the others, after the named cards. No card is lost or repeated.
export const inShuffleOrder = (cards: CardInstance[], order: readonly string[] = []): CardInstance[] => {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const named: CardInstance[] = [];
  for (const id of order) {
    const card = byId.get(id);
    if (!card) continue;
    named.push(card);
    byId.delete(id);
  }
  return [...named, ...cards.filter((c) => byId.has(c.id))];
};

// A shuffle of the dilemma pile turns its face-up dilemmas face down again (#987).
const facedDownDilemmaPile = (cards: CardInstance[]): CardInstance[] =>
  cards.map((c) => (c.face === ZONE_FACE.dilemmaPile ? c : { ...c, face: ZONE_FACE.dilemmaPile }));

export const shuffledDilemmaPile = (cards: CardInstance[]): CardInstance[] => facedDownDilemmaPile(shuffleArray(cards));

// A random order of the cards' ids, for the `order` of a shuffle. The page calls it, never the reducer.
export const shuffledIds = (cards: CardInstance[]): string[] => shuffleArray(cards).map((c) => c.id);

// The top-card rule of #1283, shared by `drawReshuffles` and `drawFromDilemmaPile`.
const topFaceUp = (pile: CardInstance[]): boolean => pile[0]?.face === 'up';

// A draw that reaches a face-up dilemma on top of the dilemma pile shuffles the whole pile first
// (#1283): "any time a player reaches a face up card in his or her dilemma pile, that player
// shuffles the entire pile". Only the top card decides, and the draw deck never shuffles.
export const drawReshuffles = (state: TableState, action: Extract<TableAction, { type: 'drawCard' }>): boolean =>
  action.from === 'dilemmaPile' && topFaceUp(state.dilemmaPile);

// Up to `count` draws from the dilemma pile (#1298), for the bot's draw: the cards drawn, in draw
// order, and the pile after. Before each draw, a face-up top card shuffles the pile as `drawCard`
// does, so a card returned face up to the bottom shuffles the pile when a later draw reaches it. It
// stops when the pile is empty. It is random through `shuffleArray`, so the page calls it, never the
// reducer. The drawn cards keep the face they had in the pile.
export function drawFromDilemmaPile(pile: CardInstance[], count: number): { drawn: CardInstance[]; pile: CardInstance[] } {
  const drawn: CardInstance[] = [];
  let rest = pile;
  while (drawn.length < count && rest.length > 0) {
    if (topFaceUp(rest)) rest = shuffledDilemmaPile(rest);
    drawn.push(rest[0]);
    rest = rest.slice(1);
  }
  return { drawn, pile: rest };
}

// The attempting cards of an attempt at `missionIndex` (#1298), as an attempt names them: the away
// team at a planet mission, with no `shipId`, or the crew of the ship `shipId` on that mission's ship
// row at a space mission. Null when the mission is not of that type or the ship is not there. The bot
// reads the attempt's personnel from these. `attempt.ts` re-exports it.
export function attemptingCards(table: TableState, missionIndex: number, shipId?: string): CardInstance[] | null {
  const slot = table.missions[missionIndex];
  if (shipId === undefined) return slot?.mission?.card?.missiontype === 'p' ? slot.awayTeam : null;
  if (slot?.mission?.card?.missiontype !== 's') return null;
  const ship = slot.ships.find((s) => s.id === shipId);
  return ship ? (ship.crew ?? []) : null;
}

// The reveal snapshot of `dilemmaId` from the table as it stands (#1587): the attempting personnel,
// in row order, with their stopped flags. The reducer, the restore and the page build it here.
export function revealSnapshotOf(table: TableState, dilemmaId: string): RevealSnapshot {
  const { attempt } = table;
  const row = attempt ? (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []) : [];
  return {
    dilemmaId,
    personnel: row.filter((c) => c.card?.type === 'personnel').map((c) => ({ id: c.id, stopped: !!c.stopped })),
    ...(attempt?.modifiers ? { modifiers: attempt.modifiers } : {}),
  };
}

// The face-up top card of the stack of a bot game's attempt in `'face'`, which a reveal snapshot
// belongs to (#1587), or undefined.
export function revealedTopCard(table: TableState): CardInstance | undefined {
  return table.attempt?.botDraw !== undefined ? faceUpTopOf(table) : undefined;
}

// Drops every timed change keyed to a dilemma that is no longer the one being faced (#1956), and `timed` with it when
// it empties. It runs after every table action, so the undo snapshot, the table from before, brings the change back,
// and a change once dropped stays dropped when its card returns to the top.
export function pruneDilemmaTimed(table: TableState): TableState {
  const timed = table.attempt?.timed;
  if (!timed?.some((t) => t.untilDilemma !== undefined)) return table;
  const faced = facedDilemmaOf(table)?.id;
  const kept = timed.filter((t) => t.untilDilemma === undefined || t.untilDilemma === faced);
  if (kept.length === timed.length) return table;
  const attempt = { ...table.attempt! };
  if (kept.length) attempt.timed = kept;
  else delete attempt.timed;
  return { ...table, attempt };
}

// Whether a `resolveDilemma` for `dilemmaId` applies: the snapshot names it, it is the face-up top
// card, and it is not resolved yet.
export function resolvableSnapshot(table: TableState, dilemmaId: string): boolean {
  const snapshot = table.attempt?.revealSnapshot;
  return revealedTopCard(table)?.id === dilemmaId && snapshot?.dilemmaId === dilemmaId && !snapshot.resolved;
}

// The player cards that change the kept roll of a bot game's revealed top card (#1847), trigger rows since #1905
// (their definitions in `src/lib/cards/60s.ts`, their helpers in `src/lib/triggers/events/dilemmaRevealed.ts`), found by the
// step their row takes, `selectAgain` or `replacePick`, never by a title (#2105).

const titled = (card: CardInstance, title: string) => !!card.card?.originalName && cardTitleOf(card.card.originalName) === title;

// The unresolved reveal snapshot of the face-up top card with a non-empty roll, or undefined.
function rolledSnapshotOf(table: TableState): RevealSnapshot | undefined {
  const snapshot = table.attempt?.revealSnapshot;
  const top = revealedTopCard(table);
  if (!top || !snapshot || snapshot.dilemmaId !== top.id || snapshot.resolved || !snapshot.picks?.some((p) => p.length)) return undefined;
  return snapshot;
}

// The standing reveal (#1905): the `dilemmaRevealed` event of the unresolved top card with a kept roll, as
// `gameEventsOf` reads it at the flip, for as long as the card stays unresolved; null with none.
function standingRevealOf(table: TableState): GameEventOf<'dilemmaRevealed'> | null {
  const snapshot = rolledSnapshotOf(table);
  const top = revealedTopCard(table);
  if (!snapshot || !top) return null;
  const name = top.card?.originalName ?? '';
  return {
    kind: 'dilemmaRevealed',
    dilemma: { id: top.id, name },
    dilemmaType: String(top.card?.dilemmatype ?? '').toLowerCase(),
    picks: snapshot.picks!,
  };
}

// The cards in their trigger rows' source places (the core, the hand, or the table's away teams and crews, #2917) whose
// `dilemmaRevealed` row takes `step` and fires on the standing reveal (#1905), each with its step and its context: the
// revealed card's buttons read their rows this way. Let's Try That Again and Dessert Disaster interrupt the roll, so
// they are offered before the dilemma's first action only (#2070): once a Resolve applied an action, the roll stands,
// and the reducer cases refuse them too.
function revealTriggerSourcesOf(
  table: TableState,
  kind: 'selectAgain' | 'replacePick',
): { source: CardInstance; step: RevealedCardInstruction; event: GameEventOf<'dilemmaRevealed'>; context: TriggerContext }[] {
  if (
    table.attempt?.revealSnapshot?.applied?.length ||
    table.attempt?.revealSnapshot?.preventedActions?.length ||
    table.attempt?.revealSnapshot?.preventedBy ||
    table.attempt?.revealSnapshot?.chosen
  )
    return [];
  const event = standingRevealOf(table);
  if (!event) return [];
  const view = tableViewOf(table);
  const onTable = table.missions.flatMap((slot) => [...slot.awayTeam, ...slot.ships.flatMap((ship) => ship.crew ?? [])]);
  return triggerRowsFor('dilemmaRevealed').flatMap((row) => {
    const step = row.steps.find((s): s is RevealedCardInstruction => s.kind === kind);
    if (!step) return [];
    const place = row.source === 'core' ? table.core : row.source === 'hand' ? table.hand : row.source === 'table' ? onTable : [];
    const copies = place.filter((source) => titled(source, row.title));
    // One copy of a card of the core or the hand is enough: a second Dessert Disaster offers the same swaps.
    return (row.source === 'table' ? copies : copies.slice(0, 1))
      .filter((source) => {
        // The row's condition (#2611): Change of Heart's play requirement, three [Rom] personnel.
        if (row.condition && !row.condition.holds(view, { missionIndex: table.attempt?.missionIndex, id: source.id })) return false;
        const where = row.event.where as ((e: GameEventOf<'dilemmaRevealed'>, c: TriggerContext) => boolean) | undefined;
        return !where || where(event, { view, source: viewCardOf(source) });
      })
      .map((source) => ({ source, step, event, context: { view, source: viewCardOf(source) } }));
  });
}

// The copy of Let's Try That Again in the core that can select again (#1847), or undefined: its trigger row's
// filter (#1905) holds for the revealed top card, whose own kind is planet (`dilemmatype` `p`, never a dual
// dilemma), and whose roll is kept.
export function selectAgainEventOf(table: TableState): CardInstance | undefined {
  return revealTriggerSourcesOf(table, 'selectAgain')[0]?.source;
}

// The swaps the `replacePick` rows offer (#1847, #2917), one for each source card whose row the revealed top card
// fires: Dessert Disaster in the hand, Weyoun "Defective" Clone or Jack Crusher on the table. Each holds the picked
// personnel its step may replace and the replacements present with them (`replacePickOf`), by id, in the attempting row.
export function replacePickOptionsOf(table: TableState): { cardId: string; from: string[]; to: string[] }[] {
  const { attempt } = table;
  if (!attempt) return [];
  const row = new Set((attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []).map((c) => c.id));
  return revealTriggerSourcesOf(table, 'replacePick').flatMap(({ source, step, event, context }) => {
    const swap = replacePickOf(step, event, context);
    const from = swap?.from.filter((id) => row.has(id)) ?? [];
    const to = swap?.to.filter((id) => row.has(id)) ?? [];
    return from.length && to.length ? [{ cardId: source.id, from, to }] : [];
  });
}

// The offer of the revealed top card's own reveal (#3309, the model's `revealOffer`): Kobayashi Maru Scenario's "you may
// destroy any number of events in your core". It stands while the card is the face-up top card with an unanswered,
// unresolved snapshot on which nothing applied yet, and the core holds an event; the Resolve waits on it. Undefined with
// none. Read by the model's field, never by a title.
export function revealOfferOf(table: TableState): { dilemmaId: string; events: CardInstance[] } | undefined {
  const top = revealedTopCard(table);
  const snapshot = table.attempt?.revealSnapshot;
  if (!top || !snapshot || snapshot.dilemmaId !== top.id || snapshot.resolved || snapshot.revealOfferTaken) return undefined;
  if (snapshot.applied?.length || snapshot.preventedActions?.length || snapshot.preventedBy || snapshot.chosen) return undefined;
  if (modelOf(String(top.card?.originalName ?? ''))?.revealOffer !== 'destroyCoreEvents') return undefined;
  const events = table.core.filter((c) => c.card?.type === 'event');
  return events.length ? { dilemmaId: top.id, events } : undefined;
}

const RESOLVE_MOVES: Record<Exclude<ResolveOp, 'stop' | 'join' | 'aboard' | 'joinFromShip'>, Zone> = {
  kill: 'discard',
  remove: 'discard',
  brig: 'botBrig',
  takeCommand: 'botCommanded',
  holdInCore: 'core',
  returnToHand: 'hand',
  topOfDeck: 'drawDeck',
};

// One op of a `resolveDilemma` on one card (#1587), or the same state when the card is no longer in
// the attempting row, or is already stopped for a `stop`.
export function applyResolveChange(state: TableState, op: ResolveOp, id: string, ship?: string): TableState {
  const { attempt } = state;
  if (op === 'join') return joinAttemptOf(state, id);
  if (op === 'joinFromShip') return joinFromShipOf(state, id);
  const card = attempt && attemptingCards(state, attempt.missionIndex, attempt.shipId)?.find((c) => c.id === id);
  if (!card) return state;
  // Aboard the ship of the exchange (#3310), as it was: an unstopped personnel removed from an attempt is not stopped.
  if (op === 'aboard') {
    const found = ship ? findInstanceAnywhere(state, ship) : undefined;
    if (!found || typeof found.zone === 'string' || found.zone.zone !== 'shipRow' || found.zone.missionIndex !== attempt!.missionIndex)
      return state;
    return tableReducer(state, { type: 'move', id, to: { zone: 'crew', shipId: ship! } });
  }
  if (op === 'stop') return card.stopped ? state : tableReducer(state, { type: 'setStopped', ids: [id], stopped: true });
  // A Resolve plays the bot's pile, so the cause of its take of command is the bot's.
  if (op === 'takeCommand') return takeCommandOf(state, id, 'bot');
  const moved = tableReducer(state, {
    type: 'move',
    id,
    to: RESOLVE_MOVES[op],
    ...(op === 'topOfDeck' ? { position: 'top' as const } : {}),
  });
  return op === 'remove' ? tableReducer(moved, { type: 'setRemovedFromGame', ids: [id], removedFromGame: true }) : moved;
}

/**
 * A `join` of a Resolve (#3189, Inequitable Exchange's "Take a personnel you own from an opponent's brig (he or she joins
 * this mission attempt)"): the player's card `id` leaves the bot's brig for the attempting group, aboard the attempting
 * ship at a space attempt, in the away team at the mission otherwise, unstopped. The same state for a card that is not
 * the player's in the bot's brig, or with no attempt.
 */
function joinAttemptOf(state: TableState, id: string): TableState {
  const { attempt } = state;
  const card = state.botBrig.find((c) => c.id === id);
  if (!attempt || !card || ownerOf(card) !== 'player') return state;
  const to: MoveTarget = attempt.shipId
    ? { zone: 'crew', shipId: attempt.shipId }
    : { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'awayTeam' };
  const moved = tableReducer(state, { type: 'move', id, to });
  return card.stopped ? tableReducer(moved, { type: 'setStopped', ids: [id], stopped: false }) : moved;
}

/**
 * A `joinFromShip` of a Resolve (#3310, Alice in Wonderland's exchange): the player's personnel `id` leaves the crew of a
 * ship at the attempted mission for the away team, unstopped as it was: "The new personnel joins the mission attempt in
 * progress" (Rulebook v4, Glossary › exchange). The same state for a card in no crew at that mission, or at a space
 * attempt, whose group is a crew itself.
 */
function joinFromShipOf(state: TableState, id: string): TableState {
  const { attempt } = state;
  if (!attempt || attempt.shipId) return state;
  const inCrew = state.missions[attempt.missionIndex]?.ships.some((s) => (s.crew ?? []).some((c) => c.id === id));
  if (!inCrew) return state;
  return tableReducer(state, { type: 'move', id, to: { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'awayTeam' } });
}

/**
 * The bot's take of command of the card `id` in play (#2450, #2448), by a cause that `causeOwner` owns: a move to the
 * bot's commanded cards, then `commander: 'bot'`. The same state for a card not in play, one the player does not
 * command, or one whose definition refuses the cause (`mayLoseCommandTo`, They're Still Coming Through!'s "Cards you own
 * cannot make you lose command of this event").
 */
export function takeCommandOf(state: TableState, id: string, causeOwner: Side): TableState {
  const card = inPlayCards(state).find((c) => c.id === id);
  if (!card || commanderInPlayOf(card) !== 'player' || !mayLoseCommandTo(card, causeOwner)) return state;
  return withBotCommand(tableReducer(state, { type: 'move', id, to: 'botCommanded' }), id);
}

// The take of command (#2450): the card the move put in the bot's commanded cards gets `commander: 'bot'`. Its owner
// does not change: "You remain the owner of a card for the entire game, even if an opponent takes command of that
// card" (Play and Draw Cards › Important Game Terms, p. 9).
function withBotCommand(state: TableState, id: string): TableState {
  if (!state.botCommanded.some((c) => c.id === id)) return state;
  return { ...state, botCommanded: state.botCommanded.map((c) => (c.id === id ? { ...c, commander: 'bot' as const } : c)) };
}

// Every table action, then the end of the changes keyed to a dilemma it stopped facing (#1956).
// The bot's draw and stack (#1299), on the attempt `started` began, in the choice with nothing drawn: `botAttempt`
// after its start, and `botDrawDilemmas` (#2151). `started` itself when a drawn id is not in the pile, or a redraw
// lacks its row.
function botDrawInto(
  started: TableState,
  action: { pile: CardInstance[]; drawn: string[]; stack: string[]; redrawn?: string[] },
): TableState {
  const { pile, drawn, stack, redrawn } = action;
  const drawnCards = drawn.map((id) => started.dilemmaPile.find((c) => c.id === id));
  if (drawnCards.some((c) => !c) || pile.length + drawn.length !== started.dilemmaPile.length) return started;
  if (redrawn) {
    if (!botPileHasTrigger(started.botPile, 'dilemmasDrawn')) return started;
    if (!redrawn.every((id) => started.dilemmaPile.some((c) => c.id === id))) return started;
  }
  // The drawn cards enter the dilemma hand as the choice-phase draw puts them, counted, then the
  // bot's stack moves in, and the switch to `'face'` turns it face down and returns the rest.
  const withHand: TableState = {
    ...started,
    dilemmaPile: pile,
    dilemmaHand: [...started.dilemmaHand, ...drawnCards.map((c) => ({ ...c!, face: entryFace(started, 'dilemmaHand') }))],
    attempt: { ...started.attempt!, drawn: drawn.length },
  };
  const stacked = stack.reduce<TableState>((s, id) => tableReducer(s, { type: 'move', id, to: 'dilemmaStack' }), withHand);
  const faced = tableReducer(stacked, { type: 'setAttemptPhase', phase: 'face' });
  const attempt: Attempt = {
    ...faced.attempt!,
    botStack: [...stack],
    botRevealed: [],
  };
  return {
    ...faced,
    attempt: stack.length ? attempt : { ...attempt, botChoseNone: true },
  };
}

export function tableReducer(state: TableState, action: TableAction): TableState {
  return pruneOutOfPlay(pruneDilemmaTimed(reduceTable(state, action)));
}

// The zones outside play where a card can hold a kept affiliation (#2025) or a commander (#2449), as `isOutsidePlay`
// defines them. The brig is one: "You do not command a personnel in your brig" (Other Important Rules › Brig and
// Captives, p. 14). The bot's commanded cards (#2450) are outside the player's play too, but the sweep clears only
// the kept affiliation there and keeps `commander`: the bot commands them, and a sweep that cleared it would undo
// the take in the same action. A card that leaves that zone for another of these loses its commander.
const OUT_OF_PLAY_ZONES = ['drawDeck', 'hand', 'discard', 'brig', 'dilemmaPile', 'dilemmaHand', 'dilemmaStack', 'botBrig'] as const;
const withoutKept = (c: CardInstance): CardInstance => {
  if (!c.keptAffiliation) return c;
  const { keptAffiliation: _kept, ...rest } = c;
  return rest;
};
const withoutPlayState = (c: CardInstance): CardInstance => {
  if (!c.keptAffiliation && !c.commander) return c;
  const { keptAffiliation: _kept, commander: _commander, ...rest } = c;
  return rest;
};
const anyPlayState = (cards: readonly CardInstance[]): boolean => cards.some((c) => c.keptAffiliation || c.commander);

// Ends a kept affiliation (#2025) and a taken command (#2449) on a card that left play, whichever action moved it, a
// move, a kill, a resolve op or a cost step: "becomes subject to any applicable conditional effects" is what a card
// that enters play does (Glossary › playing a card, step 7, p. 18), so a card that comes back into play carries no
// earlier effect. The rulebook does not say more, so leaving play ends it. Nobody commands a card outside play (p. 9),
// so one that comes back is its owner's again. The owner stays. A table with nothing to clear comes back as it was.
export function pruneOutOfPlay(table: TableState): TableState {
  let next = table;
  for (const zone of OUT_OF_PLAY_ZONES) {
    const cards = next[zone] ?? [];
    if (anyPlayState(cards)) next = { ...next, [zone]: cards.map(withoutPlayState) };
  }
  const commanded = next.botCommanded ?? [];
  if (commanded.some((c) => c.keptAffiliation)) next = { ...next, botCommanded: commanded.map(withoutKept) };
  if (next.resolving.some((c) => c.keptAffiliation || c.commander))
    next = { ...next, resolving: next.resolving.map((c) => (c.keptAffiliation || c.commander ? withoutPlayState(c) : c)) };
  if (next.missions.some((slot) => anyPlayState(slot.underMission))) {
    next = {
      ...next,
      missions: next.missions.map((slot) =>
        anyPlayState(slot.underMission) ? { ...slot, underMission: slot.underMission.map(withoutPlayState) } : slot,
      ),
    };
  }
  return next;
}

function reduceTable(state: TableState, action: TableAction): TableState {
  switch (action.type) {
    case 'drawCard': {
      if (action.held) return state.heldDraw || action.from !== 'drawDeck' || !state.drawDeck.length ? state : { ...state, heldDraw: true };
      const source = drawReshuffles(state, action)
        ? facedDownDilemmaPile(inShuffleOrder(state.dilemmaPile, action.order))
        : state[action.from];
      if (source.length === 0) return state;
      const [top, ...rest] = source;
      const { heldDraw: _completed, ...unheld } = state;
      return {
        ...(action.from === 'drawDeck' && action.to === 'hand' ? unheld : state),
        [action.from]: rest,
        [action.to]: [...state[action.to], { ...top, face: entryFace(state, action.to) }],
        ...(action.counted && state.attempt ? { attempt: { ...state.attempt, drawn: state.attempt.drawn + 1 } } : {}),
      };
    }

    case 'move': {
      const from =
        findZone(state, action.id) ??
        findShipRow(state, action.id) ??
        findCrewLocation(state, action.id) ??
        findMissionPileLocation(state, action.id) ??
        findOnLocation(state, action.id);
      if (!from) return state;
      // A card goes only on a card that can take one (#809). A move onto a card that cannot, such
      // as a card already placed on another card, is refused rather than redirected, and so is a
      // move of a card onto itself.
      if (isPlacedOnLocation(action.to) && (action.to.targetId === action.id || !findPlacedOnTarget(state, action.to.targetId))) {
        return state;
      }
      // A ship dropped back on the ship row it already occupies (#601) is a genuine no-op: unlike
      // a same-zone move in the flat zones (hand/drawDeck/discard), which already reorders the moved
      // card to the end, a ship row has no concept of order the player can see, so nothing about
      // the ship row should change, not even its internal array order or the state reference.
      if (isShipRowLocation(from) && sameLocation(from, action.to)) return state;
      const card = cardsAt(state, from).find((c) => c.id === action.id)!;
      // Only a dilemma goes into the dilemma stack (#1369).
      if (action.to === 'dilemmaStack' && card.card.type !== 'dilemma') return state;
      // A move into the resolving zone (#1727) waits until it is empty: only a response puts a card on top (#2592).
      if (action.to === 'resolving' && state.resolving.length) return state;
      // A move within the same zone (or the same mission's ship row, or the same ship's crew)
      // keeps the card's current face; a move to a different location takes on that location's
      // face.
      const toSameLocation = sameLocation(from, action.to);
      // A dilemma that goes to the bottom of the dilemma pile stays face up until a shuffle
      // (#987), and one that goes to the top is face down, even when it was already in the pile.
      const face =
        action.to === 'dilemmaPile'
          ? action.position === 'top'
            ? ZONE_FACE.dilemmaPile
            : 'up'
          : toSameLocation
            ? card.face
            : entryFace(state, action.to);
      const withoutCard = cardsAt(state, from).filter((c) => c.id !== action.id);
      const afterRemoval = withCardsAt(state, from, withoutCard);

      // A ship moving out of a ship row into anywhere but another ship row releases its crew
      // into that destination too: each crew member becomes its own independent card there,
      // taking the destination's face, and the ship's own `crew` field clears. A ship moving
      // between two ship rows (#601) keeps its crew attached unchanged instead.
      // A ship placed on a core card (#2738) keeps its crew too: "place your staffed ship that has a Cloaking Device on
      // this event … The ship and the personnel aboard it remain under your command" (Glossary › play and place, p. 18).
      const onCoreCard = isPlacedOnLocation(action.to) && state.core.some((c) => c.id === (action.to as PlacedOnLocation).targetId);
      // From there it releases its crew as from a ship row.
      const releasesCrew = !toSameLocation && !isShipRowLocation(action.to) && !onCoreCard && !!card.crew?.length;
      // The `placedOn` cards (#809) do not travel with the card they sit on. Any move of that card
      // sends them to the discard pile, whatever the destination, and a move to the discard pile is
      // the plain case of the same rule. Two moves keep the stack:
      // - A drop back in the same location is not a move: the flat zones treat a same-zone drop as
      //   a reorder, and losing the stack to a reorder would surprise the player.
      // - A ship that moves between two ship rows (#872) keeps its stack, the same way it keeps its
      //   crew: the ship stays in play and only changes mission. A ship that leaves the ship rows,
      //   and any card that moves between two other locations, still discards its stack.
      const movesBetweenShipRows = isShipRowLocation(from) && isShipRowLocation(action.to);
      const discardsOn = !toSameLocation && !movesBetweenShipRows && !!card.placedOn?.length;
      const movedCard = {
        ...unstopFor(action.to, card),
        face,
        ...(releasesCrew ? { crew: undefined } : {}),
        ...(discardsOn ? { placedOn: undefined } : {}),
        // Only a mission card in its slot shows its back face (#765).
        ...(card.flipped ? { flipped: undefined } : {}),
        // A card that leaves the discard pile is back in the game (#1564).
        ...(card.removedFromGame && !toSameLocation ? { removedFromGame: undefined } : {}),
        // A card that moves names its card again (#1789), but a name of its turn stays while it stays in play (#2141), and
        // a name of its time in play (#2954).
        ...(card.named && !toSameLocation && ((card.namedTurn === undefined && !card.namedInPlay) || isOutsidePlay(action.to))
          ? { named: undefined, namedTurn: undefined, namedInPlay: undefined }
          : {}),
        ...(notInPlayAfter(state, from, action.to, card) ? { notInPlay: true } : card.notInPlay ? { notInPlay: undefined } : {}),
        ...(action.becomes ? { keptAffiliation: action.becomes } : {}),
        // The turn it went onto a core card (#2738); a drop back where it was keeps the turn it had.
        ...(onCoreCard && !toSameLocation
          ? { placedTurn: state.turn }
          : !toSameLocation && card.placedTurn !== undefined
            ? { placedTurn: undefined }
            : {}),
      };
      const releasedCrew = releasesCrew ? card.crew!.map((c) => ({ ...unstopFor(action.to, c), face: entryFace(state, action.to) })) : [];
      const discardedOn = discardsOn
        ? // A ship on a core card holds its crew (#2738), which goes to the discard pile as cards of their own.
          card
            .placedOn!.flatMap((c) => [{ ...c, ...(c.crew ? { crew: undefined } : {}) }, ...(c.crew ?? [])])
            .map((c) => ({
              ...unstopFor('discard', c),
              face: ZONE_FACE.discard,
              ...(c.notInPlay ? { notInPlay: undefined } : {}),
              ...(c.placedTurn !== undefined ? { placedTurn: undefined } : {}),
            }))
        : [];

      const destination = toSameLocation ? withoutCard : cardsAt(afterRemoval, action.to);
      const movedCards = [movedCard, ...releasedCrew];
      const orderedDestination = action.position === 'top' ? [...movedCards, ...destination] : [...destination, ...movedCards];
      const placed = withCardsAt(afterRemoval, action.to, orderedDestination);
      const rangeCost = moveRangeCost(state, from, action.to, card);
      // The "once each turn" reductions the move used (#2957), recorded with the range it used.
      const onceUsed =
        rangeCost !== undefined && typeof from === 'object' && isShipRowLocation(action.to) && from.zone === 'shipRow'
          ? moveSpanOnceUsed(state.missions, from.missionIndex, action.to.missionIndex, card, state.core, state.spanOnce)
          : [];
      const moved =
        rangeCost === undefined
          ? placed
          : {
              ...placed,
              rangeUsed: { ...state.rangeUsed, [action.id]: (state.rangeUsed?.[action.id] ?? 0) + rangeCost },
              ...(onceUsed.length ? { spanOnce: [...(state.spanOnce ?? []), ...onceUsed] } : {}),
            };
      // The discarded stack is appended after the move, so a card that goes to the discard pile
      // itself lands there first and its cards follow it.
      const landed = discardedOn.length ? { ...moved, discard: [...moved.discard, ...discardedOn] } : moved;
      if (!action.usesHost) return landed;
      const host = findInstanceAnywhere(landed, action.usesHost)?.instance;
      if (!host) return landed;
      const used = {
        title: String(host.card?.originalName ?? ''),
        sourceId: host.id,
        targetId: host.id,
        changes: {},
        hostUsed: true as const,
      };
      return { ...landed, turnTimed: [...(landed.turnTimed ?? []), used] };
    }

    case 'selectAgain': {
      const event = selectAgainEventOf(state);
      if (!event || event.id !== action.eventId || !action.picks?.some((p) => p.length)) return state;
      const moved = tableReducer(state, { type: 'move', id: event.id, to: 'discard' });
      const attempt = moved.attempt!;
      return { ...moved, attempt: { ...attempt, revealSnapshot: { ...attempt.revealSnapshot!, picks: action.picks } } };
    }

    case 'destroyRevealEvents': {
      const offer = revealOfferOf(state);
      if (!offer || !action.ids.every((id) => offer.events.some((c) => c.id === id))) return state;
      const moved = [...new Set(action.ids)].reduce((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), state);
      const attempt = moved.attempt!;
      return { ...moved, attempt: { ...attempt, revealSnapshot: { ...attempt.revealSnapshot!, revealOfferTaken: true } } };
    }

    case 'replacePick': {
      const options = replacePickOptionsOf(state).find((o) => o.cardId === action.cardId);
      if (!options || !options.from.includes(action.from) || !options.to.includes(action.to)) return state;
      // An interrupt of the hand (Dessert Disaster) is played to the discard pile; a personnel of the table that
      // replaces the pick itself (#2917) stays where it is.
      const moved = state.hand.some((c) => c.id === action.cardId)
        ? tableReducer(state, { type: 'move', id: action.cardId, to: 'discard' })
        : state;
      const attempt = moved.attempt!;
      const snapshot = attempt.revealSnapshot!;
      const picks = snapshot.picks!.map((p) => p.map((id) => (id === action.from ? action.to : id)));
      return { ...moved, attempt: { ...attempt, revealSnapshot: { ...snapshot, picks } } };
    }

    case 'flip': {
      const found = findInstanceAnywhere(state, action.id);
      if (!found) return state;
      const { zone } = found;
      // A mission card in its slot turns over with `flipMission` instead (#765), so `flip` never
      // shows it face down.
      if (zone === 'missions') return state;
      if (typeof zone === 'object' && zone.zone === 'missionPile') {
        const { missionIndex, pile } = zone;
        const missions = state.missions.map((slot, i) =>
          i === missionIndex
            ? { ...slot, [pile]: slot[pile].map((c) => (c.id === action.id ? { ...c, face: flipFace(c.face) } : c)) }
            : slot,
        );
        return { ...state, missions };
      }
      // A ship on a ship row, and a crew card aboard a ship, are always face up (parent design,
      // issue #130) and have no Flip control (#599, #600), so flip only applies to the string
      // zones (drawDeck/hand/discard) and a mission's piles, handled above.
      if (typeof zone !== 'string') return state;
      const flipped = withCardsAt(
        state,
        zone,
        cardsAt(state, zone).map((c) => (c.id === action.id ? { ...c, face: flipFace(c.face) } : c)),
      );
      // A bot game's attempt records each card the table reveals in its stack in `'face'` (#1556).
      const { attempt } = state;
      if (
        zone === 'dilemmaStack' &&
        attempt?.phase === 'face' &&
        attempt.botDraw !== undefined &&
        found.instance.face === 'down' &&
        !attempt.botRevealed?.includes(action.id)
      ) {
        // The 3.g hooks' stops (#2185) land before the snapshot, so it holds those personnel stopped.
        const hooks = Array.isArray(action.hooks)
          ? action.hooks.filter((h) => typeof h?.by === 'string' && Array.isArray(h.ids) && h.ids.length)
          : [];
        const ids = hooks.flatMap((h) => h.ids);
        const hooked = ids.length ? tableReducer(flipped, { type: 'setStopped', ids, stopped: true }) : flipped;
        return {
          ...hooked,
          attempt: {
            ...attempt,
            botRevealed: [...(attempt.botRevealed ?? []), action.id],
            revealSnapshot: {
              ...revealSnapshotOf(ids.length ? hooked : state, action.id),
              ...(action.picks ? { picks: action.picks } : {}),
              ...(hooks.length ? { hooks: hooks.map((h) => ({ by: h.by, ids: [...h.ids] })) } : {}),
            },
          },
        };
      }
      return flipped;
    }

    case 'flipMission': {
      const idx = state.missions.findIndex((slot) => slot.mission?.id === action.id);
      if (idx === -1) return state;
      const mission = state.missions[idx].mission!;
      if (!mission.card?.backimagefile) return state;
      const turned = mission.flipped ? { ...mission, flipped: undefined } : { ...mission, flipped: true };
      const missions = state.missions.map((slot, i) => (i === idx ? { ...slot, mission: turned } : slot));
      return { ...state, missions };
    }

    case 'shuffle': {
      // `ShuffleLocation` ('core' | 'brig' | CrewLocation | MissionPileLocation) is a subset of
      // `MoveTarget`, so `cardsAt`/`withCardsAt` already read and write the right array for it.
      const cards = inShuffleOrder(cardsAt(state, action.location), action.order);
      return withCardsAt(state, action.location, action.location === 'dilemmaPile' ? facedDownDilemmaPile(cards) : cards);
    }

    case 'reorder': {
      const cards = state[action.zone];
      const fromIndex = cards.findIndex((c) => c.id === action.id);
      const toIndex = cards.findIndex((c) => c.id === action.overId);
      if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return state;
      return { ...state, [action.zone]: arrayMove(cards, fromIndex, toIndex) };
    }

    case 'setStopped':
    case 'setRemovedFromGame':
    case 'setNamed':
    case 'setKeptAffiliation': {
      // Each id applies to whatever state the previous id's update left behind, so multiple ids
      // in different zones (say, one card in the core and another in a mission's away team)
      // all update correctly off one action.
      const ids = action.type === 'setNamed' || action.type === 'setKeptAffiliation' ? [action.id] : action.ids;
      return ids.reduce((currentState, id) => {
        const found = findInstanceAnywhere(currentState, id);
        if (!found) return currentState;
        if (
          action.type === 'setNamed' &&
          (found.instance.named ?? '') === (action.named ?? '') &&
          found.instance.namedTurn === action.namedTurn &&
          found.instance.namedInPlay === (action.named ? action.namedInPlay : undefined)
        )
          return currentState;
        if (action.type === 'setKeptAffiliation' && (found.instance.keptAffiliation ?? '') === (action.affiliation ?? ''))
          return currentState;
        const { zone, instance } = found;
        const updated =
          action.type === 'setStopped'
            ? { ...instance, stopped: action.stopped }
            : action.type === 'setNamed'
              ? {
                  ...instance,
                  named: action.named || undefined,
                  namedTurn: action.named ? action.namedTurn : undefined,
                  namedInPlay: action.named ? action.namedInPlay : undefined,
                }
              : action.type === 'setKeptAffiliation'
                ? action.affiliation
                  ? { ...instance, keptAffiliation: action.affiliation }
                  : withoutKept(instance)
                : { ...instance, removedFromGame: action.removedFromGame || undefined };
        if (zone === 'missions') {
          const idx = currentState.missions.findIndex((slot) => slot.mission?.id === id);
          const missions = currentState.missions.map((slot, i) => (i === idx ? { ...slot, mission: updated } : slot));
          return { ...currentState, missions };
        }
        // Every other zone `findInstanceAnywhere` reports (the flat zones, a ship row, a ship's
        // crew, a mission pile) is a `MoveTarget`, so `cardsAt`/`withCardsAt` read and write it
        // the same way `move` does.
        const cards = cardsAt(currentState, zone);
        return withCardsAt(
          currentState,
          zone,
          cards.map((c) => (c.id === id ? updated : c)),
        );
      }, state);
    }

    case 'setMissionCompleted': {
      const slot = state.missions[action.missionIndex];
      if (!slot?.mission) return state;
      const missions = state.missions.map((s, i) => (i === action.missionIndex ? { ...s, completed: action.completed } : s));
      const others = (state.completions ?? []).filter((i) => i !== action.missionIndex);
      const completions = action.completed ? [...others, action.missionIndex] : others;
      const { completions: _old, ...rest } = state;
      return { ...rest, missions, ...(completions.length ? { completions } : {}) };
    }

    case 'nextTurn': {
      // The turn waits while a card resolves (#1727).
      if (state.resolving.length) return state;
      // Unstops one card, leaving an already-unstopped card untouched (and so `===` to the old
      // one, same as every other zone-wide update here).
      const unstopOne = (c: CardInstance): CardInstance => (c.stopped ? { ...c, stopped: false } : c);
      // The cards placed on a card (#873) are in play too, so they unstop with it. `placedOn` is
      // one level deep, so one more step reaches every placed card, and one more the crew of a ship on a core card (#2738).
      const unstopPlaced = (c: CardInstance): CardInstance =>
        c.crew?.some((p) => p.stopped) ? { ...unstopOne(c), crew: c.crew.map(unstopOne) } : unstopOne(c);
      const unstopCard = (c: CardInstance): CardInstance => {
        const unstopped = unstopOne(c);
        return c.placedOn?.some((p) => p.stopped || p.crew?.some((q) => q.stopped))
          ? { ...unstopped, placedOn: c.placedOn.map(unstopPlaced) }
          : unstopped;
      };
      // Unstops every card in one of the flat zones/piles.
      const unstopCards = (cards: CardInstance[]): CardInstance[] => cards.map(unstopCard);
      // A ship's crew unstops alongside the ship itself; a ship on a ship row can carry the flag
      // too (`stopped` is generic on `CardInstance`, not personnel-only), so both are cleared.
      const unstopShips = (ships: CardInstance[]): CardInstance[] =>
        ships.map((ship) => {
          const unstoppedShip = unstopCard(ship);
          return ship.crew ? { ...unstoppedShip, crew: unstopCards(ship.crew) } : unstoppedShip;
        });
      const missions = state.missions.map((slot) => ({
        ...slot,
        mission: slot.mission && unstopCard(slot.mission),
        ships: unstopShips(slot.ships),
        awayTeam: unstopCards(slot.awayTeam),
        underMission: unstopCards(slot.underMission),
      }));
      const nextTurn: TableState = {
        ...state,
        turn: state.turn + 1,
        segment: 'playAndDraw',
        drawDeck: unstopCards(state.drawDeck),
        hand: unstopCards(state.hand),
        discard: unstopCards(state.discard),
        core: unstopCards(state.core),
        brig: unstopCards(state.brig),
        dilemmaPile: unstopCards(state.dilemmaPile),
        dilemmaHand: unstopCards(state.dilemmaHand),
        dilemmaStack: unstopCards(state.dilemmaStack),
        missions,
      };
      // Every ship has its full range again (#1634).
      delete nextTurn.rangeUsed;
      // And every "once each turn" span reduction may apply again (#2957).
      delete nextTurn.spanOnce;
      // A change "until the end of the turn" ends with it (#2398).
      delete nextTurn.turnTimed;
      // So does an addition to the total of a combat that never ended (#2655).
      delete nextTurn.combatTotals;
      // So does a hand limit of the turn (#2640).
      delete nextTurn.handLimit;
      // The first turn is over, so its opening hand is no longer offered (#1736).
      delete nextTurn.openingHand;
      return nextTurn;
    }

    case 'drawOpeningHand': {
      if (state.drawDeck.length === 0) return state;
      const drawn = state.drawDeck.slice(0, OPENING_HAND);
      const next: TableState = {
        ...state,
        drawDeck: state.drawDeck.slice(drawn.length),
        hand: [...state.hand, ...drawn.map((c) => ({ ...c, face: entryFace(state, 'hand') }))],
      };
      delete next.openingHand;
      return next;
    }

    case 'advanceSegment': {
      if (state.resolving.length) return state;
      const next = nextSegmentOf(state, action.endOfTurn === true);
      return next === 'nextTurn' ? tableReducer(state, { type: 'nextTurn' }) : { ...state, segment: next };
    }

    case 'adjustScore': {
      const score = Math.min(SCORE_MAX, Math.max(SCORE_MIN, state.score + action.delta));
      return { ...state, score };
    }

    case 'startAttempt': {
      if (state.attempt || !state.missions[action.missionIndex]?.mission) return state;
      if (action.removedDilemmas?.length) {
        if (state.opponent !== 'bot') return tableReducer(state, { ...action, removedDilemmas: undefined });
        const ids = action.removedDilemmas;
        if (!ids.every((id) => state.core.some((c) => c.id === id && c.card?.type === 'dilemma'))) return state;
        // Removed from the game (#3191): to the discard pile, flagged, as `removeFromGame` (`game/removeFromGame.ts`) does.
        const removed = ids.reduce((s, id) => tableReducer(s, { type: 'move', id, to: 'discard' }), state);
        const flagged = tableReducer(removed, { type: 'setRemovedFromGame', ids: [...ids], removedFromGame: true });
        const started = tableReducer(flagged, { ...action, removedDilemmas: undefined });
        return started === flagged ? state : started;
      }
      const { missionIndex, shipId, personnel, subtract, botDraw, botSpend } = action;
      const n = drawSpend(personnel, subtract);
      // A free draw as the attempt begins (#1759), as `drawOpeningHand` draws: it leaves `openingHand` alone.
      const drawnCards = state.drawDeck.slice(0, Math.max(0, action.drawCards ?? 0));
      const rest = state.drawDeck.slice(drawnCards.length);
      // A download (#1828), then the shuffle in the page's order; a card no longer there downloads nothing.
      const downloaded = action.downloadId ? rest.find((c) => c.id === action.downloadId) : undefined;
      const handCards = [...drawnCards, ...(downloaded ? [downloaded] : [])];
      // An attempt is an order (#1605): one started in play and draw moves the turn to orders.
      return {
        ...state,
        ...(state.segment === 'playAndDraw' ? { segment: 'orders' as const } : {}),
        ...(handCards.length
          ? {
              drawDeck: downloaded
                ? inShuffleOrder(
                    rest.filter((c) => c !== downloaded),
                    action.downloadOrder,
                  )
                : rest,
              hand: [...state.hand, ...handCards.map((c) => ({ ...c, face: entryFace(state, 'hand') }))],
            }
          : {}),
        attempt: {
          missionIndex,
          ...(shipId ? { shipId } : {}),
          personnel,
          subtract,
          draw: Math.max(0, action.draw ?? botDraw ?? n),
          spend: Math.max(0, action.spend ?? botSpend ?? n),
          ...(botDraw !== undefined ? { botDraw } : {}),
          ...(botSpend !== undefined ? { botSpend } : {}),
          phase: 'choose',
          drawn: 0,
          began: (attemptingCards(state, missionIndex, shipId) ?? []).filter((c) => c.card?.type === 'personnel' && !c.stopped).length,
          ...(dilemmasBeneathMissionsOf(state) ? { beganBeneath: dilemmasBeneathMissionsOf(state) } : {}),
          ...(action.completions?.length ? { completions: action.completions } : {}),
          stoppedAtStart: stoppedPersonnelIdsOf(state),
        },
      };
    }

    case 'setAttemptPhase': {
      if (!state.attempt || state.attempt.phase === action.phase) return state;
      const attempt = { ...state.attempt, phase: action.phase };
      if (action.phase === 'choose') {
        return { ...state, attempt, dilemmaStack: state.dilemmaStack.map((c) => ({ ...c, face: 'up' })) };
      }
      // The dilemmas drawn and not chosen go to the bottom of the pile face up, as a `move` to the
      // pile's bottom puts them (#987).
      return {
        ...state,
        attempt,
        dilemmaStack: state.dilemmaStack.map((c) => ({ ...c, face: ZONE_FACE.dilemmaStack })),
        dilemmaPile: [...state.dilemmaPile, ...state.dilemmaHand.map((c) => ({ ...c, face: 'up' as Face }))],
        dilemmaHand: [],
      };
    }

    case 'botAttempt': {
      const {
        missionIndex,
        shipId,
        personnel,
        subtract,
        botDraw,
        botSpend,
        drawCards,
        downloadId,
        downloadOrder,
        completions,
        removedDilemmas,
      } = action;
      const started = tableReducer(state, {
        type: 'startAttempt',
        missionIndex,
        shipId,
        personnel,
        subtract,
        botDraw,
        botSpend,
        drawCards,
        downloadId,
        downloadOrder,
        completions,
        removedDilemmas,
      });
      if (started === state) return state;
      const drawnState = botDrawInto(started, action);
      return drawnState === started ? state : drawnState;
    }

    case 'botDrawDilemmas': {
      const { attempt } = state;
      if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'choose' || attempt.drawn !== 0) return state;
      return botDrawInto(state, action);
    }

    case 'resolveDilemma': {
      const { attempt } = state;
      if (!attempt || !resolvableSnapshot(state, action.dilemmaId)) return state;
      const consumeTo: MoveTarget = { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' };
      const consumed = (action.consumed ?? []).reduce(
        (s, id) => (s.dilemmaPile.some((c) => c.id === id) ? tableReducer(s, { type: 'move', id, to: consumeTo }) : s),
        state,
      );
      const resolved = action.changes.reduce(
        (s, change) => change.ids.reduce((t, id) => applyResolveChange(t, change.op, id, change.ship), s),
        consumed,
      );
      // The progress (#2059): the dilemma is resolved after its last action, so `facedDilemmaOf`,
      // `pruneDilemmaTimed` and `untilDilemma` end at 4.a. Until then it stays on the stack.
      const applied = action.actions ? [...(attempt.revealSnapshot!.applied ?? []), ...action.actions] : undefined;
      // A first dispatch that stops between actions (#2070) carries the dilemma's modifiers, which hold from its start.
      if (applied && applied.length < (action.total ?? applied.length)) {
        return {
          ...resolved,
          attempt: {
            ...resolved.attempt!,
            revealSnapshot: { ...attempt.revealSnapshot!, applied, ...(action.chosen ? { chosen: [...action.chosen] } : {}) },
            ...(action.modifiers ? { modifiers: action.modifiers } : {}),
          },
        };
      }
      // Then the dilemma goes where it goes (#1599), through the `move` case. An action with no move, as
      // in a save from before #1599, leaves it on the stack.
      const placed = action.move ? tableReducer(resolved, { type: 'move', id: action.dilemmaId, ...action.move }) : resolved;
      // Then the stack (#1600): the rest of it returns to the bottom of the dilemma pile, face up, in
      // stack order, when the dilemma ends it; a fetched card goes on top, face down.
      const ended = (action.restToPile ?? []).reduce(
        (s, id) =>
          s.dilemmaStack.some((c) => c.id === id) ? tableReducer(s, { type: 'move', id, to: 'dilemmaPile', position: 'bottom' }) : s,
        placed,
      );
      const fetched = action.fetchedId
        ? tableReducer(ended, { type: 'move', id: action.fetchedId, to: 'dilemmaStack', position: 'top' })
        : ended;
      // An overcome over the spend (#1760): the rest of the stack goes beneath the mission after it.
      const under: MoveTarget = { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' };
      const moved = (action.overcome ? (action.restUnder ?? []) : []).reduce(
        (s, id) => (s.dilemmaStack.some((c) => c.id === id) ? tableReducer(s, { type: 'move', id, to: under }) : s),
        fetched,
      );
      return {
        ...moved,
        attempt: {
          ...moved.attempt!,
          revealSnapshot: {
            ...attempt.revealSnapshot!,
            resolved: true,
            ...(action.overcome ? { overcome: true as const } : {}),
            ...(applied ? { applied } : {}),
          },
          ...(action.modifiers ? { modifiers: action.modifiers } : {}),
        },
      };
    }

    case 'endAttempt': {
      if (!state.attempt) return state;
      // The dilemmas still in the stack go under the attempted mission (#1170), face up, in stack
      // order, after the ones already there, as a `move` to `underMission` puts them.
      const under: MissionPileLocation = { zone: 'missionPile', missionIndex: state.attempt.missionIndex, pile: 'underMission' };
      const moved = state.dilemmaStack.map((c) => ({ ...c, face: faceForLocation(under) }));
      const ended = moved.length ? { ...withCardsAt(state, under, [...cardsAt(state, under), ...moved]), dilemmaStack: [] } : { ...state };
      // The unstopped personnel of the row are the ones involved (#1757), for the effects of completing
      // the mission.
      const { missionIndex, shipId } = state.attempt;
      const involved = (attemptingCards(state, missionIndex, shipId) ?? [])
        .filter((c) => c.card?.type === 'personnel' && !c.stopped)
        .map((c) => c.id);
      ended.missions = ended.missions.map((slot, i) => (i === missionIndex ? { ...slot, involved } : slot));
      delete ended.attempt;
      // An attempt that ends with its mission not completed has failed (#2195): "If he or she cannot, all of the
      // personnel involved are stopped and all "When . . . fail a mission attempt" triggers … process" (Rulebook v4,
      // Glossary › attempting missions, 5.c, p. 16). `involved` is taken above, before the stop, so the "involving this
      // personnel" rows find them. The log names the fail (`attemptEnded` with `failed`), and its events give
      // `attemptFailed`, then the stop.
      if (state.missions[missionIndex]?.completed || action.notFailed) return ended;
      // A prevent of the pending stop (#2196) took its personnel out of it: "he is not stopped".
      // One that cannot be stopped this turn (#3090, Jeffrey Pierce On The Edge) stays unstopped.
      const notStopped = new Set(state.attempt.failing?.notStopped ?? []);
      const stopped = involved.filter((id) => !notStopped.has(id) && !cannotBeStoppedOn(state, id));
      const failed = stopped.length ? tableReducer(ended, { type: 'setStopped', ids: stopped, stopped: true }) : ended;
      // Then the "When you fail a mission attempt at this mission" hooks of the bot's dilemmas placed on it (#2198),
      // in the fail's own entry, as the next-segment button moves the segment.
      const placedOn = state.opponent === 'bot' ? (state.missions[missionIndex]?.mission?.placedOn ?? []) : [];
      const names = placedOn.flatMap((c) => (c.card?.type === 'dilemma' && c.card.originalName ? [c.card.originalName] : []));
      return names.length && placedFailOf(names).beginDiscard ? { ...failed, segment: 'discard' } : failed;
    }

    case 'failAttempt': {
      // "When you are about to fail a mission attempt …" (#2196): the fail is pending, its responses before the stop.
      const attempt = state.attempt;
      if (!attempt || attempt.failing || state.missions[attempt.missionIndex]?.completed) return state;
      return { ...state, attempt: { ...attempt, failing: {} } };
    }

    case 'reset': {
      // A new game (and the reset button) deals no hand (#1115): every card goes to the draw deck,
      // and the player draws the opening hand with "Draw 7" (#1736, `drawOpeningHand`), which
      // `openingHand` offers until the first turn starts.
      const drawDeck = action.cards;
      // The missions are dealt face up into the mission row in deck order, as a fixed set: no
      // shuffling, and reset re-deals the identical set every time (unlike the draw deck). No
      // ships are dealt; a mission's ship row always starts empty.
      const missions: MissionSlot[] = Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission: action.missions[i] ?? null,
        ships: [],
        awayTeam: [],
        underMission: [],
      }));
      // The dilemmas arrive already shuffled, and all of them start in the dilemma pile: a new
      // game and the reset button deal no dilemmas into the dilemma hand or the dilemma stack.
      return {
        drawDeck,
        hand: [],
        discard: [],
        core: [],
        brig: [],
        dilemmaPile: action.dilemmas,
        dilemmaHand: [],
        dilemmaStack: [],
        botBrig: [],
        botCommanded: [],
        resolving: [],
        missions,
        turn: 1,
        segment: 'playAndDraw',
        score: 0,
        openingHand: 'pending',
        ...(action.opponent ? { opponent: action.opponent } : {}),
        ...(action.opponent && action.botPile ? { botPile: action.botPile } : {}),
      };
    }

    case 'resetWithPiles': {
      const personnel = action.cards.filter((c) => c.card.type === 'personnel');
      const awayTeam = personnel.slice(0, FIXTURE_AWAY_TEAM);
      const crew = personnel.slice(FIXTURE_AWAY_TEAM, FIXTURE_AWAY_TEAM + FIXTURE_CREW);
      const brigEnd = FIXTURE_AWAY_TEAM + FIXTURE_CREW + FIXTURE_BRIG;
      const brig = personnel.slice(FIXTURE_AWAY_TEAM + FIXTURE_CREW, brigEnd);
      const events = action.cards.filter((c) => c.card.type === 'event');
      const core = action.noCore ? [] : events.slice(0, FIXTURE_CORE);
      const ship = action.cards.find((c) => c.card.type === 'ship');
      // With no ship, nothing is placed on one, and the event stays in the deal.
      const onShip = ship ? events.slice(FIXTURE_CORE, FIXTURE_CORE + FIXTURE_PLACED) : [];
      const placed = new Set([...awayTeam, ...crew, ...brig, ...core, ...onShip, ...(ship ? [ship] : [])].map((c) => c.id));
      const underMission = action.dilemmas.slice(0, FIXTURE_UNDER_MISSION);
      const rest = action.cards.filter((c) => !placed.has(c.id));
      const dealt = tableReducer(state, {
        ...action,
        type: 'reset',
        cards: rest,
        dilemmas: action.dilemmas.slice(FIXTURE_UNDER_MISSION),
      });
      // The fixture deals its own hand; `reset` deals none. So it skips the opening hand (#1736).
      delete dealt.openingHand;
      const handSize = action.noHand ? 0 : Math.min(FIXTURE_HAND, rest.length);
      const missions = dealt.missions
        .map((slot, i) => {
          if (i === 0) {
            return { ...slot, awayTeam: awayTeam.map((c) => ({ ...c, face: MISSION_PILE_FACE.awayTeam })) };
          }
          if (i === FIXTURE_SHIP_SLOT) {
            const crewed: CardInstance[] = ship
              ? [
                  {
                    ...ship,
                    face: SHIP_ROW_FACE,
                    crew: [...crew, ...(action.extraCrew ?? [])].map((c) => ({ ...c, face: CREW_FACE })),
                    ...(onShip.length || action.extraPlacedOnShip?.length
                      ? { placedOn: [...onShip, ...(action.extraPlacedOnShip ?? [])].map((c) => ({ ...c, face: ON_FACE })) }
                      : {}),
                  },
                ]
              : slot.ships;
            return {
              ...slot,
              ships: crewed,
              underMission: underMission.map((c) => ({ ...c, face: MISSION_PILE_FACE.underMission })),
            };
          }
          return slot;
        })
        .map((slot, i) => {
          const extraShips = (action.extraShips ?? []).filter((s) => s.slot === i);
          return extraShips.length
            ? { ...slot, ships: [...slot.ships, ...extraShips.map(({ ship }) => ({ ...ship, face: SHIP_ROW_FACE }))] }
            : slot;
        })
        .map((slot, i) => {
          const onMission = (action.extraPlacedOnMission ?? []).filter((p) => p.slot === i).flatMap((p) => p.cards);
          return onMission.length && slot.mission
            ? { ...slot, mission: { ...slot.mission, placedOn: onMission.map((c) => ({ ...c, face: ON_FACE })) } }
            : slot;
        });
      return {
        ...dealt,
        hand: [...rest.slice(0, handSize), ...(action.extraHand ?? [])].map((c) => ({ ...c, face: ZONE_FACE.hand })),
        drawDeck: [...(action.extraDrawTop ?? []).map((c) => ({ ...c, face: ZONE_FACE.drawDeck })), ...rest.slice(handSize)],
        missions,
        brig: brig.map((c) => ({ ...c, face: ZONE_FACE.brig })),
        core: [...core, ...(action.extraCore ?? [])].map((c) => ({ ...c, face: ZONE_FACE.core })),
        ...(action.extraDiscard?.length ? { discard: action.extraDiscard.map((c) => ({ ...c, face: ZONE_FACE.discard })) } : {}),
      };
    }

    case 'restore':
      return action.state;

    default:
      return state;
  }
}
