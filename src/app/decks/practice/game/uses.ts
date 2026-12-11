// The uses of the abilities on the table (#2219): an order, a trigger offer (take, skip or Pass), and an
// attempt ability. Each is one entry of the record that one undo takes back.

import { cardDisplayName } from '../../../../lib/cardCount';
import { CardInstance, facedDilemmaOf, ResolveOp, resolvableSnapshot, revealSnapshotOf, TableState, tableReducer } from '../tableReducer';
import { printedCostOf } from '../tableView';
import { moveCharge } from '../../../../lib/playCost';
import { playConditionOf } from '../../../../lib/playModels';
import { orderStagesOf } from '../../../../lib/orderModels';
import { orderCardOf, triggerUnstopScopeOf } from '../orders';
import { EffectStage, discardableFromHand, exchangeNeedsNoPick, placeNeedsNoPick, stagesOf, type UnstopStep } from '../../../../lib/effectSteps';
import { preventCountOf, responseOfRow, eventMissionIndex } from '../../../../lib/triggers';
import { offerCardOf, offerInWindow, offerSkippable, preventableSubjectsOf, randomDiscardsOf, randomInvolvedOf, preventerOf, preventsRevealedDilemma, stopAboardCandidatesOf, triggerWindowOf } from '../triggers';
import { attemptAbilitiesOf, attemptingGroupOf, gainSkillOptionsOf, modifyStepOf, replaceOptionsOf, targetsChosenPersonnel } from '../attemptAbilities';
import { examineStepOf, gainsSkill, killsAtEndOfTurn, replaceStepOf, windowOf } from '../../../../lib/attemptAbilities';
import type { AmountQuantity } from '../../../../lib/modifiers/model';
import { costFactsOf } from '../costFacts';
import { type RecordEntry, type TriggerCostRecord, type TriggerTarget, isIndex, isNames } from './record/entries';
import { cardName } from './record/entryFor';
import type { GameState } from './state';
import { availableOrdersOf, pendingTriggerOf, triggerPlayerSteps } from './pending';
import { withDilemmaPart } from './resolve';
import { runStage } from './runStage';
import { examinedByAbility } from './examine';
import { costPaid } from './costs';
import { withTriggerSteps } from './effectSteps';
import { applyPlacedTurnEnd, type PlacedTurnEndRecord } from '../placedTurnEnd';
import { withOrderInProgress, withTriggerInProgress } from './effectInProgress';
import { setStatus } from './stop';

