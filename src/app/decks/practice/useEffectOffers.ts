import { pendingTriggersOf, sameTriggerTarget, endOfTurnOffered } from './triggers';
import { responseWindowOf } from './responseWindow';
import { useState } from 'react';
import { type TriggerUsePick, triggerUseStepOf } from './triggerUsePick';
import { ResolveStep } from './ResolvingPanel';
import { availableOrdersOf } from './game/pending';
import { pickStepsOf, costPickCount, costNeedsPick, costStepWords, costOptionsOf, type CostStep } from '../../../lib/costSteps';
import { payableCostOptions, orderCostCandidates, costCandidates } from './orders';
import {
  attemptAbilitiesOf,
  type AttemptAbilityOffer,
  attemptingGroupOf,
  facingDilemmaOffersOf,
  deferredGainPrompt,
  gainOptionLabel,
  gainOptionsOf,
  deferredGain,
  gainOptionsOfOffer,
  gainStepActive,
  replaceOptionsOf,
  exchangeOptionsOf,
  handExchangeOptionsOf,
  requirementSkillOptionsOf,
  requirementSubtractOptionsOf,
} from './attemptAbilities';
import { findInstanceAnywhere, CardInstance } from './tableReducer';
import {
  examinesBottomDilemma,
  examinesTopDilemma,
  gainsSkill,
  losesNamedFromAll,
  replaceStepOf,
  handExchangeOf,
  presentExchangeOf,
  requirementSkillReplaceOf,
  requirementSubtractOf,
  valuePickStepsOf,
} from '../../../lib/attemptAbilities';
import { costPaid } from './game/costs';
import { examinableBottomDilemmaOf } from './game/examine';
import { attemptAbilityUsesOf, effectiveRecord } from './game/record/facts';
import { cardDisplayName } from '../../../lib/cardCount';
import { GameAction } from './game/state';
import type { TableState } from './tableReducer';
import type { GameState } from './game/state';

// The offers the player may take (#2226): the trigger offers of the response window and the pick of a trigger's
// use, the orders and the pick of an order's cost, and the attempt abilities with the pick of an ability's cost and
// the "while facing a dilemma" offers. It reads them through the readers of the game model, and holds page state
// only: the pick the player is making and has not yet sent. It holds no game rule.
export interface EffectOffersArgs {
  table: TableState;
  game: GameState;
  dispatch: (action: GameAction) => void;
}

/** Whether two uses of an attempt ability name the same ability and target. */
const sameAbilityUse = (a: { id: string; index: number; targetId: string }, b: { id: string; index: number; targetId: string }) =>
  a.id === b.id && a.index === b.index && a.targetId === b.targetId;

