import { pendingTriggersOf, sameTriggerTarget, endOfTurnOffered } from './triggers';
import { responseWindowOf } from './responseWindow';
import { useState } from 'react';
import { type TriggerUsePick, triggerUseStepOf } from './triggerUsePick';
import { ResolveStep } from './ResolvingPanel';
import { availableOrdersOf } from './game/pending';
import { pickPartsOf, costPickCount, costNeedsPick, OrderCostPart } from '../../../lib/orderModels';
import { payableCostOptions, orderCostCandidates, costCandidates } from './orders';
import { attemptAbilitiesOf, type AttemptAbilityOffer, gainSkillOptionsOf, attemptingGroupOf, facingDilemmaOffersOf, replaceOptionsOf } from './attemptAbilities';
import { findInstanceAnywhere, CardInstance } from './tableReducer';
import { examineTopDilemmaStepOf, replaceStepOf, gainsSkill } from '../../../lib/attemptAbilities';
import { effectiveRecord } from './game/record/facts';
import { cardDisplayName } from '../../../lib/cardCount';
import { GameAction } from './game/state';
import type { TableState } from './tableReducer';
import { costOptionsOf } from '../../../lib/orderModels';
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

export function useEffectOffers({ table, game, dispatch }: EffectOffersArgs) {
  const triggerOffers = pendingTriggersOf(game);
  // The response window of those offers (#2006): the ones the player may take now, and whether Pass ends it.
  const triggerWindow = responseWindowOf(triggerOffers);
  // The picks of a trigger's use that asks for cards first (#2093): a discard from hand, a personnel to prevent for.
  // The pick ends when its offer leaves the window.
  const [triggerChoice, setTriggerChoice] = useState<TriggerUsePick | null>(null);
  const choosingTrigger = triggerChoice ? (triggerWindow?.offers.find((o) => sameTriggerTarget(o.target, triggerChoice.target)) ?? null) : null;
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
  // A cost of several parts (#2012) shows one pick per part that takes one, in order: `picks` holds those made.
  // `option` is the option chosen of a part with options (#2016).
  const [orderChoice, setOrderChoice] = useState<{ id: string; index: number; picks: string[][]; option?: number } | null>(null);
  const choosingOrder = orderChoice
    ? (availableOrders.find((o) => o.instance.id === orderChoice.id && o.model.index === orderChoice.index) ?? null)
    : null;
  const orderCostPart = choosingOrder && orderChoice ? pickPartsOf(choosingOrder.model.cost)[orderChoice.picks.length] : undefined;
  const orderOffered = choosingOrder && orderCostPart ? payableCostOptions(table, orderCostPart, choosingOrder.instance.id, choosingOrder.group) : [];
  const orderOption = offeredOption(orderOffered, orderChoice?.option);
  const orderCostStep: ResolveStep | undefined =
    choosingOrder && orderChoice && orderCostPart
      ? {
          step: 'orderCost',
          ...orderCostWords(orderCostPart, orderOption),
          count: costPickCount(orderCostPart, orderOption),
          cards: withoutPicked(orderCostCandidates(table, choosingOrder, orderCostPart, orderOption), orderChoice.picks),
          ...costOptionChips(orderCostPart, orderOffered, orderOption, (option) => setOrderChoice({ ...orderChoice, option })),
          onPay: (ids) => {
            const picks = [...orderChoice.picks, ids];
            if (picks.length < pickPartsOf(choosingOrder.model.cost).length) return setOrderChoice({ ...orderChoice, picks });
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
  // the revealed dilemma, not on the strip: one pick per personnel, and per skill it has for a `gainSkill` step. A
  // pick whose cost takes a card shows that pick in the panel first, as an order's does; page state, not saved.
  const abilityOffers = attemptAbilitiesOf(game);
  type AbilityUse = { id: string; index: number; targetId: string; skill?: string; replacementId?: string };
  const [abilityChoice, setAbilityChoice] = useState<AbilityUse | null>(null);
  // The picks made of an ability's cost of several parts (#2012), and the option of a part with options (#2016), as an
  // order's.
  const [abilityPicks, setAbilityPicks] = useState<string[][]>([]);
  const [abilityOption, setAbilityOption] = useState<number | undefined>(undefined);
  const offerOf = (use: AbilityUse): AttemptAbilityOffer | undefined =>
    abilityOffers.find(
      (o) =>
        o.id === use.id &&
        o.ability.index === use.index &&
        o.targetId === use.targetId &&
        (use.skill === undefined || gainSkillOptionsOf(table, o.targetId).includes(use.skill)),
    );
  const choosingAbility = abilityChoice ? (offerOf(abilityChoice) ?? null) : null;
  const choosingAbilityInstance = choosingAbility ? findInstanceAnywhere(table, choosingAbility.id)?.instance : undefined;
  const dispatchAbility = (use: AbilityUse) => dispatch({ type: 'useAttemptAbility', ...use });
  const startAbility = (o: AttemptAbilityOffer, use: AbilityUse) => {
    if (o.ability.cost && costNeedsPick(o.ability.cost)) {
      setAbilityChoice(use);
      setAbilityPicks([]);
      setAbilityOption(undefined);
    } else dispatchAbility(use);
  };
  const abilityCost = choosingAbility?.ability.cost;
  const abilityCostPart = abilityCost ? pickPartsOf(abilityCost)[abilityPicks.length] : undefined;
  const abilityGroup = attemptingGroupOf(table)?.cards;
  const abilityOffered = choosingAbility && abilityCostPart ? payableCostOptions(table, abilityCostPart, choosingAbility.id, abilityGroup) : [];
  const abilityCostOption = offeredOption(abilityOffered, abilityOption);
  const abilityCostStep: ResolveStep | undefined =
    abilityChoice && choosingAbility && abilityCost && abilityCostPart
      ? {
          step: 'orderCost',
          ...orderCostWords(abilityCostPart, abilityCostOption),
          count: costPickCount(abilityCostPart, abilityCostOption),
          cards: withoutPicked(costCandidates(table, abilityCostPart, choosingAbility.id, abilityGroup, abilityCostOption), abilityPicks),
          ...costOptionChips(abilityCostPart, abilityOffered, abilityCostOption, setAbilityOption),
          onPay: (ids) => {
            const picks = [...abilityPicks, ids];
            if (picks.length < pickPartsOf(abilityCost).length) return setAbilityPicks(picks);
            setAbilityChoice(null);
            setAbilityPicks([]);
            setAbilityOption(undefined);
            dispatch({
              type: 'useAttemptAbility',
              ...abilityChoice,
              ...(picks.length === 1 ? { ids } : { picks }),
              ...(abilityCostOption !== undefined ? { option: abilityCostOption } : {}),
            });
          },
        }
      : undefined;
  // The examine of the top card of the dilemma stack (#2194): page state, the card shown to the player once, read from
  // the live table by the id its use recorded, until the player closes it. An undo of the use closes it too.
  const [examining, setExamining] = useState<{ sourceId: string; dilemmaId: string; text: string } | null>(null);
  const examinedUsed =
    !!examining &&
    effectiveRecord(game.log).some((e) => e.kind === 'attemptAbilityUsed' && e.examinedTop === true && e.id === examining.sourceId && e.dilemmaId === examining.dilemmaId);
  const examinedCard = examining && examinedUsed ? findInstanceAnywhere(table, examining.dilemmaId)?.instance : undefined;
  const examineSource = examining && examinedCard ? findInstanceAnywhere(table, examining.sourceId)?.instance : undefined;
  const examineStep: ResolveStep | undefined =
    examinedCard && examineSource ? { step: 'examineDilemmas', cards: [examinedCard], top: true, onContinue: () => setExamining(null) } : undefined;
  /** A use of an ability of the attempt strip: an examine of the top dilemma opens its panel on the card it examines. */
  const takeStripAbility = (o: AttemptAbilityOffer) => {
    dispatch({ type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
    const top = table.dilemmaStack[0];
    if (examineTopDilemmaStepOf(o.ability) && top) setExamining({ sourceId: o.id, dilemmaId: top.id, text: o.ability.text });
  };
  const facingAbilities = (() => {
    const byCard = new Map<string, { key: string; name: string; title: string; picks: { key: string; text: string; onPick: () => void }[] }>();
    for (const o of facingDilemmaOffersOf(game)) {
      const key = `${o.id}:${o.ability.index}`;
      const entry = byCard.get(key) ?? { key, name: o.name, title: `${o.name}: ${o.ability.text}`, picks: [] };
      byCard.set(key, entry);
      const base = { id: o.id, index: o.ability.index, targetId: o.targetId };
      // A `replace` (#2085): one pick per card of the discard pile that may take the target's place.
      const replace = replaceStepOf(o.ability);
      const uses: { use: AbilityUse; text: string }[] = gainsSkill(o.ability)
        ? gainSkillOptionsOf(table, o.targetId).map((skill) => ({ use: { ...base, skill }, text: `${o.targetName} gains ${skill}` }))
        : replace
          ? replaceOptionsOf(table, replace).map((r) => ({
              use: { ...base, replacementId: r.id },
              text: `Replace ${o.targetName} with ${r.card ? cardDisplayName(r.card) : r.id}`,
            }))
          : [{ use: base, text: `${o.targetName}: ${o.ability.label}` }];
      for (const { use, text } of uses) entry.picks.push({ key: `${o.targetId}:${use.skill ?? ''}:${use.replacementId ?? ''}`, text, onPick: () => startAbility(o, use) });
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
    examineText: examining?.text ?? '',
    closeExamine: () => setExamining(null),
  };
}

// The cards a later part of a cost of several parts may pick (#2012): never one an earlier part picked. The reducer
// reads each part's candidates on the table the earlier parts left.
function withoutPicked(cards: CardInstance[], picks: string[][]): CardInstance[] {
  const picked = new Set(picks.flat());
  return cards.filter((c) => !picked.has(c.id));
}

// The option of a part with options the pick uses (#2016): the one the player chose, while the hand can pay it, or the
// only one it can pay. Undefined while the player has still to choose, or for a part with no options.
function offeredOption(offered: number[], chosen: number | undefined): number | undefined {
  if (chosen !== undefined && offered.includes(chosen)) return chosen;
  return offered.length === 1 ? offered[0] : undefined;
}

// The chips of the options of a part with options (#2016), only those the hand can pay; none for any other part.
function costOptionChips(
  cost: OrderCostPart,
  offered: number[],
  option: number | undefined,
  choose: (option: number) => void,
): { options?: { text: string; chosen: boolean; onChoose: () => void }[] } {
  const options = costOptionsOf(cost);
  if (!options.length) return {};
  return { options: offered.map((i) => ({ text: options[i].text, chosen: i === option, onChoose: () => choose(i) })) };
}

// The words of the pick of a part of an order's cost (#1866): the task and the button. A part with options (#2016)
// names the chosen option, or every option while none is chosen.
function orderCostWords(cost: OrderCostPart, option?: number): { task: string; action: string } {
  if (cost.kind === 'discardFromHand') return { task: `Discard ${cost.count === 1 ? cost.text : `${cost.count} × ${cost.text}`} from your hand`, action: 'Discard' };
  if (cost.kind === 'discardFromHandChoice') {
    const chosen = option === undefined ? undefined : cost.options[option];
    return { task: `Discard ${chosen ? chosen.text : cost.options.map((o) => o.text).join(' or ')} from your hand`, action: 'Discard' };
  }
  if (cost.kind === 'stopPersonnel') return { task: `Stop ${cost.text}`, action: 'Stop' };
  if (cost.kind === 'placeFromHandOnBottom')
    return { task: `Place ${cost.text} from your hand on the bottom of your draw deck`, action: 'Place on bottom' };
  if (cost.kind === 'placePresentOnBottom') return { task: `Place ${cost.text} on the bottom of your draw deck`, action: 'Place on bottom' };
  if (cost.kind === 'placeFromDiscardOnThis' || cost.kind === 'placeFromHandOnThis') return { task: `Place ${cost.text} on this card`, action: 'Place' };
  if (cost.kind === 'destroyThis') return { task: 'Destroy this card', action: 'Destroy' };
  return { task: '', action: 'Use' };
}
