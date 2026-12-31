import { isMovedInstruction, runnerOf } from './game/instructions';
import {
  pendingPlayEffectOf,
  pendingOrderOf,
  pendingTriggerOf,
  type PendingPlayEffect,
  type PendingTrigger,
  effectSubjectOf,
} from './game/pending';
import { useState } from 'react';
import { EffectStage, isAutomaticInstruction, type NameCardOf } from '../../../lib/effectSteps';
import { ResolveStep } from './ResolvingPanel';
import { type EffectStepInput, GameAction } from './game/state';
import { handLimitOf, resolvingTop } from './tableReducer';
import { nameableDilemmaTitles } from './dilemmaTitles';
import { resolveModelOn, type ResolveModel } from '../../../lib/resolveModels';
import { cardDisplayName } from '../../../lib/cardCount';
import { presentationOf, type HandPromptStep, type PromptStep } from './ResolvePrompt';
import type { Dispatch, SetStateAction } from 'react';
import type { TableState } from './tableReducer';
import type { GameState } from './game/state';
import type { PromptContext } from './game/instructions/stage';
import { unhandledKind } from '../../../lib/unhandledKind';

// The stages of the effect in progress (#2226): the resolving event's, the pending "when you play" effect's, the
// order's and the trigger's, each read through the readers of the game model, and the panel or prompt of each
// stage (`stageView`). It holds page state only: the picks the player toggled and not yet sent (the bottom step of a
// prompt, the discard of the hand limit) and whether the resolving panel is collapsed. It holds no game rule.
export interface EffectStagesArgs {
  table: TableState;
  game: GameState;
  data: any[];
  dispatch: (action: GameAction) => void;
  nameCardOptionsOf: (of: NameCardOf, sourceId?: string) => { what: string; titles: string[] };
  setOpenHand: Dispatch<SetStateAction<'hand' | 'dilemmaHand' | null>>;
  // "Choose cards in a carousel" (#2380): the draw instruction of an in-place resolution chooses in the carousel.
  pileCarouselOn?: boolean;
}

