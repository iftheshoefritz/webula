// The card definitions (#1997, part 1 of #1996): a card is described once, a title and a list of its abilities.
// Each ability quotes the clause it models, says whether it is an action or a continuous effect and what opens it,
// and wraps the row that a concern's interpreter reads today. The registries take their rows from the definitions
// through `indexOf` (`index.ts`), so the interpreters do not change. `docs/practice-table.md` › "The card-text
// models" gives the rulebook's words for each tag.
//
// The model backlog (`modelCoverage.ts`, #2003) reads `is`, `opens` and `response` to file a modelled clause, the
// response window reads `response` and `mandatory` (`responseOfRow`), and the trigger and cost registries sort their
// rows by `rank` (#2097); `cardDefinitions.test.ts` checks that they agree with the clause and the row.
//
// It imports the row types only, never a registry: a registry imports this folder, so a value import of one would
// be a cycle in which the registry's spread of `indexOf` runs before the definitions load.

import type { AttemptAbility } from '../attemptAbilities';
import type { CardSpendRow } from '../cardSpends';
import type { CostModel } from '../costModels/model';
import type { DeckRuleRow } from '../deckRules';
import type { MissionAbility, MissionModel } from '../missionModels';
import type { ModifierRow } from '../modifiers/model';
import type { OrderModel } from '../orderModels';
import type { PlaceModel } from '../playPlaces';
import type { PlayModel } from '../playModels';
import type { CardRequirementRow } from '../requirementRules';
import type { ResolveModel } from '../resolveModels';
import type { StateEffectRow } from '../stateEffects';
import type { Condition } from '../tableView';
import type { TriggerRow } from '../triggers/model';
import type { UseLimit } from '../useLimit';

/**
 * The steps of the timing sequences of the rulebook, in the order they are listed: Glossary › playing a card (steps
 * 1–10, p. 18), Glossary › attempting missions (steps 1–5, pp. 15–16), and the turn. A response is opened by one. Add
 * a step when a card needs it, in its place: the trigger registry orders the rows of each kind of event by the place
 * of its step here (`inChipOrder`).
 */