// The use of an order (#1866): the order must be one the table offers, and the pick must fit its cost, or nothing
// changes. The cost is paid at once, and the order's one `orderUsed` entry is written, with no step yet. It is no
// charge: it spends no counter.
export function orderUseState(state: GameState, action: { id: string; order: number; ids?: string[]; picks?: string[][]; option?: number }): GameState {
  const order = availableOrdersOf(state).find((o) => o.instance.id === action.id && o.model.index === action.order);
  if (!order || orderCardOf(state.table, action.id, action.order) === null) return state;
  const { cost } = order.model;
  const start = state.table;
  const paid = costPaid(start, cost, action.id, order.name, (t) => orderCardOf(t, action.id, action.order)?.group ?? order.group, action);
  if (!paid) return state;
  const { table, record } = paid;
  const condition = playConditionOf(order.model, costFactsOf(start, []), { id: action.id });
  const entry: RecordEntry = {
    kind: 'orderUsed',
    id: action.id,
    card: order.name,
    order: action.order,
    ...(record ? { cost: record } : {}),
    effect: { ...(condition ? { condition: condition.status } : {}), steps: [] },
    turn: table.turn,
    segment: table.segment,
  };
  // The order is in progress from its use (#2220) while it has a stage; one with none ends with its use.
  const inProgress = orderStagesOf(order.model, [])[0]
    ? { entry: state.log.length, id: action.id, card: order.name, order: action.order, steps: [] }
    : undefined;
  return { table: withOrderInProgress(table, inProgress), log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Whether a stage runs with no input of the player (#1904): a score, a fixed draw, or a change of the attempt's draw or
// spend (#2099). A take runs these at once.
const stageNeedsNoInput = (stage: EffectStage): boolean =>
  stage.lead.kind === 'score' ||
  (stage.lead.kind === 'place' && placeNeedsNoPick(stage.lead)) ||
  (stage.lead.kind === 'exchange' && exchangeNeedsNoPick(stage.lead)) ||
  stage.lead.kind === 'flipMission' ||
  stage.lead.kind === 'stop' ||
  // The top of the dilemma pile removed from the game (#2284, Rayva Bureaucratic Ally).
  (stage.lead.kind === 'removeDilemma' && stage.lead.top !== undefined) ||
  // The trigger's own card destroyed (#2190, Sickbay).
  stage.lead.kind === 'destroy' ||
  (stage.lead.kind === 'changeDraw' && !stage.lead.upTo) ||
  (stage.lead.kind === 'changeSpend' && !stage.lead.may) ||
  // A shuffle of the dilemma pile (#2152, Temporal Delineation) in the order the `useTrigger` action carries.
  (stage.lead.kind === 'shuffle' && stage.lead.pile === 'dilemmaPile') ||
  // The hand into the draw deck (#2148, Obrist Temporal Tactician), unless the player may skip it (#2175, Briori Sector).
  (stage.lead.kind === 'shuffle' && stage.lead.withHand === true && !stage.lead.may) ||
  // The reveal of the hand (#2175, Briori Sector).
  stage.lead.kind === 'reveal' ||
  // "Unstop each of …" (#2197, Savar Alien Pawn): every candidate.
  (stage.lead.kind === 'unstop' && stage.lead.each === true) ||
  // A random kill (#2185, Empok Nor), with the personnel the `useTrigger` action carries.
  (stage.lead.kind === 'kill' && stage.lead.of.kind === 'randomAboutToFace') ||
  // A step on the dilemma about to be revealed (#2186), a shuffle of the stack in the order the action carries.
  stage.lead.kind === 'unrevealedDilemma' ||
  (stage.lead.kind === 'draw' && (stage.lead.count.kind === 'fixed' || stage.lead.count.kind === 'perMission' || stage.lead.count.kind === 'perUser'));

// The take of a trigger offer (#1904): the offer must be one the table lists, and the pick must fit its use cost, or
// nothing changes. The cost is paid, the `triggerUsed` entry is written, and each stage that needs no input runs at
// once into that entry, so one undo takes back the cost and those stages.
export function triggerUseState(
  state: GameState,
  action: { target: TriggerTarget; ids?: string[]; picks?: string[][]; subject?: string; subjects?: string[]; option?: number; order?: string[] }
): GameState {
  const offer = offerInWindow(state, action.target);
  if (!offer) return state;
  // A prevent for some personnel (#2082, #2083) names one to its count of those its filter accepts, or, named none,
  // takes them all when they are no more than its count.
  let subjects: string[] | undefined;
  const count = preventCountOf(offer.row);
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
    if (!distinct.length || distinct.length !== named.length || distinct.length > count || !distinct.every((id) => typeof id === 'string' && candidates.includes(id))) {
      return state;
    }
    subjects = distinct as string[];
  }
  const start = state.table;
  let table = start;
  let cost: TriggerCostRecord | undefined;
  // The place an `unstop` stage reads (#2197), before a cost that moves the source.
  const unstopStep = triggerPlayerSteps(offer.row).find((st): st is UnstopStep => st.kind === 'unstop');
  const unstopScope = unstopStep ? triggerUnstopScopeOf(start, unstopStep, eventMissionIndex(offer.event), offer.source?.id) : undefined;
  const useCost = offer.row.useCost;
  if (useCost) {
    const source = offer.source;
    if (useCost.kind === 'discardFromHand' || useCost.kind === 'discardFromHandChoice') {
      // A choice of discards (#2152) pays the option the action names.
      const part = useCost.kind === 'discardFromHand' ? useCost : isIndex(action.option) ? useCost.options[action.option] : undefined;
      if (!part) return state;
      const ids = Array.isArray(action.ids) ? [...new Set(action.ids)] : [];
      const allowed = discardableFromHand(part, start.hand);
      if (ids.length !== part.count || ids.length !== (action.ids?.length ?? 0) || !ids.every((id) => allowed.some((c) => c.id === id))) return state;
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
      cost = { discarded: ids.map((id) => cardName(start, id)) };
      // "stop him and discard a Prophet card from hand" (#2186, Benjamin Sisko Corporeal Intercessor).
      if (useCost.kind === 'discardFromHand' && useCost.stopSelf) {
        if (!source) return state;
        table = tableReducer(table, { type: 'setStopped', ids: [source.id], stopped: true });
        cost = { stopped: true, ...cost };
      }
    } else if (useCost.kind === 'placeFromHandOnThis') {
      // Straight and Steady (#2283): the cards of the hand the action names, onto the source in the core.
      const ids = Array.isArray(action.ids) ? [...new Set(action.ids)] : [];
      if (!source || !start.core.some((c) => c.id === source.id)) return state;
      if (ids.length !== useCost.count || ids.length !== (action.ids?.length ?? 0) || !ids.every((id) => start.hand.some((c) => c.id === id))) return state;
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: { zone: 'on', targetId: source.id } }), table);
      cost = { placedOnThis: ids.map((id) => cardName(start, id)) };
    } else if (useCost.kind === 'losePoints') {
      // "you may lose 5 points to …" (#2186, Jean-Luc Picard Bearer of Ill Tidings): the score's clamp stops it at 0.
      const lost = tableReducer(table, { type: 'adjustScore', delta: -useCost.points });
      cost = { lostPoints: table.score - lost.score };
      table = lost;
    } else if (useCost.kind === 'discardSelf' && useCost.topOfDeck) {
      // Surprise Snag (#2152): the interrupt to the discard pile, and the top of the draw deck after it.
      if (!source || start.drawDeck.length < useCost.topOfDeck) return state;
      const top = start.drawDeck.slice(0, useCost.topOfDeck);
      table = [source.id, ...top.map((c) => c.id)].reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
      cost = { destroyed: true, discardedTop: top.map((c) => cardName(start, c.id)) };
    } else if (useCost.kind === 'discardRandomFromHand') {
      // The card the page rolled; the reducer rolls nothing.
      const id = Array.isArray(action.ids) && action.ids.length === 1 ? action.ids[0] : undefined;
      if (typeof id !== 'string' || !randomDiscardsOf(start, source?.id).includes(id)) return state;
      table = tableReducer(table, { type: 'move', id, to: 'discard' });
      cost = { discarded: [cardName(start, id)] };
    } else if (useCost.kind === 'randomInvolvedToDeckBottom') {
      // The personnel the page rolled (#2196); the reducer rolls nothing.
      const id = Array.isArray(action.ids) && action.ids.length === 1 ? action.ids[0] : undefined;
      if (typeof id !== 'string' || !randomInvolvedOf(start, offer.event).includes(id)) return state;
      table = tableReducer(table, { type: 'move', id, to: 'drawDeck', position: 'bottom' });
      cost = { bottomOfDeck: [cardName(start, id)] };
    } else if (useCost.kind === 'discardTop') {
      const top = start.drawDeck.slice(0, useCost.count);
      if (top.length < useCost.count) return state;
      table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), table);
      cost = { discardedTop: top.map((c) => cardName(start, c.id)) };
    } else if (useCost.kind === 'removeSelf') {
      // Fel Hands-on (#2197): "remove him from the game", to the discard pile and set apart there.
      if (!source) return state;
      table = tableReducer(table, { type: 'move', id: source.id, to: 'discard' });
      table = tableReducer(table, { type: 'setRemovedFromGame', ids: [source.id], removedFromGame: true });
      cost = { removed: true };
    } else if (useCost.kind === 'revealSelf') {
      // U.S.S. Oberth (#2175): "reveal this card from hand". The card stays in the hand; only the entry changes.
      if (!source || !start.hand.some((c) => c.id === source.id)) return state;
      cost = { revealed: cardName(start, source.id) };
    } else if (useCost.kind === 'stopPersonnelAboard') {
      const ids = Array.isArray(action.ids) ? [...new Set(action.ids)] : [];
      const allowed = stopAboardCandidatesOf(offer, start);
      if (ids.length !== 1 || action.ids?.length !== 1 || !allowed.some((c) => c.id === ids[0])) return state;
      table = tableReducer(table, { type: 'setStopped', ids, stopped: true });
      cost = { stoppedPersonnel: ids.map((id) => cardName(start, id)) };
    } else {
      if (!source) return state;
      table =
        useCost.kind === 'stopSelf'
          ? tableReducer(table, { type: 'setStopped', ids: [source.id], stopped: true })
          : tableReducer(table, { type: 'move', id: source.id, to: 'discard' });
      // A card of the hand other than an interrupt is discarded, not destroyed (#2148, Levin's "discard this card from
      // hand"); an interrupt is destroyed: "which you destroy (place in your discard pile)" (Types of Cards › Interrupt, p. 5).
      // A personnel placed in the discard pile by its own text (#2195, Raakin) is discarded too, not destroyed.
      const discardedFromHand =
        useCost.kind === 'discardSelf' &&
        ((start.hand.some((c) => c.id === source.id) && String(source.card?.type ?? '') !== 'interrupt') || String(source.card?.type ?? '').toLowerCase() === 'personnel');
      cost =
        useCost.kind === 'stopSelf'
          ? { stopped: true }
          : useCost.kind === 'killSelf'
            ? { killed: true }
            : discardedFromHand
              ? { discarded: [cardName(start, source.id)] }
              : { destroyed: true };
    }
    if (table === start && useCost.kind !== 'revealSelf' && useCost.kind !== 'losePoints') return state;
  }
  // An interrupt's use plays it from the hand (#2083): "An interrupt is a card representing an important occurrence,
  // which you destroy (place in your discard pile) after you play it. Interrupts have no cost." (Types of Cards ›
  // Interrupt, p. 5) Or it is removed from the game: "do not place it in any discard pile" (Glossary › remove from the
  // game, p. 19). A cost that already moved it, Dessert Disaster's `discardSelf`, leaves nothing to play.
  // A revealed card (#2175, U.S.S. Oberth) is no interrupt, and stays in the hand.
  const interrupt =
    offer.row.source === 'hand' && useCost?.kind !== 'revealSelf' && offer.source && table.hand.some((c) => c.id === offer.source!.id) ? offer.source : null;
  if (interrupt) {
    const charge = moveCharge(table.segment, 'hand', 'discard', interrupt.card);
    table = tableReducer(table, { type: 'move', id: interrupt.id, to: 'discard', ...(charge?.kind === 'play' ? { cost: charge.cost } : {}) });
    if (offer.row.removeFromGame) table = tableReducer(table, { type: 'setRemovedFromGame', ids: [interrupt.id], removedFromGame: true });
    cost = { ...cost, played: offer.row.removeFromGame ? 'removed' : 'discarded' };
  }
  // A bot dilemma's end-of-turn clause (#2191) runs its pile model's hook with the roll the page made.
  let placedDilemma: PlacedTurnEndRecord | undefined;
  if (offer.row.source === 'placedBotDilemma') {
    const applied = offer.source && applyPlacedTurnEnd(table, offer.source.id, Array.isArray(action.picks) && action.picks.every(isNames) ? action.picks : []);
    if (!applied) return state;
    table = applied.table;
    placedDilemma = applied.record;
  }
  const faced = facedDilemmaOf(start);
  // A prevent of a dilemma's pending action (#2076) records the action on the Resolve's progress, so the re-play skips
  // it and the rest of the dilemma goes on. "In the case of dilemmas, "prevent" response actions can be taken before or
  // after any action of the dilemma" (Rulebook v4, Glossary › actions › Response actions, p. 15). The use cost is paid
  // above and nothing refunds it: "any costs of the prevented action remain paid" (p. 15). A "this personnel" row
  // prevents the action for its own card, a `preventsOne` row for the personnel it names (#2082); any other prevents it
  // whole.
  const preventing = offer.event.kind === 'aboutTo' && responseOfRow(offer.row).kind === 'prevent' ? offer.event : null;
  let prevented: { op: ResolveOp; cards: string[]; instead?: 'stop' } | undefined;
  if (preventing && table.attempt?.revealSnapshot) {
    const ids =
      subjects !== undefined
        ? subjects
        : offer.row.event.self && offer.source
          ? [offer.source.id]
          : preventing.cards.flatMap((c) => (c.id ? [c.id] : []));
    const snapshot = table.attempt.revealSnapshot;
    const instead = offer.row.instead ? { instead: offer.row.instead } : {};
    const record = { index: preventing.action, op: preventing.op, ids, ...instead };
    // The roll of the "if you cannot" branch the prevent reaches (#2077), which the action carries.
    const picks = Array.isArray(action.picks) && action.picks.every(isNames) ? { picks: action.picks.map((p) => [...p]) } : {};
    table = { ...table, attempt: { ...table.attempt, revealSnapshot: { ...snapshot, preventedActions: [...(snapshot.preventedActions ?? []), record], ...picks } } };
    // Escape's "Those personnel are stopped instead." (#2083): the prevent stops them at once, in the action's place, as
    // the card's effect and not the dilemma's (`byDilemma: false`), so the re-play leaves them untouched. The prevented
    // action still counts as not performed: "Only the word "prevent" will prevent a dilemma effect from occurring in the
    // first place" (Glossary › instead, p. 17). "Instead" is control flow over the verb stop (#2334): its set primitive
    // (`game/stop.ts`) stops them, and the record's `prevented.instead` is the stop's record, which `insteadStopped`
    // (`gameEvents.ts`) reads back as one `stopped` event.
    if (offer.row.instead === 'stop') table = setStatus(table, ids, { stopped: true });
    prevented = { op: preventing.op, cards: ids.map((id) => cardName(start, id)), ...instead };
  }
  // A prevent of the pending stop of a failing attempt (#2196) takes its personnel out of the stop, on the attempt's
  // failing state: a "this personnel" row its own card, any other row every personnel of the stop. "When you fail a
  // mission attempt involving this personnel, he is not stopped." The fail goes on.
  const failingAttempt = table.attempt;
  if (offer.event.kind === 'aboutToFail' && responseOfRow(offer.row).kind === 'prevent' && failingAttempt?.failing) {
    const ids = subjects ?? (offer.row.event.self && offer.source ? [offer.source.id] : offer.event.cards.flatMap((c) => (c.id ? [c.id] : [])));
    const notStopped = [...new Set([...(failingAttempt.failing.notStopped ?? []), ...ids])];
    table = { ...table, attempt: { ...failingAttempt, failing: { ...failingAttempt.failing, notStopped } } };
    prevented = { op: 'stop', cards: ids.map((id) => cardName(start, id)) };
  }
  // A prevent of the whole revealed dilemma (#2140, `preventRevealed`) records its source on the reveal snapshot: the
  // Resolve then overcomes the dilemma with no effect (`revealedPreventionOf`).
  const revealing = table.attempt;
  const revealSnapshot = revealing?.revealSnapshot;
  if (revealing && revealSnapshot && offer.event.kind === 'dilemmaRevealed' && preventsRevealedDilemma(offer.row) && revealSnapshot.dilemmaId === offer.event.dilemma.id) {
    table = { ...table, attempt: { ...revealing, revealSnapshot: { ...revealSnapshot, preventedBy: preventerOf(offer.source, offer.row) } } };
  }
  // The dilemma the event names (#2166), for a step that acts on it.
  const e = offer.event;
  const eventDilemma =
    e.kind === 'stopped' || e.kind === 'killed' || e.kind === 'brigged' ? e.dilemma?.id : e.kind === 'aboutToOvercome' ? e.dilemma.id : undefined;
  // The unchosen dilemmas of step 2.e (#2177), for a step that moves or examines them.
  const eventUnchosen = e.kind === 'dilemmasChosen' ? e.unchosen.map((c) => c.id).filter((id): id is string => typeof id === 'string') : undefined;
  // The users of a completion's cover (#2262), for a step that reads them.
  const eventUsers = e.kind === 'missionCompleted' && e.usedSkills?.length ? e.usedSkills.map((u) => u.id) : undefined;
  // The skills the trigger's card used in that cover (#2284), for a download "with that skill".
  const eventSkills = e.kind === 'missionCompleted' && offer.source ? e.usedSkills?.find((u) => u.id === offer.source!.id)?.skills : undefined;
  const entry: Extract<RecordEntry, { kind: 'triggerUsed' }> = {
    kind: 'triggerUsed',
    target: { ...action.target },
    card: offerCardOf(offer),
    ...(cost ? { cost } : {}),
    // The dilemma about to be revealed (#2186), face down, which a per-dilemma limit counts by and the steps act on.
    ...(offer.event.kind === 'aboutToRevealDilemma' ? { dilemmaId: offer.event.dilemma.id } : faced ? { dilemmaId: faced.id } : {}),
    effect: { steps: [] },
    ...(prevented ? { prevented } : {}),
    ...(eventDilemma ? { eventDilemma } : {}),
    ...(eventUnchosen ? { eventUnchosen } : {}),
    ...(eventUsers ? { eventUsers } : {}),
    ...(eventSkills?.length ? { eventSkills } : {}),
    ...(unstopScope ? { unstopScope } : {}),
    ...(placedDilemma ? { placedDilemma } : {}),
    turn: table.turn,
    segment: table.segment,
  };
  // Between the actions of a dilemma in progress, a prevent with no steps of its own nests in the dilemma's entry, as an
  // attempt ability's use does, so the dilemma keeps one entry. Before its first action it keeps its own entry.
  const snapshot = start.attempt?.revealSnapshot;
  if (preventing && !triggerPlayerSteps(offer.row).length && snapshot?.applied?.length) {
    const { kind: _kind, turn: _turn, segment: _segment, ...use } = entry;
    const nested = withDilemmaPart(state, snapshot.dilemmaId, table, (e) => ({
      ...e,
      uses: [
        ...(e.uses ?? []),
        { ...use, at: { ops: (Array.isArray(e.ops) ? e.ops : []).map((o) => o.cards.length), selected: e.selected?.length ?? 0, checks: e.checks?.length ?? 0 } },
      ],
    }));
    if (nested) return nested;
  }
  // The trigger is in progress from its take (#2220) while its row has a stage the player runs; one with none ends
  // with its take.
  const inProgress = stagesOf(triggerPlayerSteps(offer.row))[0] ? { entry: state.log.length, target: { ...action.target }, card: entry.card, steps: [] } : undefined;
  let next: GameState = { table: withTriggerInProgress(table, inProgress), log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  // The stages that need no input, in order, each amending the entry.
  for (;;) {
    const pending = pendingTriggerOf(next);
    if (!pending || pending.entry !== next.log.length - 1 || !stageNeedsNoInput(pending.stage)) break;
    const input = (pending.stage.lead.kind === 'shuffle' || pending.stage.lead.kind === 'unrevealedDilemma') && action.order ? { order: action.order } : pending.stage.lead.kind === 'kill' && action.ids ? { ids: action.ids } : {};
    const ran = runStage(next, { kind: 'trigger', pending, stage: pending.stage }, input);
    if (!ran) break;
    next = withTriggerSteps(next, pending, [ran.record], ran.table);
  }
  // A 3.g response (#2185) that stopped or killed personnel about to face the dilemma: they do not face it, so the
  // reveal snapshot takes the group it leaves, with the roll the page made again over it (`withFaceRolls`).
  if (offer.event.kind === 'aboutToFaceDilemma') next = { ...next, table: withFacingGroup(next.table, action.picks) };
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
  const same = personnel.length === snapshot.personnel.length && personnel.every((p, i) => p.id === snapshot.personnel[i].id && p.stopped === snapshot.personnel[i].stopped);
  if (same) return table;
  const { picks: _rolled, ...rest } = snapshot;
  const kept = Array.isArray(picks) && picks.every(isNames) ? { picks: picks.map((p) => [...p]) } : {};
  return { ...table, attempt: { ...attempt, revealSnapshot: { ...rest, personnel, ...kept } } };
}

