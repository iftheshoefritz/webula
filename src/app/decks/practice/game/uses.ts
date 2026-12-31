// The uses of the abilities on the table (#2219): an order, a trigger offer (take, skip or Pass), and an
// attempt ability. Each is one entry of the record that one undo takes back.

import { unhandledKind } from '../../../../lib/unhandledKind';
import { cardDisplayName } from '../../../../lib/cardCount';
import { costAnchoredOnSubject } from '../../../../lib/costSteps';
import {
  AttemptAbilityChoices,
  CardInstance,
  facedDilemmaOf,
  findInstanceAnywhere,
  ResolveOp,
  ResolvingInProgress,
  resolvableSnapshot,
  resolvingTop,
  revealSnapshotOf,
  TableState,
  tableReducer,
} from '../tableReducer';
import { stillPlayedFrom } from '../playFrom';
import { printedCostOf, tableViewOf } from '../tableView';
import { playConditionOf } from '../../../../lib/playModels';
import { orderStagesOf } from '../../../../lib/orderModels';
import { orderCardOf, orderRandomCandidatesOf, scoreStepPoints, triggerUnstopScopeOf } from '../orders';
import {
  EffectStage,
  destroyNeedsNoPick,
  exchangeNeedsNoPick,
  placeNeedsNoPick,
  stagesOf,
  type UnstopInstruction,
} from '../../../../lib/effectSteps';
import type { GameEventOf } from '../../../../lib/triggers/model';
import { namesEventSubject, responseOfRow, eventMissionIndex, subjectCountOf, triggerRowsOf } from '../../../../lib/triggers';
import {
  offerCardOf,
  offerInWindow,
  offerSkippable,
  preventableSubjectsOf,
  insteadKillCandidatesOf,
  preventerOf,
  preventsRevealedDilemma,
  triggerCostGroupOf,
  triggerRandomCandidatesOf,
  triggerWindowOf,
  attemptRandomCandidatesOf,
  stepHeldBy,
  type TriggerOffer,
} from '../triggers';
import { showsOnItsCard } from '../startOfTurnUses';
import {
  attemptAbilitiesOf,
  attemptingGroupOf,
  deferredGain,
  gainOptionsOf,
  gainStepActive,
  involvedOf,
  modifyStepOf,
  replaceOptionsOf,
  exchangeOptionsOf,
  excludedGroupOf,
  handExchangeOptionsOf,
  requirementPickable,
  requirementSkillOptionsOf,
  requirementSubtractOptionsOf,
  selectionChangeRevealOf,
  targetsChosenPersonnel,
  type GainOption,
} from '../attemptAbilities';
import {
  examineStepOf,
  examinesBottomDilemma,
  valuePickStepsOf,
  gainUntilOf,
  killsAtEndOfTurn,
  loseStepOf,
  placeStepOf,
  replaceStepOf,
  presentExchangeOf,
  handExchangeOf,
  requirementAttributesReplaceOf,
  requirementModifyOf,
  requirementSubtractOf,
  requirementSkillReplaceOf,
  scoreStepOf,
  forbidsStopOfCostCards,
  unstopsCostCards,
  selectionChangeStepOf,
  sourceOf,
  stepUntilOf,
  windowOf,
  attemptAbilitiesOfTitle,
  type AttemptAbility,
  type GainUntil,
  type ModifyStep,
} from '../../../../lib/attemptAbilities';
import { downloadTakes, readsPlayedCard } from '../../../../lib/effectSteps';
import type { AmountQuantity } from '../../../../lib/modifiers/model';
import { costFactsOf } from '../costFacts';
import { type AttemptAbilityUse, type RecordEntry, type TriggerCostRecord, type TriggerTarget, isNames } from './record/entries';
import { cardName } from './record/entryFor';
import type { GameState } from './state';
import { availableOrdersOf, effectSubjectOf, pendingOrderOf, pendingTriggerOf, playWindowOpen, triggerPlayerSteps } from './pending';
import { finishResolving, playIntoResolving, withDilemmaPart, withHeldPlayPrevented, withPlayPrevented } from './resolve';
import { runStage } from './runStage';
import { examinedByAbility } from './examine';
import { costPaid, costStepsPaid, type CostStepPaid } from './costs';
import { killMoves } from './toDiscardPile';
import { withTriggerSteps } from './effectSteps';
import { applyPlacedTurnEnd, type PlacedTurnEndRecord } from '../placedTurnEnd';
import { withOrderInProgress, withTriggerInProgress } from './effectInProgress';
import { setStatus, setUntil } from './stop';
import { moveCards } from './move';
import { placeWaitsForShip, withJoinedFacing } from './place';
import { removeFromGame } from './removeFromGame';
import { shipRangeOnTable } from '../shipRange';
import { shipAttributesOnTable } from '../attributeModels';

