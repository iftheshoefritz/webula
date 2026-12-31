// The prompt of the instruction kind `exchange` (#3230): the verb exchange (#2302) owns its prompt, by its places. The
// branches keep the order of the `exchange` case of `stageView` (`useEffectStages.ts`) they came from.

import { exchangeAffiliationOf, type ExchangeInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { discardPileCards } from '../../../orders';
import { exchangeCandidatesOf, exchangeMatches, personnelCandidateGroups } from '../../../personnelChoice';
import type { PromptContext } from '../stage';
import {
  coreExchangeCandidatesOf,
  discardExchangeCandidatesOf,
  discardExchangeTakes,
  faceExchangeCandidatesOf,
  handDiscardExchangeCandidatesOf,
  thisDiscardExchangeCandidatesOf,
  topBeneathExchangeCandidatesOf,
} from './run';

/** The panel or prompt of a stage an exchange leads, or undefined for none. */
export function exchangePrompt(
  step: ExchangeInstruction,
  { table, game, send, pendingTrigger, sourceId }: PromptContext,
): ResolveStep | undefined {
  const affiliation = exchangeAffiliationOf(step);
  if (step.original.place.kind === 'sourceCard' && step.replacement.place.kind === 'core') {
    // A card beneath a mission for one of the core (#2568): one card of the filter, or none.
    const what = step.filter?.find((f) => f.kind === 'keyword')?.text ?? 'a card';
    const cards = coreExchangeCandidatesOf(table, step);
    return {
      step: 'orderCost',
      task: `Exchange this card with ${what} in your core`,
      action: 'Exchange',
      count: 1,
      upTo: true,
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  if (step.original.place.kind === 'drawDeckTop' && step.replacement.place.kind === 'beneathMission') {
    // Ishka Moogie (#3042): the top card of the draw deck, shown because it is examined, and one card beneath the
    // titled mission, picked together; none only with no top card or no card beneath.
    const top = table.drawDeck[0];
    const beneath = topBeneathExchangeCandidatesOf(table, step);
    const any = !!top && beneath.length > 0;
    return {
      step: 'orderCost',
      task: `Exchange the top card of your deck with a card beneath your ${step.replacement.place.title ?? 'mission'}`,
      action: 'Exchange',
      count: any ? 2 : 0,
      ...(any ? {} : { noPick: true as const }),
      cards: any ? [top, ...beneath] : [],
      accepts: (ids) => (any ? ids.length === 2 && ids.includes(top.id) : ids.length === 0),
      onPay: (ids) => send({ ids: ids.filter((id) => id !== top?.id) }),
    };
  }
  if (step.replacement.place.kind === 'beneathMission') {
    // Telle Macet's Aide (#2187): one dilemma beneath the attempted mission, or none.
    if (!pendingTrigger) return undefined;
    const cards = faceExchangeCandidatesOf(game, pendingTrigger);
    const task = `Exchange that dilemma with a ${step.filter?.some((f) => f.kind === 'dual') ? 'dual ' : ''}dilemma beneath this mission`;
    return { step: 'orderCost', task, action: 'Exchange', count: 1, upTo: true, cards, onPay: (ids) => send({ ids }) };
  }
  if (step.original.all && step.replacement.place.kind === 'drawDeckBottom') {
    // Yelgrun Blunt Negotiator (#3055): the whole hand, shuffled, for as many cards of the bottom of the deck: a confirm.
    return {
      step: 'orderCost',
      task: table.hand.length
        ? 'Shuffle your hand and exchange it for an equal number of cards from the bottom of your deck'
        : 'Your hand is empty: no card is exchanged',
      action: table.hand.length ? 'Exchange' : 'Done',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  }
  if (step.replacement.place.kind === 'drawDeckTop') {
    // Seven of Nine Efficient Analyst (#2023): a hand card for the top card of the draw deck, or none.
    return { step: 'exchangeTop', hand: table.hand, deck: table.drawDeck.length, onExchange: (id) => send(id ? { handId: id } : {}) };
  }
  if (step.original.place.kind === 'discardPile') {
    // Observation Drone (#2282): the discard pile's pick, and as many cards of the draw deck.
    return {
      step: 'fromDiscard',
      max: step.original.upTo ?? 1,
      cards: discardPileCards(table),
      deck: table.drawDeck,
      onTake: (ids, deckIds) => send({ ids, deckIds: deckIds ?? [] }),
    };
  }
  if (step.original.place.kind === 'hand' && step.replacement.place.kind === 'discardPile') {
    // Ke Hovath The Sirah (#3043): a card of the hand and one of the discard pile, picked together, or none.
    const { hand, discard } = handDiscardExchangeCandidatesOf(table, step);
    const pairOf = (ids: string[]) => {
      const fromHand = hand.find((c) => ids.includes(c.id));
      const fromDiscard = discard.find((c) => ids.includes(c.id));
      return fromHand && fromDiscard ? { fromHand, fromDiscard } : null;
    };
    return {
      step: 'orderCost',
      task: `Exchange ${step.original.testText ?? 'a card'} from hand with ${step.replacement.testText ?? 'a card'} in your discard pile`,
      action: 'Exchange',
      count: 2,
      upTo: true,
      cards: [...hand, ...discard],
      accepts: (ids) => ids.length === 0 || (ids.length === 2 && pairOf(ids) !== null),
      onPay: (ids) => {
        const pair = pairOf(ids);
        send(pair ? { handId: pair.fromHand.id, ids: [pair.fromDiscard.id] } : {});
      },
    };
  }
  if (step.original.place.kind === 'thisCard' && step.replacement.place.kind === 'discardPile') {
    // Borum Selfless Hero (#3043): one card of the discard pile for the ability's own card; none only with none there.
    const cards = thisDiscardExchangeCandidatesOf(table, step, sourceId);
    return {
      step: 'orderCost',
      task: `Exchange this personnel with ${step.replacement.testText ?? 'a card'} in your discard pile`,
      action: 'Exchange',
      count: Math.min(1, cards.length),
      ...(cards.length ? {} : { noPick: true as const }),
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  if (step.replacement.place.kind === 'discardPile') {
    // Orb of Prophecy and Change (#2955): a personnel present and one of the discard pile, picked together, or none.
    const { present, discard } = discardExchangeCandidatesOf(table, step);
    const pairOf = (ids: string[]) => {
      const onTable = present.find((c) => ids.includes(c.id));
      const fromDiscard = discard.find((c) => ids.includes(c.id));
      return onTable && fromDiscard && discardExchangeTakes(table, step, onTable, fromDiscard) ? { onTable, fromDiscard } : null;
    };
    return {
      step: 'orderCost',
      task: 'Exchange a personnel present with a personnel of the same affiliation in your discard pile',
      action: 'Exchange',
      count: 2,
      upTo: true,
      cards: [...present, ...discard],
      accepts: (ids) => ids.length === 0 || (ids.length === 2 && pairOf(ids) !== null),
      onPay: (ids) => {
        const pair = pairOf(ids);
        send(pair ? { tableId: pair.onTable.id, ids: [pair.fromDiscard.id] } : {});
      },
    };
  }
  if (step.original.place.kind !== 'commandedPersonnel') return undefined;
  return {
    step: 'exchange',
    // Vidiian Organ Bank (#1765): a [Vid] personnel of the hand and an unstopped one on the table; Alternate Identity
    // (#2658): a [Rom] one, the replaced one to the discard pile.
    ...exchangeCandidatesOf(table, affiliation),
    onExchange: (handId, tableId) => send({ handId, tableId }),
    ...(affiliation !== undefined ? { affiliation } : {}),
    ...(affiliation !== undefined && step.originalTo === 'discard' ? { toDiscard: true as const } : {}),
    // The Crossing (#1826): two personnel of the same affiliation, the replaced one to the discard pile.
    ...(affiliation === undefined
      ? {
          replace: {
            matches: (handId: string, tableId: string) => {
              const hand = table.hand.find((c) => c.id === handId);
              const onTable = personnelCandidateGroups(table)
                .flatMap((g) => g.cards)
                .find((c) => c.id === tableId);
              return !!hand && !!onTable && exchangeMatches(hand, onTable.card);
            },
          },
        }
      : {}),
  };
}