// The skip of a trigger offer (#1904): one `triggerSkipped` entry, which changes no card. Since #2006 only an offer of
// the response window (`offerInWindow`) is used or skipped: an optional one waits for the mandatory ones.
export function triggerSkipState(state: GameState, action: { target: TriggerTarget }): GameState {
  const offer = offerInWindow(state, action.target);
  if (!offer || !offerSkippable(offer)) return state;
  const entry: RecordEntry = { kind: 'triggerSkipped', target: { ...action.target }, card: offerCardOf(offer), turn: state.table.turn, segment: state.table.segment };
  return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// A Pass (#2006): the window's optional offers, skipped in one `triggersPassed` entry, which one undo takes back.
// Refused while a mandatory response stands, or with no offer.
export function triggersPassState(state: GameState): GameState {
  const pass = triggerWindowOf(state)?.pass ?? [];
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

// The use of an attempt ability (#1835): its change goes on `Attempt.timed`, for the rest of the attempt, in one
// `attemptAbilityUsed` entry, which one undo takes back. Refused unless the table offers it. A use in the
// `facingDilemma` window (#1956) keys its change to the faced dilemma, so the change ends with that dilemma. A
// `gainSkill` use (#1958) needs a skill among `gainSkillOptionsOf` of its target, and its change holds that skill.
// A `modify` step `by: 'discardedCost'` (#2085) multiplies its numbers by the printed cost of the cards the cost moved
// from the hand to the discard pile. A `replace` use (#2085) needs a `replacementId` among `replaceOptionsOf`, and
// changes the table with `replacedTable`, after the cost. An `examine` use (#2194, #2307) changes nothing on the
// table: it records the id of the face-down top card, never its name, for the page's examine and the 3.b ban.
export function attemptAbilityUseState(
  state: GameState,
  action: { id: string; index: number; targetId?: string; skill?: string; ids?: string[]; picks?: string[][]; option?: number; replacementId?: string },
): GameState {
  const offer = attemptAbilitiesOf(state).find(
    (o) =>
      o.id === action.id &&
      o.ability.index === action.index &&
      (action.targetId !== undefined ? o.targetId === action.targetId : !targetsChosenPersonnel(o.ability)),
  );
  const attempt = state.table.attempt;
  if (!offer || !attempt) return state;
  const gains = gainsSkill(offer.ability);
  if (gains !== (action.skill !== undefined)) return state;
  if (gains && !gainSkillOptionsOf(state.table, offer.targetId).includes(action.skill!)) return state;
  const replace = replaceStepOf(offer.ability);
  if (!!replace !== (action.replacementId !== undefined)) return state;
  const replacement = replace ? replaceOptionsOf(state.table, replace).find((c) => c.id === action.replacementId) : undefined;
  if (replace && !replacement) return state;
  // The cost (#1957) is paid first, on the table the entry's one undo snapshot covers.
  const cost = offer.ability.cost ?? { kind: 'none' as const };
  const paid = costPaid(state.table, cost, offer.id, offer.name, (t) => attemptingGroupOf(t)?.cards, action);
  if (!paid || !paid.table.attempt) return state;
  const faced = windowOf(offer.ability) === 'facingDilemma' ? facedDilemmaOf(state.table) : undefined;
  const examine = examineStepOf(offer.ability);
  const examined = examine ? examinedByAbility(state.table, examine) : undefined;
  const step = modifyStepOf(offer.ability);
  const changes = step?.by === 'discardedCost' ? timesDiscardedCost(step.changes, state.table, paid.table) : (step?.changes ?? {});
  const skills = gains ? [action.skill!] : [];
  const timed =
    Object.keys(changes).length || skills.length
      ? [
          ...(paid.table.attempt.timed ?? []),
          {
            title: offer.ability.title,
            sourceId: offer.id,
            targetId: offer.targetId,
            changes: { ...changes },
            ...(skills.length ? { skills } : {}),
            ...(faced ? { untilDilemma: faced.id } : {}),
          },
        ]
      : paid.table.attempt.timed;
  const changed: TableState = { ...paid.table, attempt: { ...paid.table.attempt, ...(timed ? { timed } : {}) } };
  const table = replacement ? replacedTable(changed, offer.targetId, replacement.id) : changed;
  if (!table) return state;
  const entry: Extract<RecordEntry, { kind: 'attemptAbilityUsed' }> = {
    kind: 'attemptAbilityUsed',
    id: offer.id,
    card: offer.name,
    ability: offer.ability.index,
    target: offer.targetName,
    changes: { ...changes },
    ...(gains ? { skill: action.skill! } : {}),
    ...(killsAtEndOfTurn(offer.ability) ? { killAtEndOfTurn: true as const } : {}),
    ...(faced ? { dilemmaId: faced.id, dilemma: faced.card ? cardDisplayName(faced.card) : faced.id } : {}),
    ...(examined ? { dilemmaId: examined.id, examinedTop: true as const } : {}),
    ...(paid.record ? { cost: paid.record } : {}),
    ...(replacement ? { replacement: replacement.card ? cardDisplayName(replacement.card) : replacement.id } : {}),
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
        { ...use, at: { ops: (Array.isArray(e.ops) ? e.ops : []).map((o) => o.cards.length), selected: e.selected?.length ?? 0, checks: e.checks?.length ?? 0 } },
      ],
    }));
    if (nested) return nested;
  }
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The numbers of `changes` times the printed cost of the cards that went from the hand of `before` to the discard pile
// of `after` (#2085): Mardel Overseer's "discard a personnel from hand to add his or her cost". The printed cost, with
// no modifier: none applies to a card in hand.
function timesDiscardedCost(changes: Partial<Record<AmountQuantity, number>>, before: TableState, after: TableState): Partial<Record<AmountQuantity, number>> {
  const discarded = new Set(after.discard.map((c) => c.id));
  const cost = before.hand.filter((c) => discarded.has(c.id)).reduce((n, c) => n + printedCostOf(c), 0);
  return Object.fromEntries(Object.entries(changes).map(([q, d]) => [q, (d ?? 0) * cost]));
}

// A `replace` (#2085): the card `replacementId` leaves the discard pile and takes the place of `replacedId` in its away
// team or crew, unstopped, and `replacedId` goes to the discard pile. "Any effects that were about to happen to the
// original card are transferred to the replacement" (Glossary › replace, p. 19): every pending reference of the
// revealed dilemma's snapshot names the replacement, so the rest of its Resolve acts on it. Null when `replacedId` is
// in no group.
function replacedTable(table: TableState, replacedId: string, replacementId: string): TableState | null {
  const replacement = table.discard.find((c) => c.id === replacementId);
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
  const moved = tableReducer({ ...table, missions, discard: table.discard.filter((c) => c.id !== replacementId) }, { type: 'move', id: replacedId, to: 'discard' });
  const snapshot = moved.attempt?.revealSnapshot;
  if (!snapshot || !moved.attempt) return moved;
  const rename = <T,>(value: T): T =>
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