export const TIMING_EVENTS = [
  'play.declared', // playing a card, step 2: where it will enter play, "using gametext that allows the play"
  'play.costRelated', // playing a card, step 3: cost-related actions
  'play.prevent', // steps 5–6: the actions that prevent the play
  'play.played', // steps 8–9: the card is played
  'attempt.begins', // attempting missions, 1.b
  'attempt.aboutToDrawDilemmas', // 2.a: before the opponent draws (2.b), a change of the draw and the spend
  'attempt.drawnDilemmas', // 2.c
  'attempt.chosenDilemmas', // 2.e: after 2.d formed the stack and put the rest on the bottom of the dilemma pile
  'dilemma.aboutToReveal', // 3.b
  'dilemma.revealed', // 3.d
  'dilemma.aboutToFace', // 3.g
  'dilemma.action', // 3.i: an action about to happen or just happened
  'dilemma.aboutToOvercome', // 4.a, before: a "When … about to be overcome" response may place the dilemma elsewhere instead
  // 3.i, the faced dilemma about to return to a dilemma pile (#2491): a "When … about to be returned" response may place it
  // elsewhere instead. Facing Dilemmas (p. 11): "Sometimes a dilemma will tell you to place it in a specific location,
  // like back in your opponent's dilemma pile (place such cards face up on the bottom of that pile)"; Other Important
  // Rules › Damage (p. 14): "Any dilemma is returned face up to the bottom of its owner's dilemma pile."
  'dilemma.aboutToReturn',
  'dilemma.overcome', // 4.a: "if the Active Player has not been instructed to place it somewhere, it is overcome" (p. 16)
  // 5.b, the stack empty: ""(When/While) . . . checking . . . mission requirements" triggers process and may be used until
  // the end of the mission attempt." (p. 16), before 5.c shows the requirements (#2672)
  'attempt.checkingRequirements',
  'attempt.aboutToFail', // 5.c, before the stop: "When … about to fail a mission attempt", and a prevent of the stop
  'attempt.failed', // 5.c
  'mission.aboutToComplete', // 5.d
  'mission.completed', // 5.d
  'ship.aboutToMove', // a ship about to move: 2. Execute Orders › "Order – Move a Ship" (p. 10), where the span total is added up
  'ship.moved', // the ship is at its destination: "This order allows you to move your ship from one mission to another." (p. 10)
  // Other Important Rules › Combat (pp. 13–14), begun by a card's text (#2649): "Choose one of your personnel present with
  // one or more of an opponent's personnel. The combat involves all of your unstopped personnel there" (p. 13)
  'combat.begins',
  // The combat in progress, from its begin until its result (#2655): "When your … personnel is in combat" may be used
  // there. The rulebook has no timing entry for it, so the span is the combat's own (Combat, pp. 13–14).
  'combat.inProgress',
  'combat.result', // "The player with the higher total is the winner. If the totals are tied, there is no winner." (p. 14)
  'combat.ends', // "When combat ends, all your personnel who were involved are stopped." (p. 14)
  // Other Important Rules › Engagements (p. 14), begun by a card's text (#2650): "The engagement involves one of your
  // ships (which must be staffed), and one opponent's ship of your choice"
  'engagement.begins',
  'engagement.result', // "The player with the higher total is the winner. If the totals are tied, there is no winner." (p. 14)
  'engagement.ends', // "When an engagement ends, all your ships and all your personnel that were involved are stopped." (p. 14)
  'dilemma.resolved', // 3.i done: the dilemma's gametext processed, before it is overcome (4.a): the bot's Resolve
  'cards.aboutToDraw', // Play and Draw Cards (p. 8), "You may pay one counter to draw a card.": that draw, before the card moves (#2439)
  'cards.drawn', // Play and Draw Cards (p. 8): a card drawn into the hand
  'cards.exchanged', // Glossary › exchange (p. 17): one card exchanged for another, not played (Glossary › play and place, p. 18)
  'cards.placed', // Glossary › play and place (p. 18): a card placed somewhere in play, "you have not "played" that card"
  'cards.aboutToTake', // Glossary › discarding (p. 17): a take from the discard pile into the hand, before the cards move (#2439)
  'cards.taken', // Glossary › discarding (p. 17): "Whenever you take a card from your discard pile, you must reveal that card"
  'cards.examined', // Glossary › examine (p. 17): "that card is shown only to that player"
  'cards.revealed', // Glossary › reveal (p. 19): "that card is shown to all players"
  'cards.destroyed', // Play and Draw Cards › Important Game Terms (p. 9): "Destroy … means that the card comes from in play"
  'cards.returned', // a card's "return … to its owner's hand" (#2553): an event in play into the hand; the rulebook has no entry
  'cards.discarded', // the same entry: "Discard means that the card comes from a player's hand or deck"
  'skill.gained', // the same entry › Skills (p. 9): "Some cards allow personnel to gain skills"
  'cards.removedFromGame', // Glossary › remove from the game (p. 19): "do not place it in any discard pile"
  'damage.removed', // Other Important Rules › Damage (p. 14): "When you remove a damage card, place it in its owner's discard pile"
  'cards.downloaded', // Play and Draw Cards › Important Game Terms (p. 9): "you may search your deck for that card"
  'cards.shuffled', // Setting Up the Game (p. 6): "Shuffle your dilemma pile … Shuffle your deck"
  'stopped',
  'unstopped', // Glossary › stopped (p. 19): a stopped card unstopped by a card's text, not at the turn's end (p. 13)
  'killed',
  'brigged',
  'command.lost', // Play and Draw Cards › Important Game Terms (p. 9): "It is possible for an opponent to take command of one of your cards"
  'turn.start', // Turn Sequence (p. 8): "At the start of each of your turns"
  'segment.started', // a segment of the turn begins: play and draw cards, execute orders, discard excess cards
  'segment.ended',
  'turn.end', // Discard Excess Cards (p. 13): the "At the end of each of your turns" actions, after discarding
] as const;