export function useEffectStages({ table, game, data, dispatch, nameCardOptionsOf, setOpenHand, pileCarouselOn = false }: EffectStagesArgs) {
  // Issue #1728: the resolving event shows in the modal panel, or after the eye button or Escape as a small
  // card. Page state, not part of the save: an event that starts resolving, a restore, a reload and an
  // undo that brings the event back all open the panel. Adjusted during render on the change of the id.
  // The subject is the card whose play text is resolving: the event, or else the personnel or ship whose
  // "when you play" effect is pending (#1800), derived from the log.
  const pendingPlay = table.resolving.length ? null : pendingPlayEffectOf(game);
  // While a card resolves, the panel shows the effect subject (#2595, #2596): the order or trigger that drives an
  // interrupt, or a response to the card's play, in progress; none while the offers of its play stand.
  const subject = table.resolving.length ? effectSubjectOf(game) : null;
  // The order in progress (#1866), the panel's third subject, derived from the log.
  const pendingOrder = table.resolving.length ? (subject?.kind === 'order' ? subject.pending : null) : pendingOrderOf(game);
  // A trigger taken whose stages need input (#1904), the panel's fourth subject, derived from the log; and the
  // offers of the last action, which wait while any subject is in progress.
  const pendingTrigger = table.resolving.length ? (subject?.kind === 'trigger' ? subject.pending : null) : pendingTriggerOf(game);
  const resolvingId =
    resolvingTop(table)?.id ??
    (pendingPlay
      ? `played-${pendingPlay.target.entry}-${pendingPlay.target.move}-${pendingPlay.target.card}`
      : pendingOrder
        ? `order-${pendingOrder.entry}`
        : pendingTrigger
          ? `trigger-${pendingTrigger.entry}`
          : null);
  const [resolvingCollapsed, setResolvingCollapsed] = useState(false);
  // The option a `chooseOne` with costs has chosen and not yet paid (#2567). Page state, cleared with the payment.
  const [optionPick, setOptionPick] = useState<number | undefined>(undefined);
  const [prevResolvingId, setPrevResolvingId] = useState(resolvingId);
  if (resolvingId !== prevResolvingId) {
    setPrevResolvingId(resolvingId);
    setResolvingCollapsed(false);
  }
  // The panel of a stage of an effect (#1863), the resolving event's or the pending "when you play" effect's: one
  // builder for both, by the kind of the stage's first instruction, each dispatching the one `effectStep` action.
  const anyMissionCompleted = table.missions.some((s) => s.completed === true);
  // `sourceId` is the card whose ability the stage is, for an instruction that reads it (#1837, an order's choice).
  const stageView = (stage: EffectStage, played: PendingPlayEffect | null, sourceId?: string): ResolveStep | undefined => {
    const step = stage.lead;
    const send = (input: EffectStepInput) => dispatch({ type: 'effectStep', ...input });
    // What a moved kind's prompt reads (#3217, `game/instructions/stage.ts`).
    const ctx: PromptContext = {
      table,
      game,
      send,
      sourceId,
      played,
      pendingPlay,
      pendingOrder,
      pendingTrigger,
      anyMissionCompleted,
      steps: stage.steps,
      nameCardOptionsOf,
      nameableDilemmaTitles: () => nameableDilemmaTitles(table, data),
      optionPick,
      setOptionPick,
    };
    // A moved kind (#3217) has its prompt in its game half (`game/instructions/`).
    if (isMovedInstruction(step)) return runnerOf(step).prompt(step, ctx);
    // Every kind is moved since `place` (#3231): a kind of a saved game that the code no longer knows has no prompt.
    return unhandledKind(step);
  };
  const resolvingCard = resolvingTop(table);
  // The resolve's stage waits for the responses to the card's play (#2596).
  const resolveStage = resolvingCard && subject?.kind === 'resolving' ? subject.stage : null;
  const resolveModel = resolvingCard ? resolveModelOn(cardDisplayName(resolvingCard.card), table.opponent) : undefined;
  const resolvingStage: ResolveStep | undefined = resolveStage ? stageView(resolveStage, null) : undefined;
  // The stage of the pending "when you play" effect (#1800), derived from the log, each amending the play's entry.
  const playedStage: ResolveStep | undefined = pendingPlay ? stageView(pendingPlay.stage, pendingPlay) : undefined;
  // The stage of the trigger in progress (#1904), each amending the trigger's entry.
  // A stage that needs no input after a choice (#3071, Data Loyal Brother's "stop this personnel") has no panel of its
  // own, and only the use runs such a stage, so the panel confirms it, with the chosen option's words, as an order's does.
  const triggerStage: ResolveStep | undefined = pendingTrigger
    ? (stageView(pendingTrigger.stage, null) ??
      (isAutomaticInstruction(pendingTrigger.stage.lead)
        ? automaticTriggerStep(pendingTrigger, () => dispatch({ type: 'effectStep' }))
        : undefined))
    : undefined;
  // Issue #1870: These Are The Voyages resolves in the prompt, with no panel (`presentationOf`). The picks are
  // `resolveChoice`, page state of their own in tap order, never `selectedCardIds`: the one personnel of the draw
  // step, or the cards of the hand of a hand-arc step. They clear on every change of the subject or of the step (an
  // undo of the draw goes back to the draw step), and a hand-arc step opens the hand arc once there.
  // With the carousel on, the draw step is `promptStep` too, and `promptInCarousel` (#2380) says it chooses in the
  // carousel's choice mode instead of the candidate row and the prompt bar; the picks are the same `resolveChoice`.
  // #2463: the subject of the prompt is the resolving card, a pending "when you play" effect or a trigger in
  // progress; an order keeps the panel. Its hand-arc steps are on the prompt for every row (#3160), and its draws and
  // download follow the opt-in of its own row.
  const promptSubject: {
    kind: 'resolving' | 'played' | 'trigger';
    id: string;
    stage: ResolveStep | undefined;
    model: Pick<ResolveModel, 'prompt'> | undefined;
  } | null =
    resolvingCard && resolveStage
      ? { kind: 'resolving', id: resolvingCard.id, stage: resolvingStage, model: resolveModel }
      : pendingPlay && !pendingOrder
        ? { kind: 'played', id: resolvingId ?? '', stage: playedStage, model: pendingPlay.model }
        : pendingTrigger?.instance
          ? { kind: 'trigger', id: `trigger-${pendingTrigger.entry}`, stage: triggerStage, model: pendingTrigger.row }
          : null;
  const subjectStageIndex =
    promptSubject?.kind === 'resolving'
      ? resolveStage?.index
      : promptSubject?.kind === 'played'
        ? pendingPlay?.stage.index
        : promptSubject?.kind === 'trigger'
          ? pendingTrigger?.stage.index
          : undefined;
  const [resolveChoice, setResolveChoice] = useState<string[]>([]);
  // The exchange's hand side, confirmed on the prompt (#2463): the step then carries it as `handPick`, and its table
  // side goes to the carousel with the setting on, to the panel with it off (#2464, `presentationOf`).
  const [exchangeHand, setExchangeHand] = useState<string | null>(null);
  const resolveChoiceKey = `${promptSubject?.kind ?? ''}:${promptSubject?.id ?? resolvingId}:${subjectStageIndex ?? ''}`;
  const subjectStage = promptSubject?.stage;
  const exchangeHanded = subjectStage?.step === 'exchange' && exchangeHand !== null && subjectStage.hand.some((c) => c.id === exchangeHand);
  // The step with the exchange's hand side picked (#2463).
  const withHandPick = (step: ResolveStep | undefined): ResolveStep | undefined =>
    step?.step === 'exchange' && exchangeHanded && exchangeHand !== null ? { ...step, handPick: exchangeHand } : step;
  const stage = withHandPick(subjectStage);
  const presentation = presentationOf(promptSubject?.model, stage, pileCarouselOn);
  // A step with no card to pick where the panel has a note and the event's own end (a discard to draw with an empty
  // hand, an exchange with no side, a download with no personnel available) keeps the panel.
  const promptable =
    !!stage &&
    (stage.step === 'draw' ||
      stage.step === 'bottom' ||
      stage.step === 'discardFromHand' ||
      (stage.step === 'discardDraw' && stage.hand.length > 0) ||
      (stage.step === 'exchange' && stage.hand.length > 0 && stage.groups.length > 0) ||
      (stage.step === 'download' && stage.groups.some((g) => g.cards.some((c) => stage.available(c.id)))));
  const promptStep: PromptStep | undefined = presentation !== 'panel' && promptable ? (stage as PromptStep) : undefined;
  const promptKind = promptStep ? promptSubject?.kind : undefined;
  const promptInCarousel = !!promptStep && presentation === 'carousel';
  const handPromptStep: HandPromptStep | undefined =
    promptStep && !promptInCarousel && promptStep.step !== 'draw' && promptStep.step !== 'download' ? promptStep : undefined;
  const [prevResolveChoiceKey, setPrevResolveChoiceKey] = useState(resolveChoiceKey);
  if (resolveChoiceKey !== prevResolveChoiceKey) {
    setPrevResolveChoiceKey(resolveChoiceKey);
    setResolveChoice([]);
    setExchangeHand(null);
    if (handPromptStep) setOpenHand('hand');
  }
  const resolvingStep = promptSubject?.kind === 'resolving' ? withHandPick(resolvingStage) : resolvingStage;
  const playedStep = promptSubject?.kind === 'played' ? withHandPick(playedStage) : playedStage;
  const triggerStep = promptSubject?.kind === 'trigger' ? withHandPick(triggerStage) : triggerStage;
  // The picks of a hand-arc step still offered, in tap order: as many as the step's count, or one that another tap
  // moves (a discard to draw, the exchange's hand side). A card the step does not offer takes no pick.
  const handOffered = (id: string) => !!handPromptStep && handPromptStep.hand.some((c) => c.id === id);
  const handPicks = handPromptStep ? resolveChoice.filter(handOffered) : [];
  const toggleHandPick = (id: string) => {
    if (!handPromptStep || !handOffered(id)) return;
    const max = handPromptStep.step === 'bottom' || handPromptStep.step === 'discardFromHand' ? handPromptStep.count : 1;
    setResolveChoice((ids) => {
      const live = ids.filter(handOffered);
      if (live.includes(id)) return live.filter((i) => i !== id);
      if (max === 1) return [id];
      return live.length < max ? [...live, id] : live;
    });
  };
  // The table pick of the carousel (#2464) is `resolveChoice` too, so it starts empty.
  const confirmExchangeHand = (id: string) => {
    setExchangeHand(id);
    setResolveChoice([]);
    setOpenHand(null);
  };
  // Issue #1928: the discard segment asks for the cards over the hand limit in the hand arc, with the prompt of
  // #1870. It opens by itself each time the turn enters the segment with an excess, and opens the hand arc there;
  // Cancel or Escape closes it for the rest of the segment. Discard moves the picks to the discard pile in one
  // `batch`, one entry and one undo, and never advances the turn: with no excess left the prompt hides, and an undo
  // of the discard brings it back. It waits while an event resolves in its own prompt.
  const discardExcess = table.segment === 'discard' ? Math.max(0, table.hand.length - handLimitOf(table)) : 0;
  const discardKey = `${table.turn}:${table.segment}`;
  const [prevDiscardKey, setPrevDiscardKey] = useState(discardKey);
  const [discardChoice, setDiscardChoice] = useState<string[]>([]);
  const [discardPromptClosed, setDiscardPromptClosed] = useState(false);
  if (discardKey !== prevDiscardKey) {
    setPrevDiscardKey(discardKey);
    setDiscardChoice([]);
    setDiscardPromptClosed(false);
    if (discardExcess > 0) setOpenHand('hand');
  }
  const discardPromptShows = discardExcess > 0 && !discardPromptClosed && !promptStep;
  const discardPicks = discardPromptShows ? discardChoice.filter((id) => table.hand.some((c) => c.id === id)) : [];
  const toggleDiscardPick = (id: string) =>
    setDiscardChoice((ids) => {
      const live = ids.filter((i) => table.hand.some((c) => c.id === i));
      return live.includes(id) ? live.filter((i) => i !== id) : live.length < discardExcess ? [...live, id] : live;
    });
  // The stage of the order in progress (#1866), each amending the order's entry, and the pick of an order's cost.
  // A stage that needs no input (#2640, Quick Trip's flip; Optimism's shuffle) has no panel of its own, and an order does
  // not run it at its use, so the panel confirms it: with no step, it showed only Skip and the order never resolved.
  const orderStep: ResolveStep | undefined = pendingOrder
    ? (stageView(pendingOrder.stage, null, pendingOrder.id) ??
      (isAutomaticInstruction(pendingOrder.stage.lead)
        ? {
            step: 'orderCost',
            task: pendingOrder.model.text,
            action: 'Continue',
            count: 0,
            noPick: true,
            cards: [],
            onPay: () => dispatch({ type: 'effectStep' }),
          }
        : undefined))
    : undefined;

  return {
    pendingPlay,
    pendingOrder,
    pendingTrigger,
    resolvingCollapsed,
    setResolvingCollapsed,
    resolvingStep,
    promptStep,
    promptKind,
    promptInCarousel,
    resolveChoice,
    setResolveChoice,
    handPromptStep,
    handOffered,
    handPicks,
    toggleHandPick,
    confirmExchangeHand,
    discardExcess,
    setDiscardChoice,
    setDiscardPromptClosed,
    discardPromptShows,
    discardPicks,
    toggleDiscardPick,
    playedStep,
    orderStep,
    triggerStep,
  };
}

/**
 * The confirm of a trigger's stage that needs no input (#3071): its task is the words of the option chosen last
 * (`chooseOne`), or the row's text with no choice.
 */
function automaticTriggerStep(pending: PendingTrigger, onPay: () => void): ResolveStep {
  const chosen = [...pending.steps].reverse().find((r) => r.step === 'option');
  const words = chosen && 'text' in chosen && typeof chosen.text === 'string' ? chosen.text : pending.row.text;
  return {
    step: 'orderCost',
    task: words.charAt(0).toUpperCase() + words.slice(1),
    action: 'Continue',
    count: 0,
    noPick: true,
    cards: [],
    onPay,
  };
}