export function useEffectOffers({ table, game, dispatch }: EffectOffersArgs) {
  const triggerOffers = pendingTriggersOf(game);
  // The response window of those offers (#2006): the ones the player may take now, and whether Pass ends it.
  const triggerWindow = responseWindowOf(triggerOffers);
  // The picks of a trigger's use that asks for cards first (#2093): a discard from hand, a personnel to prevent for.
  // The pick ends when its offer leaves the window.
  const [triggerChoice, setTriggerChoice] = useState<TriggerUsePick | null>(null);
  const choosingTrigger = triggerChoice
    ? (triggerWindow?.offers.find((o) => sameTriggerTarget(o.target, triggerChoice.target)) ?? null)
    : null;
  const triggerCostStep: ResolveStep | undefined =
    triggerChoice && choosingTrigger
      ? triggerUseStepOf(choosingTrigger, table, triggerChoice, setTriggerChoice, (action) => {
          setTriggerChoice(null);
          dispatch(action);
        })
      : undefined;
  // An end-of-turn offer (#1946, #2188): a delayed kill set up this turn, a row or a rule's offer at the end of the
  // turn, takes the turn through discard; offered there, it makes the next-turn button warn, and the turn can still end
  // with it unused.
  const endOfTurn = endOfTurnOffered(game);
  const endOfTurnOffer = triggerOffers.find((o) => o.event.kind === 'turnEnding');
  // The orders the table offers (#1866), and the one whose cost the player is choosing, page state: an order whose
  // cost takes a pick (a discard, a stop, a card present) shows that pick in the panel before it is used.
  const availableOrders = availableOrdersOf(game);
  // A cost of several steps (#2012) shows one pick per step that takes one, in order: `picks` holds those made.
  // `option` is the option chosen of a step with options (#2016).
  const [orderChoice, setOrderChoice] = useState<{ id: string; index: number; picks: string[][]; option?: number } | null>(null);
  const choosingOrder = orderChoice
    ? (availableOrders.find((o) => o.instance.id === orderChoice.id && o.model.index === orderChoice.index) ?? null)
    : null;
  const orderPickStep = choosingOrder && orderChoice ? pickStepsOf(choosingOrder.model.cost)[orderChoice.picks.length] : undefined;
  const orderOffered =
    choosingOrder && orderPickStep ? payableCostOptions(table, orderPickStep, choosingOrder.instance.id, choosingOrder.group) : [];
  const orderOption = offeredOption(orderOffered, orderChoice?.option);
  const orderCostStep: ResolveStep | undefined =
    choosingOrder && orderChoice && orderPickStep
      ? {
          step: 'orderCost',
          ...costStepWords(orderPickStep, orderOption),
          count: costPickCount(orderPickStep, orderOption),
          cards: withoutPicked(orderCostCandidates(table, choosingOrder, orderPickStep, orderOption), orderChoice.picks),
          ...costOptionChips(orderPickStep, orderOffered, orderOption, (option) => setOrderChoice({ ...orderChoice, option })),
          onPay: (ids) => {
            const picks = [...orderChoice.picks, ids];
            if (picks.length < pickStepsOf(choosingOrder.model.cost).length) return setOrderChoice({ ...orderChoice, picks });
            setOrderChoice(null);
            dispatch({
              type: 'useOrder',
              id: choosingOrder.instance.id,
              order: choosingOrder.model.index,
              ...(picks.length === 1 ? { ids } : { picks }),
              ...(orderOption !== undefined ? { option: orderOption } : {}),
            });
          },
        }
      : undefined;
  // The attempt abilities of the table (#1835). A "while facing a dilemma" one (#1959, Security Drills) is offered on
  // the revealed dilemma, not on the strip: one pick per personnel, and per skill it has for a `gain` step. A
  // pick whose cost takes a card shows that pick in the panel first, as an order's does; page state, not saved.
  const abilityOffers = attemptAbilitiesOf(game);
  type AbilityUse = {
    id: string;
    index: number;
    targetId: string;
    gains?: string[];
    replacementId?: string;
    handIds?: string[];
    requirementSkill?: string;
  };
  const [abilityChoice, setAbilityChoice] = useState<AbilityUse | null>(null);
  // The picks made of an ability's cost of several steps (#2012), and the option of a step with options (#2016), as an
  // order's.
  const [abilityPicks, setAbilityPicks] = useState<string[][]>([]);
  const [abilityOption, setAbilityOption] = useState<number | undefined>(undefined);
  const offerOf = (use: AbilityUse): AttemptAbilityOffer | undefined =>
    abilityOffers.find((o) => o.id === use.id && o.ability.index === use.index && o.targetId === use.targetId);
  /** The keys `made`, with the key of each next gain step that has one value only (#2641), up to one with a pick. */
  const withSingleGains = (o: AttemptAbilityOffer, made: string[]): string[] => {
    const steps = valuePickStepsOf(o.ability).filter((st) => gainStepActive(table, st));
    const keys = [...made];
    for (let st = steps[keys.length]; st && !deferredGain(st); st = steps[keys.length]) {
      const options = gainOptionsOf(table, st, o.targetId);
      if (options.length !== 1) break;
      keys.push(options[0].key);
    }
    return keys;
  };
  const choosingAbility = abilityChoice ? (offerOf(abilityChoice) ?? null) : null;
  const choosingAbilityInstance = choosingAbility ? findInstanceAnywhere(table, choosingAbility.id)?.instance : undefined;
  // The examine of the top card of the dilemma stack (#2194), or of its bottom card (#2618): page state, the card shown
  // to the player once, read from the live table by the id its use recorded, until the player closes it. An undo of
  // the use closes it too.
  const [examining, setExamining] = useState<{ sourceId: string; dilemmaId: string; bottom?: true } | null>(null);
  const dispatchAbility = (use: AbilityUse, payment: { ids?: string[]; picks?: string[][]; option?: number } = {}) => {
    dispatch({ type: 'useAttemptAbility', ...use, ...payment });
    // Triquadric Algorithms (#2618): its panel opens on the bottom card the use examines.
    const o = offerOf(use);
    const bottom = o && examinesBottomDilemma(o.ability) ? examinableBottomDilemmaOf(table) : undefined;
    if (o && bottom) setExamining({ sourceId: o.id, dilemmaId: bottom.id, bottom: true });
  };
  const startAbility = (o: AttemptAbilityOffer, use: AbilityUse) => {
    if (o.ability.cost && costNeedsPick(o.ability.cost)) {
      setAbilityChoice(use);
      setAbilityPicks([]);
      setAbilityOption(undefined);
    } else dispatchAbility(use);
  };
  const abilityCost = choosingAbility?.ability.cost;
  const abilityPickStep = abilityCost ? pickStepsOf(abilityCost)[abilityPicks.length] : undefined;
  const abilityGroup = attemptingGroupOf(table)?.cards;
  const abilityOffered =
    choosingAbility && abilityPickStep ? payableCostOptions(table, abilityPickStep, choosingAbility.id, abilityGroup) : [];
  const abilityCostOption = offeredOption(abilityOffered, abilityOption);
  // A gain of the attempt strip (#2401, an interrupt's "he or she gains a skill from your [TNG] personnel present"): the
  // player picks the skill in the panel first, then the use goes on as the revealed dilemma's picks do.
  // A row of several gain steps (#2641, The Rite of Emergence's "gain Treachery and a skill of your choice") asks for
  // each in turn; a step with one value, a named skill, takes it with no pick.
  const abilityGainSteps = choosingAbility ? valuePickStepsOf(choosingAbility.ability).filter((st) => gainStepActive(table, st)) : [];
  const abilityGainsMade = abilityChoice?.gains ?? [];
  const abilityGainStep = abilityGainSteps[abilityGainsMade.length];
  const abilitySkillStep: ResolveStep | undefined =
    abilityChoice && choosingAbility && abilityGainStep && !deferredGain(abilityGainStep)
      ? {
          step: 'chooseSkill',
          // "Become a species of your choice" (#2945) names a species, not a skill.
          prompt: `Choose a ${abilityGainStep.kind === 'gain' && abilityGainStep.of.kind === 'species' ? 'species' : 'skill'} for ${choosingAbility.targetName}`,
          skills: gainOptionsOfOffer(table, choosingAbility, abilityGainsMade.length),
          onChoose: (skill) => {
            const use = { ...abilityChoice, gains: withSingleGains(choosingAbility, [...abilityGainsMade, skill]) };
            const done = (use.gains?.length ?? 0) >= abilityGainSteps.length;
            if (!done || (choosingAbility.ability.cost && costNeedsPick(choosingAbility.ability.cost))) setAbilityChoice(use);
            else {
              setAbilityChoice(null);
              dispatchAbility(use);
            }
          },
        }
      : undefined;
  // A gain read after the cost (#2563, Vulcan Mindmeld's "a skill from each personnel on this event"): once the cost is
  // picked, its options are read on the table the payment would leave, and the player picks one of them, each combination
  // of one skill per personnel; with one option the use goes on at once.
  const [abilityDeferred, setAbilityDeferred] = useState<{
    use: AbilityUse;
    payment: { ids?: string[]; picks?: string[][]; option?: number };
    at: number;
    options: string[];
    labels: string[];
    prompt: string;
  } | null>(null);
  const deferredFor = abilityDeferred && abilityChoice && sameAbilityUse(abilityDeferred.use, abilityChoice) ? abilityDeferred : null;
  const abilityDeferredStep: ResolveStep | undefined =
    deferredFor && choosingAbility
      ? {
          step: 'chooseSkill',
          prompt: deferredFor.prompt,
          skills: deferredFor.options,
          labels: deferredFor.labels,
          onChoose: (key) => {
            const gains = [...(deferredFor.use.gains ?? [])];
            gains[deferredFor.at] = key;
            setAbilityDeferred(null);
            setAbilityChoice(null);
            dispatch({ type: 'useAttemptAbility', ...deferredFor.use, gains, ...deferredFor.payment });
          },
        }
      : undefined;
  /** The use of an ability once its cost is picked: a gain read after the cost asks for its pick first (#2563). */
  const payAbility = (use: AbilityUse, payment: { ids?: string[]; picks?: string[][]; option?: number }) => {
    const offer = offerOf(use);
    const steps = offer ? valuePickStepsOf(offer.ability).filter((st) => gainStepActive(table, st)) : [];
    const at = steps.findIndex(deferredGain);
    if (offer && at >= 0) {
      const paid = costPaid(table, offer.ability.cost ?? [], offer.id, offer.name, (t) => attemptingGroupOf(t)?.cards, payment, {
        targetId: offer.targetId,
      });
      const costIds = payment.picks ? payment.picks.flat() : (payment.ids ?? []);
      const options = paid ? gainOptionsOf(paid.table, steps[at], offer.targetId, costIds, offer.id) : [];
      if (options.length > 1) {
        return setAbilityDeferred({
          use,
          payment,
          at,
          options: options.map((o) => o.key),
          labels: options.map(gainOptionLabel),
          prompt: deferredGainPrompt(steps[at], offer.name, offer.targetName),
        });
      }
      const gains = [...(use.gains ?? [])];
      gains[at] = options[0]?.key ?? '';
      use = { ...use, gains };
    }
    setAbilityChoice(null);
    dispatchAbility(use, payment);
  };
  // An exchange of cards of the hand (#2921, Rom Professional Soldier): once the card from beneath the mission is picked,
  // the player picks the cards of the hand it takes, then the cost, if any.
  const abilityHandExchange = choosingAbility ? handExchangeOf(choosingAbility.ability) : undefined;
  const abilityHandStep: ResolveStep | undefined =
    abilityChoice && choosingAbility && abilityHandExchange && !abilityChoice.handIds
      ? {
          step: 'orderCost',
          task: `Choose ${abilityHandExchange.original.count} cards in hand to exchange`,
          action: 'Exchange',
          count: abilityHandExchange.original.count,
          cards: table.hand,
          accepts: (ids) => ids.length === abilityHandExchange.original.count,
          onPay: (ids) => {
            const use = { ...abilityChoice, handIds: ids };
            if (choosingAbility.ability.cost && costNeedsPick(choosingAbility.ability.cost)) return setAbilityChoice(use);
            setAbilityChoice(null);
            dispatchAbility(use);
          },
        }
      : undefined;
  const abilityCostStep: ResolveStep | undefined =
    abilityHandStep ??
    abilityDeferredStep ??
    abilitySkillStep ??
    (abilityChoice && choosingAbility && abilityCost && abilityPickStep
      ? {
          step: 'orderCost',
          ...costStepWords(abilityPickStep, abilityCostOption),
          count: costPickCount(abilityPickStep, abilityCostOption),
          // A pick relative to the use's target (#2399, Infinite Combinations) reads it. The card the use brings in is no
          // card of its cost (#2980, an exchange with a card of the hand).
          cards: withoutPicked(
            costCandidates(table, abilityPickStep, choosingAbility.id, abilityGroup, abilityCostOption, choosingAbility.targetId),
            abilityPicks,
          ).filter((c) => c.id !== abilityChoice.replacementId),
          ...costOptionChips(abilityPickStep, abilityOffered, abilityCostOption, setAbilityOption),
          onPay: (ids) => {
            const picks = [...abilityPicks, ids];
            if (picks.length < pickStepsOf(abilityCost).length) return setAbilityPicks(picks);
            setAbilityPicks([]);
            setAbilityOption(undefined);
            payAbility(abilityChoice, {
              ...(picks.length === 1 ? { ids } : { picks }),
              ...(abilityCostOption !== undefined ? { option: abilityCostOption } : {}),
            });
          },
        }
      : undefined);
  const examinedUsed =
    !!examining &&
    // A use while a dilemma is faced (#2618) nests in the dilemma's entry.
    effectiveRecord(game.log)
      .flatMap(attemptAbilityUsesOf)
      .some(
        (u) =>
          u.id === examining.sourceId &&
          (examining.bottom
            ? u.examinedBottom === true && u.examinedId === examining.dilemmaId
            : u.examinedTop === true && u.dilemmaId === examining.dilemmaId),
      );
  const examinedCard = examining && examinedUsed ? findInstanceAnywhere(table, examining.dilemmaId)?.instance : undefined;
  const examineSource = examining && examinedCard ? findInstanceAnywhere(table, examining.sourceId)?.instance : undefined;
  const examineStep: ResolveStep | undefined =
    examinedCard && examineSource
      ? {
          step: 'examineDilemmas',
          cards: [examinedCard],
          ...(examining?.bottom ? { bottom: true as const } : { top: true as const }),
          onContinue: () => setExamining(null),
        }
      : undefined;
  /** A use of an ability of the attempt strip: an examine of the top dilemma opens its panel on the card it examines. */
  const takeStripAbility = (o: AttemptAbilityOffer) => {
    // A gain needs the player's pick of a skill first (#2401).
    if (gainsSkill(o.ability)) {
      const gains = withSingleGains(o, []);
      const use = { id: o.id, index: o.ability.index, targetId: o.targetId, ...(gains.length ? { gains } : {}) };
      const steps = valuePickStepsOf(o.ability).filter((st) => gainStepActive(table, st));
      // Every value has one option (#2641): the use goes on as one with no gain does.
      if (gains.length >= steps.length) return startAbility(o, use);
      return setAbilityChoice(use);
    }
    // A cost the player picks (#2963, Goval's discard from hand) opens its pick first.
    if (o.ability.cost && costNeedsPick(o.ability.cost)) return startAbility(o, { id: o.id, index: o.ability.index, targetId: o.targetId });
    dispatch({ type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
    const top = table.dilemmaStack[0];
    if (examinesTopDilemma(o.ability) && top) setExamining({ sourceId: o.id, dilemmaId: top.id });
  };
  // The picks of the gain steps of an ability made so far (#2398), page state: Honatta's skills of a Medical personnel,
  // then a skill of the player's choice. The next step's picks replace the card's list until the last is picked.
  const [gainChoice, setGainChoice] = useState<{ id: string; index: number; targetId: string; keys: string[] } | null>(null);
  const facingAbilities = (() => {
    const byCard = new Map<
      string,
      { key: string; name: string; title: string; picks: { key: string; text: string; onPick: () => void }[] }
    >();
    const offers = facingDilemmaOffersOf(game);
    const choice =
      gainChoice && offers.some((o) => o.id === gainChoice.id && o.ability.index === gainChoice.index && o.targetId === gainChoice.targetId)
        ? gainChoice
        : null;
    for (const o of offers) {
      const key = `${o.id}:${o.ability.index}`;
      const entry = byCard.get(key) ?? { key, name: o.name, title: `${o.name}: ${o.ability.text}`, picks: [] };
      byCard.set(key, entry);
      const base = { id: o.id, index: o.ability.index, targetId: o.targetId };
      const chosen = choice && choice.id === o.id && choice.index === o.ability.index;
      // While a gain of this card is half picked, only its target's next picks show.
      if (chosen && choice.targetId !== o.targetId) continue;
      // A `replace` (#2085): one pick per card of the discard pile that may take the target's place.
      const replace = replaceStepOf(o.ability);
      // An `exchange` (#2921): one pick per personnel at another mission (or, #2980, of the hand or the discard pile, of
      // the target's cost) that may take the target's place, or per card beneath the mission an exchange of the hand may
      // take, whose cards of the hand are picked next.
      const exchange = presentExchangeOf(o.ability);
      const handExchange = handExchangeOf(o.ability);
      // A requirement replace (#2400): one pick per skill of the dilemma's requirements, "Replace Engineer with 2 Programming".
      const requirement = requirementSkillReplaceOf(o.ability);
      // A subtraction of a level (#2977): one pick per skill named at enough levels, "Subtract one level of Engineer".
      const subtract = requirementSubtractOf(o.ability);
      const steps = valuePickStepsOf(o.ability).filter((st) => gainStepActive(table, st));
      const made = chosen ? choice.keys : [];
      // Two or more gains of one option each (#2984, Chang's Diplomacy and Law) are one pick, as the strip's button is.
      const single = steps.length > 1 && !chosen ? steps.map((st) => gainOptionsOf(table, st, o.targetId)) : [];
      const uses: { use: AbilityUse; text: string; more: boolean }[] =
        single.length && single.every((g) => g.length === 1)
          ? [{ use: { ...base, gains: single.map((g) => g[0].key) }, text: `${o.targetName}: ${o.ability.label}`, more: false }]
          : steps.length
            ? gainOptionsOf(table, steps[made.length], o.targetId).map((g) => ({
                use: { ...base, gains: [...made, g.key] },
                // Reconfigure (#2610): each of the personnel loses it, so the chip names none, "Lose Navigation".
                text: losesNamedFromAll(o.ability) ? g.text.replace(/^loses/, 'Lose') : `${o.targetName} ${g.text}`,
                more: made.length + 1 < steps.length,
              }))
            : replace
              ? replaceOptionsOf(table, replace).map((r) => ({
                  use: { ...base, replacementId: r.id },
                  text: `Replace ${o.targetName} with ${r.card ? cardDisplayName(r.card) : r.id}`,
                  more: false,
                }))
              : handExchange
                ? handExchangeOptionsOf(table, handExchange).map((r) => ({
                    use: { ...base, replacementId: r.id },
                    text: `Exchange ${handExchange.original.count} cards in hand with ${r.card ? cardDisplayName(r.card) : r.id}`,
                    more: false,
                  }))
                : exchange
                  ? exchangeOptionsOf(table, exchange, findInstanceAnywhere(table, o.targetId)?.instance).map((r) => ({
                      use: { ...base, replacementId: r.id },
                      text: `Exchange ${o.targetName} with ${r.card ? cardDisplayName(r.card) : r.id}`,
                      more: false,
                    }))
                  : requirement
                    ? requirementSkillOptionsOf(table).map((skill) => ({
                        use: { ...base, requirementSkill: skill },
                        text: `Replace ${skill} with ${requirement.with.level} ${requirement.with.skill}`,
                        more: false,
                      }))
                    : subtract
                      ? requirementSubtractOptionsOf(table, subtract).map((skill) => ({
                          use: { ...base, requirementSkill: skill },
                          text: `Subtract one level of ${skill}`,
                          more: false,
                        }))
                      : [{ use: base, text: `${o.targetName}: ${o.ability.label}`, more: false }];
      for (const { use, text, more } of uses) {
        entry.picks.push({
          key: `${o.targetId}:${(use.gains ?? []).join(',')}:${use.replacementId ?? ''}:${use.requirementSkill ?? ''}`,
          text,
          onPick: () => {
            if (more) return setGainChoice({ ...base, keys: use.gains ?? [] });
            setGainChoice(null);
            // The cards of the hand an exchange of the hand gives are picked in the panel (#2921).
            if (handExchange) {
              setAbilityChoice(use);
              setAbilityPicks([]);
              setAbilityOption(undefined);
              return;
            }
            startAbility(o, use);
          },
        });
      }
    }
    return [...byCard.values()].filter((a) => a.picks.length > 0);
  })();

  return {
    triggerOffers,
    triggerWindow,
    setTriggerChoice,
    choosingTrigger,
    triggerCostStep,
    endOfTurn,
    endOfTurnOffer,
    availableOrders,
    setOrderChoice,
    choosingOrder,
    orderCostStep,
    abilityOffers,
    setAbilityChoice,
    choosingAbility,
    choosingAbilityInstance,
    abilityCostStep,
    facingAbilities,
    takeStripAbility,
    examineStep,
    examineSource,
    closeExamine: () => setExamining(null),
  };
}

// The cards a later step of a cost of several steps may pick (#2012): never one an earlier step picked. The reducer
// reads each step's candidates on the table the earlier steps left.
function withoutPicked(cards: CardInstance[], picks: string[][]): CardInstance[] {
  const picked = new Set(picks.flat());
  return cards.filter((c) => !picked.has(c.id));
}

// The option of a step with options the pick uses (#2016): the one the player chose, while the hand can pay it, or the
// only one it can pay. Undefined while the player has still to choose, or for a step with no options.
function offeredOption(offered: number[], chosen: number | undefined): number | undefined {
  if (chosen !== undefined && offered.includes(chosen)) return chosen;
  return offered.length === 1 ? offered[0] : undefined;
}

// The chips of the options of a step with options (#2016), only those the hand can pay; none for any other step.
function costOptionChips(
  cost: CostStep,
  offered: number[],
  option: number | undefined,
  choose: (option: number) => void,
): { options?: { text: string; chosen: boolean; onChoose: () => void }[] } {
  const options = costOptionsOf(cost);
  if (!options.length) return {};
  return { options: offered.map((i) => ({ text: options[i].text, chosen: i === option, onChoose: () => choose(i) })) };
}