/** A step of a timing sequence (`TIMING_EVENTS`). */
export type TimingEvent = (typeof TIMING_EVENTS)[number];

/**
 * The stretch of a sequence during which a "While" condition can hold: `facingDilemma`, "until the end of step 4.a"
 * (attempting missions, 3.h), the `window: 'facingDilemma'` of an attempt ability (#1966); `attemptingMission`,
 * "until the end of the mission attempt" (5.a), its `window: 'attempting'`; `checkingRequirements` (5.b); and
 * `inCombat`, from the begin of a combat until its end stops the personnel involved (#2649); and `inEngagement`, from
 * the begin of an engagement until its end stops the ships and personnel involved (#2650).
 */
export type Span = 'facingDilemma' | 'attemptingMission' | 'checkingRequirements' | 'inCombat' | 'inEngagement';

/**
 * The state of a "While" that no `Condition` of `tableView.ts` reads: `played`, while the card itself is being played,
 * the source place `played` of a modifier row (a play requirement, "To play this ship, you must command …"); and
 * `inChange`, the condition a modifier row's change reads itself, in its function, or one a solo table always meets
 * ("While an opponent does not command a ship …") (#2000); `inCost`, the condition a mission's standing cost row
 * reads itself, in the mission's cost model ("While this mission is complete, …") (#2002, #2001); `selfAttempting`,
 * "While this personnel is attempting a mission", and `personnelFacing`, "While your personnel is facing a dilemma",
 * the conditions of an attempt ability, which `attemptAbilitiesOf` checks itself (#1999); and `personnelAttempting`
 * (#2401), "When your personnel is attempting a mission", an interrupt of the hand: the Glossary times it as a span, not
 * an instant, "(When/While) . . . is attempting a mission" triggers process and may be used at any time until the end
 * of step 4.a (3.h), and until the end of the mission attempt (5.a) (Glossary › attempting missions, p. 16); and
 * `personnelInCombat` (#2655), "When your personnel is in combat", an interrupt of the hand during the `inCombat` span,
 * whose trigger row's event filter reads which personnel (Vision of Violence's [Baj] personnel). The rulebook has no
 * timing entry for "is in combat", so it is timed as the Glossary times "is attempting a mission", for the span of the
 * combat (Other Important Rules › Combat, pp. 13–14). Lifting those into `Condition`s is #2004's.
 */
export type WhileState =
  'played' | 'inChange' | 'inCost' | 'selfAttempting' | 'personnelFacing' | 'personnelAttempting' | 'personnelInCombat';

/** What opens an ability. A `while` with no `during` holds whenever its condition does. */
export type Opener =
  | { when: TimingEvent } // a response: an instant
  | { while: Condition | WhileState; during?: Span } // a state: a continuous effect, or an action usable while it holds
  | { order: true } // "Order -": the orders segment
  | { turn: 'start' | 'end' } // "at the start/end of each of your turns"
  | { play: true } // the card's own play: its requirements, cost text and effect
  | { always: true }; // a continuous effect with no condition

export type OpenerKind = 'when' | 'while' | 'order' | 'turn' | 'play' | 'always';

/** The kind of an opener, its one key. */
export const openerKindOf = (opens: Opener): OpenerKind => Object.keys(opens).find((k) => k !== 'during') as OpenerKind;

/**
 * The row of one concern, as its registry holds it. A mission ability is one entry of a `MissionModel`'s
 * `abilities`; `label` is the model's short name, and `indexOf('mission')` groups the abilities by card.
 */
export type ConcernRow =
  | { concern: 'cost'; row: CostModel }
  | { concern: 'play'; row: PlayModel }
  | { concern: 'resolve'; row: ResolveModel }
  | { concern: 'order'; row: OrderModel }
  | { concern: 'trigger'; row: TriggerRow }
  | { concern: 'modifier'; row: ModifierRow }
  | { concern: 'mission'; row: MissionAbility; label: string }
  | { concern: 'attemptAbility'; row: AttemptAbility }
  | { concern: 'place'; row: PlaceModel }
  | { concern: 'requirement'; row: CardRequirementRow }
  | { concern: 'deck'; row: DeckRuleRow }
  | { concern: 'stateEffect'; row: StateEffectRow }
  | { concern: 'spend'; row: CardSpendRow };