// The use of an order (#1866): the order must be one the table offers, and the pick must fit its cost, or nothing
// changes. The cost is paid at once, and the order's one `orderUsed` entry is written, with no step yet. It is no
// charge: it spends no counter.
export function orderUseState(
  state: GameState,
  action: { id: string; order: number; ids?: string[]; picks?: string[][]; option?: number },
): GameState {
  const order = availableOrdersOf(state).find((o) => o.instance.id === action.id && o.model.index === action.order);
  if (!order || orderCardOf(state.table, action.id, action.order) === null) return state;
  const { cost } = order.model;
  const start = state.table;
  // A random discard from the hand (#2604, Improved Scenery) pays with the card the page rolled (`withShuffleOrders`).
  const paid = costPaid(start, cost, action.id, order.name, (t) => orderCardOf(t, action.id, action.order)?.group ?? order.group, action, {
    randomOf: (t, step) => orderRandomCandidatesOf(t, step, action.id),
  });
  if (!paid) return state;
  const { record } = paid;
  let { table } = paid;
  // The order is in progress from its use (#2220) while it has a stage; one with none ends with its use.
  const inProgress = orderStagesOf(order.model, [])[0]
    ? { entry: state.log.length, id: action.id, card: order.name, order: action.order, steps: [] }
    : undefined;
  // An interrupt's order plays it from the hand (#2402), once its cost is paid: "An interrupt is a card representing an
  // important occurrence, which you destroy (place in your discard pile) after you play it." (Types of Cards ›
  // Interrupt, p. 5) Or it is removed from the game (Glossary › remove from the game, p. 19). It leaves the hand before
  // the order's instructions, so no pick of the hand offers it, and resolves in the resolving zone while they run (#2595),
  // after the responses to its play (#2596): the end of the order takes it out (`withOrderSteps`), and an order with no
  // stage once its window closes (`withResolvingSettled`), at once when nothing answers it. One a `playFrom` row opens
  // (#2517) is played from the card it is placed on, with the charge of a play from the hand.
  const playedFrom = stillPlayedFrom(start, table, action.id);
  const interrupt = playedFrom !== null;
  if (interrupt) {
    const use = {
      entry: state.log.length,
      ...(order.model.removeFromGame ? { removed: true as const } : {}),
      // Warrior's Resolve (#2689): "Place this interrupt on the bottom of your deck."
      ...(order.model.toDeckBottom ? { toDeckBottom: true as const } : {}),
    };
    table = playIntoResolving(table, action.id, use, inProgress ? { kind: 'order', entry: inProgress.entry } : undefined);
  }
  const condition = playConditionOf(order.model, costFactsOf(start, []), { id: action.id });
  const entry: RecordEntry = {
    kind: 'orderUsed',
    id: action.id,
    card: order.name,
    order: action.order,
    ...(record ? { cost: record } : {}),
    ...(interrupt
      ? {
          played: order.model.toDeckBottom
            ? ('deckBottom' as const)
            : order.model.removeFromGame
              ? ('removed' as const)
              : ('discarded' as const),
        }
      : {}),
    ...(playedFrom?.from === 'on' ? { playedFrom: playedFrom.hostName } : {}),
    effect: { ...(condition ? { condition: condition.status } : {}), steps: [] },
    turn: table.turn,
    segment: table.segment,
  };
  return { table: withOrderInProgress(table, inProgress), log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Whether the order in progress may still be cancelled (#2659): before its first step, while its `orderUsed` entry is the
// last of the log, so its undo snapshot is the table from before the use. After a step, or after a response to the
// interrupt's play, Undo takes it back instead.
export function orderCancellable(state: GameState): boolean {
  const order = pendingOrderOf(state);
  return !!order && order.steps.length === 0 && order.entry === state.log.length - 1 && state.undo.length > 0;
}

// A Cancel of the order in progress (#2659), as an event's Cancel before its step: the use is taken back whole, its cost
// and the play of its interrupt, which returns to the hand, and the log loses its entry. Nothing to redo.
export function orderCancelState(state: GameState): GameState {
  if (!orderCancellable(state)) return state;
  return { table: state.undo[state.undo.length - 1], log: state.log.slice(0, -1), undo: state.undo.slice(0, -1), redo: [] };
}

// Whether a stage runs with no input of the player (#1904): a score, a fixed draw, or a change of the attempt's draw or
// spend (#2099). A take runs these at once.
const stageNeedsNoInput = (stage: EffectStage): boolean => {
  const step = stage.lead;
  switch (step.kind) {
    case 'score':
    case 'flipMission':
    // The engagement in progress prevented (#3069).
    case 'preventEngagement':
    // The turn moved to a segment, and the dilemma pile flipped (#2640, Quick Trip).
    case 'beginSegment':
    case 'flipPile':
    // The Range of the player's ships, restored (#2823).
    case 'restoreRange':
    // The end of the attempt, its stack back to the dilemma pile (#2982).
    case 'endAttempt':
    // The plays from the discard pile a take opens (#2912), which move no card.
    case 'playAsIfInHand':
    case 'stop':
    // An instruction on the dilemma about to be revealed (#2186), a shuffle of the stack in the order the action carries.
    case 'unrevealedDilemma':
      return true;
    case 'place':
      return placeNeedsNoPick(step);
    case 'exchange':
      return exchangeNeedsNoPick(step);
    case 'join':
      // The ship the trigger's card is aboard joins the engagement (#2726).
      return step.ship === 'aboard';
    case 'modify':
      return (
        // The change of the personnel the use named (#2636, Delegated Assignment).
        step.of.kind === 'eventSubject' ||
        // The keyword the personnel present the use named gains (#2949, T'Les Syrrannite).
        (step.of.kind === 'presentSubject' && !step.gainsSkillOf) ||
        // The attempted mission's attribute requirements (#2954, Chakotay Steadfast Commander), and the span and
        // requirement skills of that mission on the trigger's own card (#2954, Wixiban Old Friend).
        step.of.kind === 'attemptedMission' ||
        (step.of.kind === 'thisCard' &&
          !step.may &&
          (!!step.bySpanOfAttemptedMission || !!step.gainsRequirementSkillsOfAttemptedMission)) ||
        // Set numbers on the trigger's own card (#2799, Tugat, Richard Castillo Assuming Command): nothing to pick.
        (step.of.kind === 'thisCard' &&
          !step.may &&
          !step.gainsSkillOf &&
          !step.gainsSkillsOf &&
          !step.byPickedAttributeOf &&
          Object.keys(step.changes).length > 0) ||
        // Set numbers on each personnel of a test the player commands (#2974, Karyn Archer Displaced Descendant).
        (step.of.kind === 'commandedPersonnel' &&
          !step.may &&
          !step.gainsSkillOf &&
          !step.gainsSkillsOf &&
          !step.byPickedAttributeOf &&
          !step.byPickedCost &&
          Object.keys(step.changes).length > 0)
      );
    case 'return':
      // The personnel the use named back to the hand (#2880, Phlox Damaged Doctor).
      return step.of.kind === 'eventSubject';
    case 'forbid':
      // The personnel the use named marked (#2685, Leap of Faith).
      return !(step.verb === 'stop' && step.of.kind === 'pickedPersonnel');
    case 'lose':
      // The named personnel marked (#2483, Deal With the Count Man).
      return step.of !== 'requirementSkill';
    case 'removeFromGame':
      return (
        // The top of the dilemma pile removed from the game (#2284, Rayva Bureaucratic Ally).
        step.of.kind === 'dilemmaPileTop' ||
        // The dilemma of the trigger's `aboutToReturn` event removed from the game (#2637, Ambitious Intellect).
        step.of.kind === 'eventDilemma' ||
        // The trigger's own card removed from the game (#2457, Annexation Drone).
        step.of.kind === 'sourceCard'
      );
    case 'destroy':
      // The trigger's own card destroyed (#2190, Sickbay).
      return destroyNeedsNoPick(step);
    case 'changeDraw':
      return !step.upTo;
    case 'changeSpend':
      return !step.may;
    case 'shuffle':
      return (
        // A shuffle of the dilemma pile (#2152, Temporal Delineation) in the order the `useTrigger` action carries,
        // unless the player may skip it (#2645, And Raise You).
        (step.pile === 'dilemmaPile' && !step.may) ||
        // The hand into the draw deck (#2148, Obrist Temporal Tactician), unless the player may skip it (#2175, Briori
        // Sector).
        (step.withHand === true && !step.may)
      );
    case 'reveal':
      // The reveal of the hand (#2175, Briori Sector). A reveal of the dilemma pile's top waits, so the panel shows the
      // cards before the player goes on, to And Raise You's choice of the shuffle (#2645).
      return step.of.kind === 'hand';
    case 'unstop':
      // "Unstop each of …" (#2197, Savar Alien Pawn): every candidate.
      return step.each === true;
    case 'kill':
      // A random kill (#2185, Empok Nor), with the personnel the `useTrigger` action carries.
      return step.of.kind === 'randomAboutToFace';
    case 'draw':
      return (
        step.count.kind === 'fixed' ||
        step.count.kind === 'perMission' ||
        step.count.kind === 'perUser' ||
        step.count.kind === 'perAffiliation' ||
        step.count.kind === 'selectedCost' ||
        step.count.kind === 'perSourceCard'
      );
    // Input: each of these waits for a pick or a choice of the player.
    case 'searchDilemmaPile':
    case 'chooseOne':
    case 'combat':
    case 'takeNamedDilemmas':
    case 'chooseValue':
    case 'removeDamage':
    case 'nameCard':
    case 'take':
    case 'examine':
    case 'download':
    case 'discard':
      return false;
    default:
      unhandledKind(step);
      return false;
  }
};

/** The instance ids of the ships and the personnel a combat or an engagement involved (#3070), from its result. */
const involvedIdsOf = (event: GameEventOf<'combatResult'> | GameEventOf<'engagementResult'>): string[] =>
  [...('ships' in event ? event.ships : []), ...event.personnel].flatMap((c) => (c.id ? [c.id] : []));

// The record of a trigger's paid cost steps (#2341), folded into the flat `TriggerCostRecord` the trigger costs wrote
// before the steps, so an old save reads the same log lines and derives the same game events. A discard of the card
// itself is `discarded` for a card of the hand other than an interrupt (#2148, Levin's "discard this card from hand")
// and for a personnel placed in the discard pile by its own text (#2195, Raakin), and `destroyed` otherwise: an
// interrupt is destroyed, "which you destroy (place in your discard pile)" (Types of Cards › Interrupt, p. 5). The rule
// reads where the card was and its type, never the verb's name.
export function triggerCostRecordOf(paid: CostStepPaid[], start: TableState, source: CardInstance | null): TriggerCostRecord {
  const type = String(source?.card?.type ?? '');
  return paid.reduce<TriggerCostRecord>((record, { step, names, option, lostPoints }) => {
    const discarded = (more: string[]): TriggerCostRecord => ({ ...record, discarded: [...(record.discarded ?? []), ...more] });
    if (step.kind === 'discard' && step.of.kind === 'thisCard') {
      const fromHand = !!source && start.hand.some((c) => c.id === source.id) && type !== 'interrupt';
      return fromHand || type.toLowerCase() === 'personnel' ? discarded(names) : { ...record, destroyed: true };
    }
    // An option of the top of the draw deck (#2504) records its cards as a `drawDeckTop` discard does.
    const fromTop =
      step.kind === 'discard' &&
      (step.of.kind === 'drawDeckTop' ||
        (step.of.kind === 'fromHandChoice' && step.of.options.some((o) => o.drawDeckTop && o.text === option)));
    if (step.kind === 'discard') return fromTop ? { ...record, discardedTop: names } : discarded(names);
    // A card the player commands (#2868, Earring of Li Nalas's "your Assault event or your Hand Weapon"), by name.
    if (step.kind === 'destroy' && step.of.kind === 'commanded')
      return { ...record, destroyedCards: [...(record.destroyedCards ?? []), ...names] };
    if (step.kind === 'destroy') return { ...record, destroyed: true };
    if (step.kind === 'stop') return step.of.kind === 'thisCard' ? { stopped: true, ...record } : { ...record, stoppedPersonnel: names };
    if (step.kind === 'kill')
      // A personnel other than the card itself, by name: the roll's (#2185), the pick aboard a ship (#2618), or the pick
      // of one of the player's personnel (#2617).
      return step.of.kind === 'randomAboutToFace' || step.of.kind === 'yourPersonnelAboard' || step.of.kind === 'yourPersonnel'
        ? { ...record, killedPersonnel: names }
        : { ...record, killed: true };
    // Reyga Young Scientist (#3024): cards from beneath a mission, by name.
    if (step.kind === 'remove' && step.of.kind === 'beneathMission')
      return { ...record, removedCards: [...(record.removedCards ?? []), ...names] };
    if (step.kind === 'remove') return { ...record, removed: true };
    if (step.kind === 'reveal') return { ...record, revealed: names[0] };
    // Ferengi Computer (#2868): the card itself beneath the mission of the title, "placed it beneath Ferenginar".
    if (step.kind === 'place' && step.to.kind === 'beneathMission') return { ...record, placedBeneath: step.to.title };
    // Doctor Chaotica (#2865): a card of a Holoprogram event, "placed Ensign Kim in the discard pile".
    if (step.kind === 'place' && step.to.kind === 'discardPile') return { ...record, placedInDiscard: names };
    if (step.kind === 'place') return step.to.kind === 'onThis' ? { ...record, placedOnThis: names } : { ...record, bottomOfDeck: names };
    if (step.kind === 'score') return { ...record, lostPoints: lostPoints ?? 0 };
    // No field of the record: these steps wrote none before the steps (#2341).
    if (step.kind === 'return' || step.kind === 'choose' || step.kind === 'lose') return record;
    unhandledKind(step);
    return record;
  }, {});
}

// The take of a trigger offer (#1904): the offer must be one the table lists, and the pick must fit its use cost, or
// nothing changes. The cost is paid, the `triggerUsed` entry is written, and each stage that needs no input runs at
// once into that entry, so one undo takes back the cost and those stages.
export function triggerUseState(
  state: GameState,
  action: {
    target: TriggerTarget;
    ids?: string[];
    picks?: string[][];
    subject?: string;
    subjects?: string[];
    option?: number;
    order?: string[];
    insteadId?: string;
  },
): GameState {
  const offer = offerInWindow(state, action.target);
  if (!offer) return state;
  // A prevent for some personnel (#2082, #2083) names one to its count of those its filter accepts, or, named none,
  // takes them all when they are no more than its count. So does a row that acts on the personnel it names (#2600).
  let subjects: string[] | undefined;
  const count = subjectCountOf(offer.row);
  if (count) {
    const candidates = preventableSubjectsOf(offer, state.table);
    const named: unknown[] = Array.isArray(action.subjects)
      ? action.subjects
      : action.subject !== undefined
        ? [action.subject]
        : candidates.length <= count
          ? candidates
          : [];
    const distinct = [...new Set(named)];
    if (
      !distinct.length ||
      distinct.length !== named.length ||
      distinct.length > count ||
      !distinct.every((id) => typeof id === 'string' && candidates.includes(id))
    ) {
      return state;
    }
    subjects = distinct as string[];
  } else if (offer.row.preventsEach) {
    // A prevent for every personnel its filter accepts (#2499), with no pick.
    subjects = preventableSubjectsOf(offer, state.table);
    if (!subjects.length) return state;
  }
  const start = state.table;
  let table = start;
  let cost: TriggerCostRecord | undefined;
  // The place an `unstop` stage reads (#2197), before a cost that moves the source.
  const unstopStep = triggerPlayerSteps(offer.row).find((st): st is UnstopInstruction => st.kind === 'unstop');
  const eventCards = 'cards' in offer.event && Array.isArray(offer.event.cards) ? offer.event.cards : [];
  const unstopScope = unstopStep
    ? triggerUnstopScopeOf(
        start,
        unstopStep,
        eventMissionIndex(offer.event),
        offer.source?.id,
        eventCards.flatMap((c) => (c.id ? [c.id] : [])),
        'stoppedDuring' in offer.event ? offer.event.stoppedDuring : undefined,
        offer.event.kind === 'combatResult' || offer.event.kind === 'engagementResult' ? involvedIdsOf(offer.event) : undefined,
      )
    : undefined;
  const useCost = offer.row.useCost ?? [];
  if (useCost.length) {
    // The steps of the cost (#2341), paid in order, all or nothing, as an order's: the pick is `ids` (a choice of
    // discards, #2152, pays the option the action names), or for a random step the id the page rolled. A trigger's
    // `picks` are the rolls of a prevented dilemma's branch or a bot dilemma's clause, never a cost's.
    const sourceId = offer.source?.id ?? '';
    const paid = costStepsPaid(
      start,
      useCost,
      sourceId,
      offer.source ? cardName(start, sourceId) : '',
      (t) => triggerCostGroupOf(t, offer.event, offer.source?.id),
      { ...(action.ids !== undefined ? { ids: action.ids } : {}), ...(action.option !== undefined ? { option: action.option } : {}) },
      {
        randomOf: (t, step) => triggerRandomCandidatesOf(t, step, offer.source?.id, offer.event),
        loseAtZero: true,
        // A cost read from the personnel the prevent is for (#2621, `costAnchoredOnSubject`).
        ...(costAnchoredOnSubject(useCost) && subjects?.length === 1 ? { targetId: subjects[0] } : {}),
      },
    );
    if (!paid) return state;
    table = paid.table;
    cost = triggerCostRecordOf(paid.paid, start, offer.source);
  }
  // An interrupt's use plays it from the hand (#2083): "An interrupt is a card representing an important occurrence,
  // which you destroy (place in your discard pile) after you play it. Interrupts have no cost." (Types of Cards ›
  // Interrupt, p. 5) Or it is removed from the game: "do not place it in any discard pile" (Glossary › remove from the
  // game, p. 19). It resolves in the resolving zone while the row's stages run (#2595), on top of a card that resolves
  // there, after the responses to its play (#2596): the end of the trigger takes it out (`withTriggerSteps`), and a row
  // with no stage once its window closes (`withResolvingSettled`), at once when nothing answers it. A revealed card
  // (#2175, U.S.S. Oberth) is no interrupt, and stays in the hand. One a `playFrom` row opens (#2517) is played from the
  // card it is placed on.
  const playedFrom =
    offer.row.source === 'hand' && !useCost.some((st) => st.kind === 'reveal') && offer.source
      ? stillPlayedFrom(start, table, offer.source.id)
      : null;
  const interrupt = playedFrom ? offer.source : null;
  const hasStage = !!stagesOf(triggerPlayerSteps(offer.row))[0];
  if (interrupt) {
    const use = { entry: state.log.length, ...(offer.row.removeFromGame ? { removed: true as const } : {}) };
    table = playIntoResolving(table, interrupt.id, use, hasStage ? { kind: 'trigger', target: { ...action.target } } : undefined);
    cost = {
      ...cost,
      played: offer.row.removeFromGame ? 'removed' : 'discarded',
      ...(playedFrom?.from === 'on' ? { playedFrom: playedFrom.hostName } : {}),
    };
  }
  // A bot dilemma's end-of-turn clause (#2191) runs its pile model's hook with the roll the page made.
  let placedDilemma: PlacedTurnEndRecord | undefined;
  if (offer.row.source === 'placedBotDilemma') {
    const applied =
      offer.source &&
      applyPlacedTurnEnd(table, offer.source.id, Array.isArray(action.picks) && action.picks.every(isNames) ? action.picks : []);
    if (!applied) return state;
    table = applied.table;
    placedDilemma = applied.record;
  }
  const faced = facedDilemmaOf(start);
  // A prevent of a dilemma's pending action (#2076) records the action on the Resolve's progress, so the re-play skips
  // it and the rest of the dilemma goes on. "In the case of dilemmas, "prevent" response actions can be taken before or
  // after any action of the dilemma" (Rulebook v4, Glossary › actions › Response actions, p. 15). The use cost is paid
  // above and nothing refunds it: "any costs of the prevented action remain paid" (p. 15). A "this personnel" row
  // prevents the action for its own card, a `preventsOne` row for the personnel it names (#2082), a `preventsEach` row
  // for each personnel its filter accepts (#2499); any other prevents it whole.
  const preventing = offer.event.kind === 'aboutTo' && responseOfRow(offer.row).kind === 'prevent' ? offer.event : null;
  let prevented:
    | {
        op: ResolveOp;
        cards: string[];
        instead?: 'stop' | 'overcome' | 'placeOnThis' | 'killRandomPresent' | 'remove' | 'topOfDeck';
        placedOn?: string;
        killedInstead?: string[];
        asCost?: true;
      }
    | undefined;
  if (preventing && offer.row.instead === 'overcome' && table.attempt?.revealSnapshot) {
    // "… to prevent and overcome that dilemma" (#2397, Bridge Officer's Test): the whole dilemma is prevented from its
    // pending action on, as a prevent of the revealed dilemma records it (`preventedBy`), so the Resolve overcomes it with
    // no further effect and puts it beneath the mission (`revealedPreventionOf`). The actions it already applied stay
    // applied: "any costs of the prevented action remain paid" (Glossary › actions › Response actions, p. 15).
    const snapshot = table.attempt.revealSnapshot;
    table = { ...table, attempt: { ...table.attempt, revealSnapshot: { ...snapshot, preventedBy: preventerOf(offer.source, offer.row) } } };
    prevented = { op: preventing.op, cards: preventing.cards.map((c) => c.name), instead: 'overcome' };
  } else if (preventing && table.attempt?.revealSnapshot) {
    const ids =
      subjects !== undefined
        ? subjects
        : offer.row.event.self && offer.source
          ? [offer.source.id]
          : preventing.cards.flatMap((c) => (c.id ? [c.id] : []));
    const snapshot = table.attempt.revealSnapshot;
    const instead =
      offer.row.instead === 'stop' ||
      offer.row.instead === 'placeOnThis' ||
      offer.row.instead === 'killRandomPresent' ||
      offer.row.instead === 'remove' ||
      offer.row.instead === 'topOfDeck'
        ? { instead: offer.row.instead }
        : {};
    const record = { index: preventing.action, op: preventing.op, ids, ...instead };
    // The roll of the "if you cannot" branch the prevent reaches (#2077), which the action carries.
    const picks = Array.isArray(action.picks) && action.picks.every(isNames) ? { picks: action.picks.map((p) => [...p]) } : {};
    table = {
      ...table,
      attempt: {
        ...table.attempt,
        revealSnapshot: { ...snapshot, preventedActions: [...(snapshot.preventedActions ?? []), record], ...picks },
      },
    };
    // Escape's "Those personnel are stopped instead." (#2083): the prevent stops them at once, in the action's place, as
    // the card's effect and not the dilemma's (`byDilemma: false`), so the re-play leaves them untouched. The prevented
    // action still counts as not performed: "Only the word "prevent" will prevent a dilemma effect from occurring in the
    // first place" (Glossary › instead, p. 17). "Instead" is control flow over the verb stop (#2334): its set primitive
    // (`game/stop.ts`) stops them, and the record's `prevented.instead` is the stop's record, which `insteadStopped`
    // (`gameEvents.ts`) reads back as one `stopped` event.
    if (offer.row.instead === 'stop') table = setStatus(table, ids, { stopped: true });
    // Medical Teams' "you may place him or her on this event instead." (#2505): the same path as Escape's, with the move
    // primitive in the stop's place. "Instead" replaces the kill but does not prevent it in the rulebook's sense
    // (Glossary › instead, p. 17); the row stays a prevent so that the re-play skips the kill for that personnel, and the
    // log reads the replacement, with no `killed` event. A personnel placed on an event is out of play, so the
    // dilemma's later actions skip it too.
    let placedOn: string | undefined;
    if (offer.row.instead === 'placeOnThis') {
      const moved = offer.source ? moveCards(table, ids, { to: { zone: 'on', targetId: offer.source.id } }) : null;
      if (!moved) return state;
      table = moved;
      placedOn = cardName(start, offer.source!.id);
    }
    // Twist of Fate's "randomly select another of your personnel present to be killed instead" (#2617): the same path,
    // with the verb kill on the personnel the page rolled (`insteadId`) among the others present with the one
    // prevented for, the card's kill (`byDilemma: false`, `killedInstead`). The use is refused without a fair roll.
    let killedInstead: string[] | undefined;
    if (offer.row.instead === 'killRandomPresent') {
      const victim = action.insteadId;
      if (ids.length !== 1 || victim === undefined || !insteadKillCandidatesOf(start, ids[0]).includes(victim)) return state;
      table = killMoves([victim]).reduce(tableReducer, table);
      killedInstead = [cardName(start, victim)];
    }
    // Future Enterprise Displaced Starship's "you may remove that personnel from the game instead" (#2868): the same path,
    // with the verb remove from the game in the stop's place, the card's removal and not the dilemma's.
    if (offer.row.instead === 'remove') {
      const removed = removeFromGame(table, ids);
      if (!removed) return state;
      table = removed;
    }
    // Roga Danar Decorated Subhadar's "place him on top of his owner's deck instead" (#2961): the same path, with the
    // move primitive to the top of the draw deck. A card in the draw deck is out of play, so the dilemma's later
    // actions skip it.
    if (offer.row.instead === 'topOfDeck') {
      const moved = moveCards(table, ids, { to: 'drawDeck', position: 'top' });
      if (!moved) return state;
      table = moved;
    }
    prevented = {
      op: preventing.op,
      cards: ids.map((id) => cardName(start, id)),
      ...instead,
      ...(placedOn ? { placedOn } : {}),
      ...(killedInstead ? { killedInstead } : {}),
    };
    // Borg Nanoprobes' "stop that personnel" (#2458) is a cost: the log reads it among the costs, "stopped Data", and the
    // prevent with no "instead" (`asCost`); `prevented.instead` still gives the player's `stopped` event.
    if (offer.row.instead === 'stop' && offer.row.insteadIsCost) {
      // After a stop the cost paid first (#2617, Empathic Touch's "stop both personnel"), both.
      cost = { ...cost, stoppedPersonnel: [...(cost?.stoppedPersonnel ?? []), ...prevented.cards] };
      prevented = { ...prevented, asCost: true };
    }
  }
  // A prevent of the pending stop of a failing attempt (#2196) takes its personnel out of the stop, on the attempt's
  // failing state: a "this personnel" row its own card, any other row every personnel of the stop. "When you fail a
  // mission attempt involving this personnel, he is not stopped." The fail goes on.
  const failingAttempt = table.attempt;
  if (offer.event.kind === 'aboutToFail' && responseOfRow(offer.row).kind === 'prevent' && failingAttempt?.failing) {
    const ids =
      subjects ?? (offer.row.event.self && offer.source ? [offer.source.id] : offer.event.cards.flatMap((c) => (c.id ? [c.id] : [])));
    const notStopped = [...new Set([...(failingAttempt.failing.notStopped ?? []), ...ids])];
    table = { ...table, attempt: { ...failingAttempt, failing: { ...failingAttempt.failing, notStopped } } };
    prevented = { op: 'stop', cards: ids.map((id) => cardName(start, id)) };
  }
  // A prevent of the whole revealed dilemma (#2140, `preventRevealed`) records its source on the reveal snapshot: the
  // Resolve then overcomes the dilemma with no effect (`revealedPreventionOf`).
  const revealing = table.attempt;
  const revealSnapshot = revealing?.revealSnapshot;
  if (
    revealing &&
    revealSnapshot &&
    offer.event.kind === 'dilemmaRevealed' &&
    preventsRevealedDilemma(offer.row) &&
    revealSnapshot.dilemmaId === offer.event.dilemma.id
  ) {
    table = {
      ...table,
      attempt: { ...revealing, revealSnapshot: { ...revealSnapshot, preventedBy: preventerOf(offer.source, offer.row) } },
    };
  }
  // A prevent of the play of the top resolving card (#2596, `withPlayPrevented`): its text never resolves, its cost stays
  // paid, and it goes to its owner's discard pile.
  const top = resolvingTop(start);
  if (offer.event.kind === 'played' && responseOfRow(offer.row).kind === 'prevent' && top && offer.event.card.id === top.id)
    table = withPlayPrevented(table, top.id);
  // A prevent of a pending play (#2057, `withHeldPlayPrevented`): the card never enters play, its cost stays paid, and it
  // goes to its owner's discard pile. "If the playing of the card has not been prevented, that card enters play …"
  // (Glossary › playing a card, step 7, p. 18)
  const pendingId = offer.event.kind === 'aboutToPlay' ? offer.event.card.id : undefined;
  let playPrevented: Extract<RecordEntry, { kind: 'triggerUsed' }>['playPrevented'];
  if (pendingId && responseOfRow(offer.row).kind === 'prevent' && table.heldPlay?.moves.some((m) => m.id === pendingId)) {
    table = withHeldPlayPrevented(table, pendingId);
    playPrevented = { card: offer.event.kind === 'aboutToPlay' ? offer.event.card.name : '' };
  }
  // The dilemma the event names (#2166), for an instruction that acts on it.
  const e = offer.event;
  const eventDilemma =
    e.kind === 'stopped' || e.kind === 'killed' || e.kind === 'brigged' || e.kind === 'commandLost'
      ? e.dilemma?.id
      : e.kind === 'aboutToOvercome' || e.kind === 'aboutToReturn'
        ? e.dilemma.id
        : undefined;
  // The unchosen dilemmas of step 2.e (#2177), for an instruction that moves or examines them.
  const eventUnchosen =
    e.kind === 'dilemmasChosen' ? e.unchosen.map((c) => c.id).filter((id): id is string => typeof id === 'string') : undefined;
  // The users of a completion's cover (#2262), for an instruction that reads them.
  const eventUsers = e.kind === 'missionCompleted' && e.usedSkills?.length ? e.usedSkills.map((u) => u.id) : undefined;
  // The skills the trigger's card used in that cover (#2284), for a download "with that skill".
  const eventSkills =
    e.kind === 'missionCompleted' && offer.source ? e.usedSkills?.find((u) => u.id === offer.source!.id)?.skills : undefined;
  // The cards that were on the source when it was destroyed (#2959), for the selector `wasOnThis`.
  const eventPlacedOn =
    e.kind === 'destroyed' && offer.source
      ? (e.placedOn?.[e.cards.findIndex((c) => c.id === offer.source!.id)] ?? []).flatMap((c) => (c.id ? [c.id] : []))
      : [];
  // The played card (#2512), for a row whose instructions read it.
  const eventPlayed = e.kind === 'played' && readsPlayedCard(offer.row.steps) ? e.card.id : undefined;
  // The event's mission (#2671), for an instruction that forbids its attempt, or places beneath it (#2644).
  const eventMission = triggerPlayerSteps(offer.row).some(
    (st) => (st.kind === 'forbid' && st.verb === 'attempt') || (st.kind === 'place' && st.to.kind === 'beneathEventMission'),
  )
    ? eventMissionIndex(e)
    : undefined;
  const entry: Extract<RecordEntry, { kind: 'triggerUsed' }> = {
    kind: 'triggerUsed',
    target: { ...action.target },
    card: offerCardOf(offer),
    ...(cost ? { cost } : {}),
    // The dilemma about to be revealed (#2186), face down, which a per-dilemma limit counts by and the instructions act on.
    ...(offer.event.kind === 'aboutToRevealDilemma' ? { dilemmaId: offer.event.dilemma.id } : faced ? { dilemmaId: faced.id } : {}),
    effect: { steps: [] },
    ...(prevented ? { prevented } : {}),
    ...(eventDilemma ? { eventDilemma } : {}),
    ...(eventUnchosen ? { eventUnchosen } : {}),
    ...(eventUsers ? { eventUsers } : {}),
    // The personnel the use named (#2600), for an instruction of the selector `eventSubject`.
    ...(subjects && namesEventSubject(offer.row) ? { eventSubjects: subjects } : {}),
    ...(eventSkills?.length ? { eventSkills } : {}),
    ...(eventPlacedOn.length ? { eventPlacedOn } : {}),
    ...(eventPlayed ? { eventPlayed } : {}),
    ...(playPrevented ? { playPrevented } : {}),
    ...(unstopScope ? { unstopScope } : {}),
    ...(eventMission !== undefined ? { eventMission } : {}),
    ...(placedDilemma ? { placedDilemma } : {}),
    ...(offer.row.byHand ? { byHand: offer.row.byHand } : {}),
    turn: table.turn,
    segment: table.segment,
  };
  // Between the actions of a dilemma in progress, a prevent with no instructions of its own nests in the dilemma's entry, as an
  // attempt ability's use does, so the dilemma keeps one entry. Before its first action it keeps its own entry.
  // Its interrupt has no entry of its own to answer, so it leaves at once.
  const snapshot = start.attempt?.revealSnapshot;
  if (preventing && !triggerPlayerSteps(offer.row).length && snapshot?.applied?.length) {
    const { kind: _kind, turn: _turn, segment: _segment, ...use } = entry;
    const left = interrupt ? finishResolving(table, interrupt.id, !!offer.row.removeFromGame) : table;
    const nested = withDilemmaPart(state, snapshot.dilemmaId, left, (e) => ({
      ...e,
      uses: [
        ...(e.uses ?? []),
        {
          ...use,
          at: {
            ops: (Array.isArray(e.ops) ? e.ops : []).map((o) => o.cards.length),
            selected: e.selected?.length ?? 0,
            checks: e.checks?.length ?? 0,
          },
        },
      ],
    }));
    if (nested) return nested;
  }
  // The trigger is in progress from its take (#2220) while its row has a stage the player runs; one with none ends
  // with its take, and leaves the trigger in progress of the interrupt it answers as it is (#2675).
  const inProgress = hasStage ? { entry: state.log.length, target: { ...action.target }, card: entry.card, steps: [] } : undefined;
  let next: GameState = {
    table: inProgress ? withTriggerInProgress(table, inProgress) : table,
    log: [...state.log, entry],
    undo: [...state.undo, state.table],
    redo: [],
  };
  // The stages that need no input, in order, each amending the entry, unless the responses to the play of the interrupt
  // it played come first (#2596): `withResolvingSettled` runs them once those are done.
  next = withNoInputStages(next, action, true);
  // The roll of the "if you cannot" branch that a mark on the pending action reaches (#2869), as a prevent's (#2077).
  const attempt = next.table.attempt;
  if (
    offer.event.kind === 'aboutTo' &&
    offer.row.steps.some((s) => s.kind === 'forbid') &&
    attempt?.revealSnapshot &&
    Array.isArray(action.picks) &&
    action.picks.every(isNames)
  ) {
    const picks = action.picks.map((p) => [...p]);
    next = { ...next, table: { ...next.table, attempt: { ...attempt, revealSnapshot: { ...attempt.revealSnapshot, picks } } } };
  }
  // A 3.g response (#2185) that stopped or killed personnel about to face the dilemma: they do not face it, so the
  // reveal snapshot takes the group it leaves, with the roll the page made again over it (`withFaceRolls`).
  if (offer.event.kind === 'aboutToFaceDilemma') next = { ...next, table: withFacingGroup(next.table, action.picks) };
  return next;
}

/**
 * The stages of the trigger in progress that need no input (#1904), run in order, each recorded as the trigger's: the
 * shuffle order and the kills that `input`, the `useTrigger` action, carries. They wait while the effect subject is
 * another, such as the window of the play of the interrupt the trigger played (#2596). `fresh`, at the take, runs them
 * only while the trigger's entry is the last of the log; once a window closes, only from the first stage, so a stage the
 * player ran is never followed by one run here.
 */
export function withNoInputStages(
  state: GameState,
  input: { order?: string[]; ids?: string[]; roll?: number } = {},
  fresh = false,
): GameState {
  let next = state;
  for (let ran = 0; ; ran++) {
    const pending = pendingTriggerOf(next);
    if (!pending || !stageNeedsNoInput(pending.stage) || placeWaitsForShip(next.table, pending.stage.lead, next.log[pending.entry])) break;
    if (fresh ? pending.entry !== next.log.length - 1 : pending.steps.length !== ran) break;
    const subject = effectSubjectOf(next);
    if (subject?.kind !== 'trigger' || subject.pending.entry !== pending.entry) break;
    const stageInput =
      (pending.stage.steps.some((s) => s.kind === 'shuffle') || pending.stage.lead.kind === 'unrevealedDilemma') && input.order
        ? { order: input.order }
        : pending.stage.lead.kind === 'kill' && input.ids
          ? { ids: input.ids }
          : // A random stop (#2960, Tolian Soran) takes the roll of the take.
            pending.stage.lead.kind === 'stop' && pending.stage.lead.of.kind === 'randomPresent' && input.roll !== undefined
            ? { roll: input.roll }
            : {};
    const stage = runStage(next, { kind: 'trigger', pending, stage: pending.stage }, stageInput);
    if (!stage) break;
    next = withTriggerSteps(next, pending, [stage.record], stage.table);
  }
  return next;
}

/**
 * The table with its reveal snapshot's group taken again from the attempting row (#2185), after a 3.g response stopped
 * or killed some of it, and `picks`, the roll the page made over the group left (`withFaceRolls`), in place of the
 * reveal's. The label, the kept roll and the Resolve then read the group after 3.g. The table as it is when the group
 * did not change.
 */
function withFacingGroup(table: TableState, picks: string[][] | undefined): TableState {
  const attempt = table.attempt;
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || !snapshot || snapshot.resolved) return table;
  const personnel = revealSnapshotOf(table, snapshot.dilemmaId).personnel;
  const same =
    personnel.length === snapshot.personnel.length &&
    personnel.every((p, i) => p.id === snapshot.personnel[i].id && p.stopped === snapshot.personnel[i].stopped);
  if (same) return table;
  const { picks: _rolled, ...rest } = snapshot;
  const kept = Array.isArray(picks) && picks.every(isNames) ? { picks: picks.map((p) => [...p]) } : {};
  return { ...table, attempt: { ...attempt, revealSnapshot: { ...rest, personnel, ...kept } } };
}

/**
 * The table after the cost of an attempt ability (#3023), without the personnel the cost took out of the attempting group
 * in the reveal snapshot's group: a personnel killed for John Frederick Paxton Man of His Word's "kill your [SF] Dissident
 * personnel present" faces the dilemma no more, so no choice or selection of it names him. Only before the dilemma's first
 * action, and never one a kept roll or the recorded choice names already: that selection was made, and the Resolve finds
 * its action done.
 */
function withoutFacingTakenByCost(before: TableState, after: TableState): TableState {
  const attempt = after.attempt;
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || !snapshot || snapshot.resolved || snapshot.applied?.length) return after;
  const inGroup = (t: TableState) => new Set((attemptingGroupOf(t)?.cards ?? []).map((c) => c.id));
  const was = inGroup(before);
  const is = inGroup(after);
  const named = new Set([...(snapshot.picks ?? []).flat(), ...(snapshot.chosen ?? [])]);
  // One the cost stopped (#3018, Rudolph Ransom Devious Captain's "stop this personnel") is stopped in the snapshot too, so
  // the dilemma neither selects him nor counts his skills: "Remove stopped personnel from the mission attempt" (Execute Orders, p. 11).
  const stoppedIn = (t: TableState) => new Set((attemptingGroupOf(t)?.cards ?? []).flatMap((c) => (c.stopped ? [c.id] : [])));
  const wasStopped = stoppedIn(before);
  const isStopped = stoppedIn(after);
  const stops = (p: { id: string; stopped: boolean }) => !p.stopped && isStopped.has(p.id) && !wasStopped.has(p.id) && !named.has(p.id);
  const kept = snapshot.personnel.filter((p) => !was.has(p.id) || is.has(p.id) || named.has(p.id));
  if (kept.length === snapshot.personnel.length && !kept.some(stops)) return after;
  const personnel = kept.map((p) => (stops(p) ? { ...p, stopped: true } : p));
  return { ...after, attempt: { ...attempt, revealSnapshot: { ...snapshot, personnel } } };
}

// The skip of a trigger offer (#1904): one `triggerSkipped` entry, which changes no card. Since #2006 only an offer of
// the response window (`offerInWindow`) is used or skipped: an optional one waits for the mandatory ones.
export function triggerSkipState(state: GameState, action: { target: TriggerTarget }): GameState {
  const offer = offerInWindow(state, action.target);
  if (!offer || !offerSkippable(offer)) return state;
  const entry: RecordEntry = {
    kind: 'triggerSkipped',
    target: { ...action.target },
    card: offerCardOf(offer),
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// A Pass (#2006): the optional offers of the window that show as chips, skipped in one `triggersPassed` entry, which one undo takes back.
// Refused while a mandatory response stands, or with no offer.
export function triggersPassState(state: GameState): GameState {
  // An offer that shows as a badge on its card (#3115) is not among the chips Pass answers.
  const pass = (triggerWindowOf(state)?.pass ?? []).filter((o) => !showsOnItsCard(state.table, o));
  if (!pass.length) return state;
  const entry: RecordEntry = {
    kind: 'triggersPassed',
    targets: pass.map((o) => ({ ...o.target })),
    cards: pass.map(offerCardOf),
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

/**
 * A step that declines the optional offers of its moment (#3138): "An optional offer never blocks the player's next
 * step." With no offer of the moment (`offersOf`), the step applies as before. While a mandatory one stands
 * (`stepHeldBy`), it is refused. Otherwise the step declines the optional offers of the window, as Pass does
 * (`triggersPassState`), and applies on the table the Pass leaves. The Pass is not an entry of its own: its targets go
 * on the step's first entry, as `declined`, so one undo takes back the decline and the step, and the offers stand
 * again. A press declines one stage only: when the decline leaves a later stage of the moment, the press is the Pass
 * alone, and the next press goes on. `step` must apply on a state with no offer of the moment.
 */
export function declinedStepState(
  state: GameState,
  offersOf: (state: GameState) => TriggerOffer[],
  step: (state: GameState) => GameState,
): GameState {
  if (!offersOf(state).length) return step(state);
  if (stepHeldBy(state, offersOf)) return state;
  const passed = triggersPassState(state);
  if (passed === state) return state;
  if (offersOf(passed).length) return passed;
  const next = step(passed);
  if (next === passed) return state;
  const pass = passed.log[passed.log.length - 1];
  const added = next.log.slice(passed.log.length);
  if (pass.kind !== 'triggersPassed' || !added.length || next.log[passed.log.length - 1] !== pass) return next;
  // The step's entries follow the Pass, which leaves the log: no entry of the step points at an entry after its own.
  const [first, ...rest] = added;
  const declined = {
    targets: [...(first.declined?.targets ?? []), ...pass.targets],
    cards: [...(first.declined?.cards ?? []), ...pass.cards],
  };
  return {
    table: next.table,
    log: [...state.log, { ...first, declined }, ...rest],
    undo: [...state.undo, ...next.undo.slice(passed.undo.length)],
    redo: next.redo,
  };
}

// The use of an attempt ability (#1835): its change goes on `Attempt.timed`, for the rest of the attempt, in one
// `attemptAbilityUsed` entry, which one undo takes back. Refused unless the table offers it. A use in the
// `facingDilemma` window (#1956) keys its change to the faced dilemma, so the change ends with that dilemma. A
// `gain` use (#1958, #2331) needs a skill among `gainSkillOptionsOf` of its target, and its change holds that skill.
// A `modify` instruction `by: 'discardedCost'` (#2085) multiplies its numbers by the printed cost of the cards the cost moved
// to the discard pile, from the hand or from in play (#2599). A `replace` use (#2085) needs a `replacementId` among `replaceOptionsOf`, and
// changes the table with `replacedTable`, after the cost. An `examine` use (#2194, #2307) changes nothing on the
// table: it records the id of the face-down top card, never its name, for the page's examine and the 3.b ban.
// An interrupt of the hand whose play a response answers (#2675) has a state in progress: the use is its play alone,
// and its change applies when the window of its play closes (`withAttemptAbilityResolved`).
export function attemptAbilityUseState(
  state: GameState,
  action: {
    id: string;
    index: number;
    targetId?: string;
    skill?: string;
    gains?: string[];
    ids?: string[];
    picks?: string[][];
    option?: number;
    replacementId?: string;
    handIds?: string[];
    requirementSkill?: string;
    revealPicks?: string[][];
  },
): GameState {
  const offer = attemptAbilitiesOf(state).find(
    (o) =>
      o.id === action.id &&
      o.ability.index === action.index &&
      (action.targetId !== undefined ? o.targetId === action.targetId : !targetsChosenPersonnel(o.ability)),
  );
  const attempt = state.table.attempt;
  if (!offer || !attempt) return state;
  // The picks of the gain steps that gain on this table (#2331, #2398), one key each, in order; `skill` is the one key
  // of an action from before #2398.
  const gainSteps = valuePickStepsOf(offer.ability).filter((st) => gainStepActive(state.table, st));
  const keys: unknown[] = Array.isArray(action.gains) ? action.gains : action.skill !== undefined ? [action.skill] : [];
  if (keys.length !== gainSteps.length) return state;
  // A gain read after the cost (#2563, `deferredGain`) is checked on the paid table below.
  if (
    !gainSteps.every(
      (st, i) => deferredGain(st) || gainOptionsOf(state.table, st, offer.targetId, undefined, offer.id).some((o) => o.key === keys[i]),
    )
  )
    return state;
  const replace = replaceStepOf(offer.ability);
  // An `exchange` (#2921) takes its pick in the same field: a personnel at another mission among `exchangeOptionsOf`,
  // or a card beneath a mission among `handExchangeOptionsOf`, for exactly its count of distinct cards of the hand.
  const exchange = presentExchangeOf(offer.ability);
  const handExchange = handExchangeOf(offer.ability);
  if (!!(replace || exchange || handExchange) !== (action.replacementId !== undefined)) return state;
  const replacement = replace
    ? replaceOptionsOf(state.table, replace).find((c) => c.id === action.replacementId)
    : exchange
      ? exchangeOptionsOf(state.table, exchange, findInstanceAnywhere(state.table, offer.targetId)?.instance).find(
          (c) => c.id === action.replacementId,
        )
      : handExchange
        ? handExchangeOptionsOf(state.table, handExchange).find((c) => c.id === action.replacementId)
        : undefined;
  if ((replace || exchange || handExchange) && !replacement) return state;
  const handIds = Array.isArray(action.handIds) ? action.handIds : undefined;
  if (!!handExchange !== (handIds !== undefined)) return state;
  if (
    handExchange &&
    handIds &&
    (new Set(handIds).size !== handExchange.original.count ||
      handIds.length !== handExchange.original.count ||
      !handIds.every((id) => state.table.hand.some((c) => c.id === id)))
  )
    return state;
  // A change of the faced dilemma's requirements (#2400) needs the player's pick of a skill they name.
  const requirement = requirementSkillReplaceOf(offer.ability);
  // So does a subtraction of a level of a skill (#2977), of one named at enough levels.
  const subtract = requirementSubtractOf(offer.ability);
  const facedNow = facedDilemmaOf(state.table);
  if (!!(requirement || subtract) !== (action.requirementSkill !== undefined)) return state;
  if (requirement && (!facedNow || !requirementSkillOptionsOf(state.table).includes(action.requirementSkill!))) return state;
  if (subtract && (!facedNow || !requirementSubtractOptionsOf(state.table, subtract).includes(action.requirementSkill!))) return state;
  // Its attribute form (#2609) takes no pick: the faced dilemma's requirements must total an attribute it replaces.
  const requirementAttributes = requirementAttributesReplaceOf(offer.ability);
  if (requirementAttributes && (!facedNow || !requirementPickable(state.table, offer.ability))) return state;
  // So does a change of each attribute requirement by a number (#2919, Sinaren).
  if (requirementModifyOf(offer.ability) && (!facedNow || !requirementPickable(state.table, offer.ability))) return state;
  // The cost (#1957) is paid first, on the table the entry's one undo snapshot covers.
  const cost = offer.ability.cost ?? [];
  // A random step (#2641) takes the card the page rolled (`withShuffleOrders`).
  const paid = costPaid(state.table, cost, offer.id, offer.name, (t) => attemptingGroupOf(t)?.cards, action, {
    targetId: offer.targetId,
    randomOf: (t, step) => attemptRandomCandidatesOf(t, step, offer.id),
  });
  if (!paid || !paid.table.attempt) return state;
  // An interrupt's use plays it from the hand (#2398), as a trigger's does (#2083): "An interrupt is a card representing
  // an important occurrence, which you destroy (place in your discard pile) after you play it." (Types of Cards ›
  // Interrupt, p. 5) It passes through the resolving zone (#2595). When nothing answers its play, it goes in and out in
  // this action, and its change applies here; else it waits there for the window of its play (#2675). One a `playFrom`
  // row opens (#2517) is played from the card it is placed on.
  const afterCost = withoutFacingTakenByCost(state.table, paid.table);
  const playedFrom = sourceOf(offer.ability) === 'hand' ? stillPlayedFrom(state.table, afterCost, offer.id) : null;
  const played = playedFrom !== null;
  const onPaid = onPaidOf(state.table, action);
  const costIds = Array.isArray(action.picks) ? action.picks.flat() : (action.ids ?? []);
  const choices: AttemptAbilityChoices = {
    index: offer.ability.index,
    targetId: offer.targetId,
    targetName: offer.targetName,
    gains: keys as string[],
    costIds,
    discardedCost: discardedCostOf(state.table, paid.table, costIds),
    ...(onPaid ? { onPaid } : {}),
    ...(replacement ? { replacementId: replacement.id } : {}),
    ...(handIds ? { handIds: [...handIds] } : {}),
    ...(action.requirementSkill !== undefined ? { requirementSkill: action.requirementSkill } : {}),
    ...(Array.isArray(action.revealPicks) ? { revealPicks: action.revealPicks.map((p) => [...p]) } : {}),
  };
  const faced = windowOf(offer.ability) === 'facingDilemma' ? facedDilemmaOf(state.table) : undefined;
  // The play's own fields, which the entry of a play alone holds too.
  const playFields = {
    id: offer.id,
    card: offer.name,
    ability: offer.ability.index,
    // For a delayed row that acts on the target (#2815).
    ...(triggerRowsOf(offer.ability.title).some((r) => r.afterAbility === offer.ability.index && namesEventSubject(r))
      ? { targetId: offer.targetId }
      : {}),
    ...(played ? { played: 'discarded' as const } : {}),
    ...(playedFrom?.from === 'on' ? { playedFrom: playedFrom.hostName } : {}),
    ...(killsAtEndOfTurn(offer.ability) ? { killAtEndOfTurn: true as const } : {}),
    ...(paid.record ? { cost: paid.record } : {}),
  };
  const inZone = played
    ? playIntoResolving(afterCost, offer.id, { entry: state.log.length }, { kind: 'attemptAbility', choices })
    : afterCost;
  // The change is read first, so a change the use could not make refuses it, even while it waits for its window.
  const change = attemptAbilityChange(state.table, played ? finishResolving(inZone, offer.id, false) : afterCost, offer, choices);
  if (!change) return state;
  if (played) {
    const waiting: GameState = {
      table: inZone,
      log: [
        ...state.log,
        {
          kind: 'attemptAbilityUsed',
          ...playFields,
          target: offer.targetName,
          changes: {},
          awaiting: true,
          ...(faced ? { dilemmaId: faced.id, dilemma: faced.card ? cardDisplayName(faced.card) : faced.id } : {}),
          turn: inZone.turn,
          segment: inZone.segment,
        },
      ],
      undo: [...state.undo, state.table],
      redo: [],
    };
    // The change waits for the responses to its play (#2675).
    if (playWindowOpen(waiting)) return waiting;
  }
  const { table } = change;
  const entry: Extract<RecordEntry, { kind: 'attemptAbilityUsed' }> = {
    kind: 'attemptAbilityUsed',
    ...playFields,
    ...change.fields,
    turn: table.turn,
    segment: table.segment,
  };
  // A use between the actions of a dilemma in progress (#2069) nests in its entry, with the place it fell at. A use
  // before the first action, or outside a bot Resolve, keeps its own entry.
  const snapshot = state.table.attempt?.revealSnapshot;
  if (snapshot?.applied?.length && resolvableSnapshot(state.table, snapshot.dilemmaId)) {
    const { kind: _kind, turn: _turn, segment: _segment, ...use } = entry;
    const nested = withDilemmaPart(state, snapshot.dilemmaId, table, (e) => ({
      ...e,
      uses: [
        ...(e.uses ?? []),
        {
          ...use,
          at: {
            ops: (Array.isArray(e.ops) ? e.ops : []).map((o) => o.cards.length),
            selected: e.selected?.length ?? 0,
            checks: e.checks?.length ?? 0,
          },
        },
      ],
    }));
    if (nested) return nested;
  }
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

/**
 * The change of an attempt ability from the hand once the window of its play closes (#2675): the top resolving card
 * `own`, which its use's record drives (`ResolvingDriver` 'attemptAbility'), leaves the zone, and its change applies
 * with the player's choices of the use, read on the table as it is now: the amounts, the personnel it names and the
 * faced dilemma. A target that has left the attempting group, or an attempt that has ended, gets no change. Its record
 * is an `attemptAbilityEffect` entry of its own, which one undo takes back, apart from the play.
 */
export function withAttemptAbilityResolved(state: GameState, own: ResolvingInProgress): GameState {
  if (own.driver?.kind !== 'attemptAbility' || !own.use) return state;
  const { choices } = own.driver;
  const used = state.log[own.use.entry];
  const name = used?.kind === 'attemptAbilityUsed' ? used.card : cardName(state.table, own.id);
  const ability = attemptAbilitiesOfTitle(name).find((a) => a.index === choices.index);
  const left = finishResolving(state.table, own.id, false);
  if (left === state.table) return state;
  const source = { id: own.id, name, ability: ability!, targetId: choices.targetId, targetName: choices.targetName };
  const change =
    ability && targetStays(state.table, own.id, choices.targetId) ? attemptAbilityChange(state.table, left, source, choices) : null;
  const entry: RecordEntry = {
    kind: 'attemptAbilityEffect',
    entry: own.use.entry,
    id: own.id,
    card: name,
    ability: choices.index,
    ...(change ? change.fields : { target: choices.targetName, changes: {}, noChange: true as const }),
    turn: left.turn,
    segment: left.segment,
  };
  return { table: change?.table ?? left, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Whether the target `targetId` of an attempt ability's change is still there to take it (#2675): the interrupt itself
// (an `involved` change), a member of the attempting group or its ship, or the faced dilemma.
function targetStays(table: TableState, sourceId: string, targetId: string): boolean {
  if (targetId === sourceId) return !!table.attempt;
  const group = attemptingGroupOf(table);
  return !!group && (group.cards.some((c) => c.id === targetId) || group.ship?.id === targetId || facedDilemmaOf(table)?.id === targetId);
}

// The fields of an attempt ability's change on its entry (#2675): what `attemptAbilityChange` records.
type AttemptChangeFields = Omit<AttemptAbilityUse, 'id' | 'card' | 'ability' | 'played' | 'playedFrom' | 'killAtEndOfTurn' | 'cost'>;

/**
 * The change of an attempt ability (#1835) on `base`, the table its cost and its play left, with the player's
 * `choices`, and the fields its entry records; null when it cannot be made. The amounts, the personnel it names, the
 * ship of its target and the faced dilemma are read on `on`: the table before the use, or the table as it is when the
 * window of an interrupt's play closes (#2675).
 */
function attemptAbilityChange(
  on: TableState,
  base: TableState,
  offer: { id: string; name: string; ability: AttemptAbility; targetId: string; targetName: string },
  choices: AttemptAbilityChoices,
): { table: TableState; fields: AttemptChangeFields } | null {
  const faced = windowOf(offer.ability) === 'facingDilemma' ? facedDilemmaOf(on) : undefined;
  const facedNow = facedDilemmaOf(on);
  const examine = examineStepOf(offer.ability);
  const examined = examine ? examinedByAbility(on, examine) : undefined;
  const step = modifyStepOf(offer.ability);
  const modified = step ? resolvedChanges(step, on, choices.discardedCost, choices.onPaid ?? 0) : {};
  // An `involved` change (#2401) goes to each personnel the ability names, read before the use; any other to the target.
  // A gain to `involved` (#2564, Interlink Module's "each of your Borg") goes to each of them too.
  // A lose to `involved` (#2610, Reconfigure's "that [Bor] personnel and each [Bor] personnel present") too.
  const involved =
    step?.target === 'involved' || valuePickStepsOf(offer.ability).some((g) => g.target === 'involved')
      ? involvedOf(on, offer.ability, offer.id).map((c) => c.id)
      : undefined;
  // Each gain's value, read on the table the cost left (#2398): a copy of the cost's card reads the card it took. A
  // named lose's (#2610) is one of these picks.
  const gainSteps = valuePickStepsOf(offer.ability).filter((st) => gainStepActive(on, st));
  if (gainSteps.length !== choices.gains.length) return null;
  const gained: { option: GainOption; until: GainUntil; involved?: true }[] = [];
  for (const [i, st] of gainSteps.entries()) {
    const options = gainOptionsOf(base, st, offer.targetId, choices.costIds, offer.id);
    // A copy of the cost's card that has no skill (#3016, a discarded personnel with none) gives nothing: the cost is
    // paid, and the use goes on with no gain, its key empty as the page sends it.
    if (deferredGain(st) && !options.length && choices.gains[i] === '') continue;
    const option = options.find((o) => o.key === choices.gains[i]);
    if (!option) return null;
    gained.push({ option, until: gainUntilOf(offer.ability, st), ...(st.target === 'involved' ? { involved: true as const } : {}) });
  }
  // The change and each gain (#2331, #2398) on the set primitive, each until its end.
  let changed: TableState = base;
  const set = (
    changes: Partial<Record<AmountQuantity, number>>,
    more: {
      skills?: string[];
      keywords?: string[];
      losesSkills?: true;
      lostSkills?: string[];
      lostKeywords?: string[];
      reducedSkills?: string[];
      species?: string;
    },
    until: GainUntil,
    targetId = offer.targetId,
  ) => {
    if (
      !Object.keys(changes).length &&
      !more.skills?.length &&
      !more.keywords?.length &&
      !more.losesSkills &&
      !more.lostSkills?.length &&
      !more.lostKeywords?.length &&
      !more.reducedSkills?.length &&
      !more.species
    )
      return;
    changed = setUntil(
      changed,
      {
        title: offer.ability.title,
        sourceId: offer.id,
        targetId,
        changes: { ...changes },
        ...(more.skills?.length ? { skills: [...more.skills] } : {}),
        ...(more.keywords?.length ? { keywords: [...more.keywords] } : {}),
        ...(more.losesSkills ? { losesSkills: true as const } : {}),
        ...(more.lostSkills?.length ? { lostSkills: [...more.lostSkills] } : {}),
        ...(more.lostKeywords?.length ? { lostKeywords: [...more.lostKeywords] } : {}),
        ...(more.reducedSkills?.length ? { reducedSkills: [...more.reducedSkills] } : {}),
        ...(more.species ? { species: more.species } : {}),
        ...(until === 'dilemma' && faced ? { untilDilemma: faced.id } : {}),
      },
      until === 'turn',
    );
  };
  // The gains first, then the change, to each personnel it names for an `involved` one (#2401).
  for (const { option, until, involved: each } of gained) {
    const more = {
      skills: option.skills,
      keywords: option.keywords,
      lostSkills: option.lostSkills,
      lostKeywords: option.lostKeywords,
      reducedSkills: option.reducedSkills,
      species: option.species,
    };
    if (each && involved) for (const id of involved) set(option.changes, more, until, id);
    else set(option.changes, more, until);
  }
  // A change lasts its own `until` (#2399, Common Enemy's "until the end of this mission attempt"), else its window's.
  const modifiedUntil = step ? stepUntilOf(offer.ability, step) : 'attempt';
  // A change of the ship the chosen personnel is aboard (#2563, Helping Hand) goes to that ship.
  const shipOfTarget =
    step?.target === 'chosenPersonnelShip'
      ? on.missions.flatMap((m) => m.ships).find((sh) => (sh.crew ?? []).some((c) => c.id === offer.targetId))
      : undefined;
  if (step?.target === 'chosenPersonnelShip' && !shipOfTarget) return null;
  if (involved && step?.target === 'involved') for (const id of involved) set(modified, {}, modifiedUntil, id);
  else set(modified, {}, modifiedUntil, shipOfTarget?.id ?? offer.targetId);
  // The verb lose (#2399, Stricken Dumb): all the target's skills, until its end.
  const lose = loseStepOf(offer.ability);
  if (lose?.of === 'allSkills') set({}, { losesSkills: true }, stepUntilOf(offer.ability, lose));
  // The verb replace on the faced dilemma's requirements (#2400): a change keyed to that dilemma, until its end.
  // Its attribute form (#2609) takes no pick.
  const requirement = requirementSkillReplaceOf(offer.ability);
  const requirementAttributes = requirementAttributesReplaceOf(offer.ability);
  // Sinaren's "reduce each attribute requirement of that dilemma by 2" (#2919): a change by a number, until its end.
  const requirementModify = requirementModifyOf(offer.ability);
  // A subtraction of one level of the picked skill (#2977), until its end.
  const requirementSubtract = requirementSubtractOf(offer.ability);
  const replaced =
    requirement && facedNow && choices.requirementSkill !== undefined
      ? { skill: choices.requirementSkill, with: requirement.with.skill, level: requirement.with.level }
      : requirementSubtract && facedNow && choices.requirementSkill !== undefined
        ? { subtract: choices.requirementSkill }
        : requirementAttributes && facedNow
          ? { attributes: [...requirementAttributes.of.attributes], with: requirementAttributes.with.attribute }
          : requirementModify && facedNow
            ? { reduceAttributes: requirementModify.amount }
            : undefined;
  if (replaced && facedNow) {
    changed = setUntil(changed, {
      title: offer.ability.title,
      sourceId: offer.id,
      targetId: facedNow.id,
      changes: {},
      requirement: replaced,
      untilDilemma: facedNow.id,
    });
  }
  // A change of who makes the faced dilemma's selections (#2528, Overrun): keyed to that dilemma, to the end of the
  // attempt ("This effect lasts until the end of the mission attempt."). The reveal's kept roll is taken again under the
  // new mode before the dispatch (`withShuffleOrders`), and the action carries it to the snapshot, so an undo restores
  // the old picks with the table and a reload rolls nothing.
  // Rousing Reminiscence's (#2524) lasts until that dilemma ends, and its cost reveals the personnel it names.
  const selection = selectionChangeStepOf(offer.ability);
  const revealed = selection && facedNow ? (selectionChangeRevealOf(on, selection) ?? []) : [];
  // A group's exclusion (#2981, `each`): each personnel of the group, read before the change, one change each.
  const excludedGroup = selection?.each && facedNow ? excludedGroupOf(on, offer.id, offer.ability) : undefined;
  if (selection && facedNow) {
    // Dereth Determined Honatta's (#2919) lasts "until the end of this turn", on the table's `turnTimed`, so it reaches
    // every dilemma faced this turn (`faceExcludedOf`).
    for (const excluded of excludedGroup ?? [selection.to === 'excludeChosen' ? offer.targetId : undefined])
      changed = setUntil(
        changed,
        {
          title: offer.ability.title,
          sourceId: offer.id,
          targetId: facedNow.id,
          changes: {},
          selection: selection.to,
          // Shrouded in Light's (#2611) leaves the chosen personnel out of that dilemma's random selections.
          ...(excluded !== undefined ? { excluded } : {}),
          ...(selection.until === 'dilemma' ? { untilDilemma: facedNow.id } : {}),
        },
        selection.until === 'turn',
      );
    const kept = changed.attempt?.revealSnapshot;
    if (kept && kept.dilemmaId === facedNow.id && choices.revealPicks) {
      const { picks: _old, ...rest } = kept;
      const revealSnapshot = choices.revealPicks.length ? { ...rest, picks: choices.revealPicks.map((p) => [...p]) } : rest;
      changed = { ...changed, attempt: { ...changed.attempt!, revealSnapshot } };
    }
  }
  const changes = [modified, ...gained.map((g) => g.option.changes)].reduce<Partial<Record<AmountQuantity, number>>>((sum, c) => {
    for (const [q, n] of Object.entries(c) as [AmountQuantity, number][]) sum[q] = (sum[q] ?? 0) + n;
    return sum;
  }, {});
  // The values a named lose took (#2610), by the words of its pick: "Navigation", "Drone (keyword)".
  const lost = gained.flatMap((g) =>
    g.option.lostSkills?.length || g.option.lostKeywords?.length || g.option.reducedSkills?.length ? [g.option.key] : [],
  );
  const skills = gained.flatMap((g) => g.option.skills);
  const keywords = gained.flatMap((g) => g.option.keywords);
  const from = gained.flatMap((g) => (g.option.from ? [g.option.from] : []));
  const species = gained.find((g) => g.option.species)?.option.species;
  // One skill and nothing more keeps the record of a `skillItHas` gain from before #2398.
  const oneSkill = skills.length === 1 && !keywords.length && !from.length && gained.every((g) => !Object.keys(g.option.changes).length);
  const untils = new Set([
    ...gained.map((g) => g.until),
    ...(step && Object.keys(modified).length ? [modifiedUntil] : []),
    ...(lose ? [stepUntilOf(offer.ability, lose)] : []),
    ...(selection?.until === 'turn' && facedNow ? ['turn' as const] : []),
  ]);
  // An exchange (#2921) brings its card from another mission or from beneath a mission, a replace (#2085) from the
  // discard pile.
  const presentExchange = presentExchangeOf(offer.ability);
  const handExchange = handExchangeOf(offer.ability);
  const exchanging = !!presentExchange || !!handExchange;
  const replacement =
    choices.replacementId === undefined
      ? undefined
      : presentExchange
        ? exchangeOptionsOf(base, presentExchange, findInstanceAnywhere(base, offer.targetId)?.instance).find(
            (c) => c.id === choices.replacementId,
          )
        : handExchange
          ? handExchangeOptionsOf(base, handExchange).find((c) => c.id === choices.replacementId)
          : base.discard.find((c) => c.id === choices.replacementId);
  if (choices.replacementId !== undefined && !replacement) return null;
  const fromHand = handExchange ? (choices.handIds ?? []) : [];
  const afterReplace = !replacement
    ? changed
    : handExchange
      ? handExchangedTable(changed, fromHand, replacement.id)
      : presentExchange?.replacement.place.kind === 'commandedPersonnel'
        ? exchangedTable(changed, offer.targetId, replacement.id)
        : replacedTable(changed, offer.targetId, replacement.id, presentExchange?.replacement.place.kind === 'hand' ? 'hand' : 'discard');
  if (!afterReplace) return null;
  // The place after the change (#2665, Discreet Inquiry's "Place the revealed personnel on top of your deck"): the cards
  // the cost revealed, which a reveal leaves in the hand, to the top of the draw deck, the first picked on top. A card
  // that has left the hand since stays where it is.
  const place = placeStepOf(offer.ability);
  const placed = place ? choices.costIds.filter((id) => afterReplace.hand.some((c) => c.id === id)) : [];
  const afterPlace = [...placed]
    .reverse()
    .reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'top' }), afterReplace);
  // The score after the change (#2919): "then lose 5 points for each mission you have completed", counted as an order's
  // score instruction (`scoreStepPoints`). The record keeps the points the score lost, after the clamp at 0.
  const scoreStep = scoreStepOf(offer.ability);
  const delta = scoreStep ? scoreStepPoints(afterPlace, scoreStep) : 0;
  const table = delta ? tableReducer(afterPlace, { type: 'adjustScore', delta }) : afterPlace;
  const lostPoints = delta < 0 ? afterPlace.score - table.score : undefined;
  // The personnel the cost chose (#3018), unstopped: they join the attempt, and they face the dilemma already revealed.
  const unstopped = unstopsCostCards(offer.ability)
    ? choices.costIds.filter((id) => findInstanceAnywhere(table, id)?.instance.stopped === true)
    : [];
  const afterUnstop = unstopped.length ? withJoinedFacing(setStatus(table, unstopped, { stopped: false }), unstopped) : table;
  // "Prevent one of your personnel present from being stopped by dilemmas until the end of this turn" (#3018), the change
  // the instructions' forbid sets (`runForbid`).
  const kept = forbidsStopOfCostCards(offer.ability) ? choices.costIds : [];
  const done = kept.reduce(
    (t, targetId) =>
      setUntil(t, { title: offer.ability.title, sourceId: offer.id, targetId, changes: {}, cannotBeStoppedByDilemmas: true }, true),
    afterUnstop,
  );
  return {
    table: done,
    fields: {
      // A change of the ship the chosen personnel is aboard (#2563) names that ship.
      target: shipOfTarget ? cardName(on, shipOfTarget.id) : offer.targetName,
      changes: { ...changes },
      ...(involved ? { changed: involved.map((id) => cardName(on, id)) } : {}),
      ...(excludedGroup ? { changed: excludedGroup.map((id) => cardName(on, id)) } : {}),
      ...(oneSkill ? { skill: skills[0] } : skills.length ? { skills } : {}),
      ...(keywords.length ? { keywords } : {}),
      ...(lose?.of === 'allSkills' ? { lostSkills: true as const } : {}),
      ...(species ? { species } : {}),
      ...(lost.length ? { lost } : {}),
      ...(replaced ? { requirement: { ...replaced } } : {}),
      ...(selection && facedNow ? { selection: selection.to } : {}),
      ...(revealed.length ? { revealed: revealed.map((id) => cardName(on, id)) } : {}),
      ...(from.length ? { from } : {}),
      ...(untils.has('turn') ? { untilTurnEnd: true as const } : untils.has('attempt') && faced ? { untilAttempt: true as const } : {}),
      ...(faced ? { dilemmaId: faced.id, dilemma: faced.card ? cardDisplayName(faced.card) : faced.id } : {}),
      // The examined card by its id alone (#2194); the bottom one (#2618) beside the faced dilemma's id.
      ...(examined && examinesBottomDilemma(offer.ability)
        ? { examinedId: examined.id, examinedBottom: true as const }
        : examined
          ? { dilemmaId: examined.id, examinedTop: true as const }
          : {}),
      ...(replacement ? { replacement: replacement.card ? cardDisplayName(replacement.card) : replacement.id } : {}),
      ...(replacement && exchanging ? { exchanged: true as const } : {}),
      ...(fromHand.length ? { fromHand: fromHand.map((id) => cardName(base, id)) } : {}),
      ...(placed.length ? { placedOnTop: placed.map((id) => cardName(base, id)) } : {}),
      ...(lostPoints !== undefined ? { lostPoints } : {}),
      ...(unstopped.length ? { unstopped: unstopped.map((id) => cardName(base, id)) } : {}),
      ...(kept.length ? { cannotBeStopped: kept.map((id) => cardName(base, id)) } : {}),
    },
  };
}

// The numbers of a `modify` instruction as the use applies them: as written, times `discardedCost`, the printed cost of the
// cards the use's cost discarded (#2085), or times the cards of the core that pass its test, at most its `max` (#2401),
// read on `table`; a `ModifyWhen` (#2642) multiplies it by its `times` while its condition holds there; `cardsOnPaid`
// (#2799) by `onPaid`, the cards that were on the cards the cost took.
function resolvedChanges(
  step: ModifyStep,
  table: TableState,
  discardedCost: number,
  onPaid: number,
): Partial<Record<AmountQuantity, number>> {
  const by = step.by;
  if (by === undefined) return { ...step.changes };
  if (by === 'discardedCost') return Object.fromEntries(Object.entries(step.changes).map(([q, d]) => [q, (d ?? 0) * discardedCost]));
  const [n, max] =
    'when' in by
      ? [by.when.holds(tableViewOf(table)) ? by.times : 1, undefined]
      : 'perCoreCard' in by
        ? [table.core.filter((c) => downloadTakes({ test: by.perCoreCard }, c.card)).length, by.max]
        : 'differentAffiliations' in by
          ? [differentAffiliationsPresent(table), by.max]
          : 'facedDilemma' in by
            ? [facedDilemmaCostOf(table), undefined]
            : 'cardsOnPaid' in by
              ? [onPaid, by.max]
              : [shipAttributeOf(table, by.shipAttribute), undefined];
  const times = max === undefined ? n : Math.min(n, max);
  return Object.fromEntries(Object.entries(step.changes).map(([q, d]) => [q, (d ?? 0) * times]));
}

// The different affiliations among the personnel of the attempting group (#2399, Common Enemy's "count the number of
// different affiliations among your personnel present"), each of a multi-affiliation cell, by the printed cards. A
// stopped personnel is still present (Other Important Rules › Present, p. 13), so it counts.
function differentAffiliationsPresent(table: TableState): number {
  const cards = (attemptingGroupOf(table)?.cards ?? []).filter((c) => String(c.card?.type ?? '').toLowerCase() === 'personnel');
  return new Set(
    cards.flatMap((c) =>
      String(c.card?.affiliation ?? '')
        .toLowerCase()
        .split('/')
        .map((a) => a.trim())
        .filter(Boolean),
    ),
  ).size;
}

// An attribute of the ship the attempting group is aboard, as the table reads it (#2399, Relative Dimensions' "add that
// ship's Shields to his or her attributes"); 0 at a planet mission.
function shipAttributeOf(table: TableState, q: 'range' | 'weapons' | 'shields'): number {
  const ship = attemptingGroupOf(table)?.ship;
  if (!ship) return 0;
  return q === 'range' ? shipRangeOnTable(table, ship) : shipAttributesOnTable(table, ship)[q];
}

// The printed cost of the faced dilemma (#2599, He Speaks in Shale's "add that dilemma's cost to each of that
// personnel's attributes"); 0 with none faced. Glossary › attempting missions, 3.e–3.f (p. 16) deducts "the dilemma's
// cost" after the cost-modifying gametext, and the bot models no change to a dilemma's cost, so it is the printed one.
function facedDilemmaCostOf(table: TableState): number {
  const faced = facedDilemmaOf(table);
  return faced ? printedCostOf(faced) : 0;
}

// The cards that were on the cards a use's cost picked (#2799, Vorik Unflappable's "each card that was on that event"),
// on `before`, the table before the payment, as the cost of a destroy of the ability's own card counts them (#2554).
function onPaidOf(before: TableState, action: { ids?: string[]; picks?: string[][] }): number {
  const ids = Array.isArray(action.picks) ? action.picks.flat() : (action.ids ?? []);
  return ids.reduce((n, id) => n + (findInstanceAnywhere(before, id)?.instance.placedOn?.length ?? 0), 0);
}

// The printed cost of the cards that went to the discard pile of `after` from anywhere else of `before` (#2085): Mardel
// Overseer's "discard a personnel from hand to add his or her cost", from the hand, and Advanced Tactical Training's
// "destroy one of your events to add that event's cost" (#2599), from in play. The printed cost, with no modifier: "a
// cost modifier changes the cost of a play, not a card in play" (`PresentWith`). It is read at the use, as its cost is
// paid then, and kept in its choices (#2675). When the cost names its cards (`costIds`), only those count: the cards
// placed on a destroyed event go to the discard pile with it, but "that event's cost" is the event's alone (#3017).
function discardedCostOf(before: TableState, after: TableState, costIds: string[]): number {
  const already = new Set(before.discard.map((c) => c.id));
  const named = new Set(costIds);
  return after.discard.filter((c) => !already.has(c.id) && (named.size === 0 || named.has(c.id))).reduce((n, c) => n + printedCostOf(c), 0);
}

// A `replace` (#2085): the card `replacementId` leaves the discard pile and takes the place of `replacedId` in its away
// team or crew, unstopped, and `replacedId` goes to the discard pile. An exchange with a card of the hand or the discard
// pile (#2980) is the same move from `from`, and the original goes there. "Any effects that were about to happen to the
// original card are transferred to the replacement" (Glossary › replace, p. 19): every pending reference of the
// revealed dilemma's snapshot names the replacement, so the rest of its Resolve acts on it. Null when `replacedId` is
// in no group.
function replacedTable(
  table: TableState,
  replacedId: string,
  replacementId: string,
  from: 'discard' | 'hand' = 'discard',
): TableState | null {
  const replacement = table[from].find((c) => c.id === replacementId);
  if (!replacement) return null;
  const { notInPlay: _notInPlay, ...card } = { ...replacement, stopped: false };
  let found = false;
  // The replacement goes in right after the replaced card, which the `move` then takes out: its place.
  const joined = (cards: CardInstance[]): CardInstance[] =>
    cards.flatMap((c) => {
      if (c.id !== replacedId) return [c];
      found = true;
      return [c, { ...card, face: c.face }];
    });
  const missions = table.missions.map((slot) => ({
    ...slot,
    awayTeam: joined(slot.awayTeam),
    ships: slot.ships.map((ship) => (ship.crew ? { ...ship, crew: joined(ship.crew) } : ship)),
  }));
  if (!found) return null;
  const moved = tableReducer(
    { ...table, missions, [from]: table[from].filter((c) => c.id !== replacementId) },
    { type: 'move', id: replacedId, to: from },
  );
  return transferredTo(moved, replacedId, replacementId);
}

// An `exchange` of a personnel present (#2921): `originalId` of the attempting group and `replacementId` of another
// mission swap places in their away teams or crews, each as it was. "When one card is exchanged for another, any effects
// that were about to happen to the original card are transferred to the replacement" (Glossary › exchange, p. 17): the
// incoming one joins the attempt, and the revealed dilemma's snapshot names it (`transferredTo`). Null when either is
// in no group.
function exchangedTable(table: TableState, originalId: string, replacementId: string): TableState | null {
  const original = findInstanceAnywhere(table, originalId)?.instance;
  const replacement = findInstanceAnywhere(table, replacementId)?.instance;
  if (!original || !replacement) return null;
  let found = 0;
  const swapped = (cards: CardInstance[]): CardInstance[] =>
    cards.map((c) => (c.id === originalId ? (found++, replacement) : c.id === replacementId ? (found++, original) : c));
  const missions = table.missions.map((slot) => ({
    ...slot,
    awayTeam: swapped(slot.awayTeam),
    ships: slot.ships.map((ship) => (ship.crew ? { ...ship, crew: swapped(ship.crew) } : ship)),
  }));
  return found === 2 ? transferredTo({ ...table, missions }, originalId, replacementId) : null;
}

// An exchange of cards of the hand (#2921, Rom Professional Soldier): the card `replacementId` from beneath a mission into
// the hand, and the hand's cards `handIds` beneath that mission, both read before either move (Glossary › exchange,
// p. 17). Null when a card is gone or a move is refused.
function handExchangedTable(table: TableState, handIds: string[], replacementId: string): TableState | null {
  const slot = table.missions.findIndex((m) => m.underMission.some((c) => c.id === replacementId));
  if (slot < 0 || !handIds.every((id) => table.hand.some((c) => c.id === id))) return null;
  const took = moveCards(table, [replacementId], { to: 'hand' });
  return took && moveCards(took, handIds, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } });
}

// Every pending reference of the revealed dilemma's snapshot to `replacedId` names `replacementId` (Glossary › replace, p. 19, and
// › exchange, p. 17).
function transferredTo(moved: TableState, replacedId: string, replacementId: string): TableState {
  const snapshot = moved.attempt?.revealSnapshot;
  if (!snapshot || !moved.attempt) return moved;
  const rename = <T>(value: T): T =>
    (Array.isArray(value)
      ? value.map(rename)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rename(v)]))
        : value === replacedId
          ? replacementId
          : value) as T;
  const revealSnapshot = {
    ...snapshot,
    personnel: rename(snapshot.personnel),
    ...(snapshot.picks ? { picks: rename(snapshot.picks) } : {}),
    ...(snapshot.chosen ? { chosen: rename(snapshot.chosen) } : {}),
    ...(snapshot.applied ? { applied: rename(snapshot.applied) } : {}),
    ...(snapshot.preventedActions ? { preventedActions: rename(snapshot.preventedActions) } : {}),
  };
  return { ...moved, attempt: { ...moved.attempt, revealSnapshot } };
}