export type Concern = ConcernRow['concern'];

/** What `indexOf` returns for each concern: the element type of its registry. */
export interface ConcernIndex {
  cost: CostModel;
  play: PlayModel;
  resolve: ResolveModel;
  order: OrderModel;
  trigger: TriggerRow;
  modifier: ModifierRow;
  mission: MissionModel;
  attemptAbility: AttemptAbility;
  place: PlaceModel;
  requirement: CardRequirementRow;
  deck: DeckRuleRow;
  stateEffect: StateEffectRow;
  spend: CardSpendRow;
}

/** Whether an ability is a continuous effect ("simply in effect and … not actions") or an action. */
export type AbilityKind = 'continuous' | 'action';

/** The two special types of response, and every other. */
export type ResponseKind = 'costModifier' | 'prevent' | 'other';

export interface Ability {
  /** The sentence(s) of the game text, quoted as the card data writes them. */
  clause: string;
  is: AbilityKind;
  opens: Opener;
  /** For `opens.when` only. */
  response?: ResponseKind;
  /** A response without "may": for `opens.when` only. */
  mandatory?: boolean;
  /**
   * The place of its row among the rows its registry sorts together, lower first: the trigger rows of one kind of
   * event and one stage of the response window, or the cost models of one family. A row with no rank comes after the
   * ranked ones, in definition order. It is set only where a shown order depends on it (a chip row a test pins, a
   * line of the log), so a new card needs one only to go ahead of a card that has one.
   */
  rank?: number;
  /** "You may do this only once each turn" and the like. */
  limit?: UseLimit;
  /**
   * The row its concern's interpreter reads. Absent only for an order the table does not model (#1998), which keeps
   * its place among the card's orders: no module outside the definitions reads a card by its title (#2105).
   */
  model?: ConcernRow;
  /**
   * The clause is printed on the card and absent from the card data: a headquarters mission's play rule, which the
   * card data leaves out (#2106, `placeAbilities.ts`), or the reminder text of the keyword Ritual (#3111, `ritualDraw`).
   * No other ability carries it.
   */
  printed?: true;
}

export interface CardDefinition {
  /** The whole title, `cardTitleOf` of the card's name. */
  title: string;
  abilities: Ability[];
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A concern row before `defineCard` stamps it: no title, and no `index` for an order or an attempt ability. */
export type ConcernRowInput = ConcernRow extends infer C
  ? C extends { row: infer R }
    ? Omit<C, 'row'> & { row: DistributiveOmit<R, 'title' | 'index'> }
    : never
  : never;

export type AbilityInput = Omit<Ability, 'model'> & { model?: ConcernRowInput };

/**
 * The definition of the card `title`: each row gets the title, and an order or an attempt ability its `index`, its
 * place among the card's abilities of that concern, from 0. An order's place counts the orders with no row too
 * (#1998), so it is the place of its "Order -" clause in the card's text.
 */
export function defineCard(title: string, abilities: AbilityInput[]): CardDefinition {
  const counts: Partial<Record<Concern, number>> = {};
  return {
    title,
    abilities: abilities.map(({ model, ...ability }): Ability => {
      const concern: Concern | undefined = model?.concern ?? ('order' in ability.opens ? 'order' : undefined);
      const index = concern ? (counts[concern] ?? 0) : 0;
      if (concern) counts[concern] = index + 1;
      if (!model) return ability;
      const numbered = model.concern === 'order' || model.concern === 'attemptAbility';
      const row = model.concern === 'mission' ? model.row : { ...model.row, title, ...(numbered ? { index } : {}) };
      return { ...ability, model: { ...model, row } as ConcernRow };
    }),
  };
}
