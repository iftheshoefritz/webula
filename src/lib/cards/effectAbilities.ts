// The abilities of the effect-step rows (#1998): a "when you play" model, an event's resolve model and an order,
// each an action that wraps one row, and the draw of the keyword Ritual. A leaf, as `model.ts` is (it says why): it
// imports the row types and the leaf builders, never a registry.

import { draw, type Instruction } from '../effectSteps';
import type { OrderModel } from '../orderModels';
import { tableCondition, type PlayRow } from '../playModels/rows';
import type { ResolveModel } from '../resolveModels';
import { commandsNoOtherEvent } from '../tableView';
import type { AbilityInput } from './model';

/**
 * The "when you play" `row` of `clause`, "When you play this personnel, …": a response to the card's own play
 * (Glossary › playing a card, steps 8–9, p. 18), of no special type, mandatory when the clause has no "may".
 */
export const whenPlayed = (clause: string, row: PlayRow): AbilityInput => ({
  clause,
  is: 'action',
  opens: { when: 'play.played' },
  response: 'other',
  ...(/\bmay\b/i.test(clause) ? {} : { mandatory: true }),
  model: { concern: 'play', row },
});

/**
 * The effect `row` a play's optional cost buys (#3089), "You may play this personnel at cost +3 to download two cards.":
 * the cost ability quotes that sentence, and `clause` is the text that follows it, "Those cards must be …".
 */
export const boughtByCost = (clause: string, row: PlayRow): AbilityInput => whenPlayed(clause, { ...row, onlyWithCostChoice: true });

/**
 * The draw of the keyword Ritual (#3111), which each event with it calls. The card data keeps the keyword and drops its
 * reminder text: "Ritual. (When you play this event, if you do not command a Ritual, draw a card. Cards you own cannot
 * destroy this event.)", the wording of Errata 2 of The Continuing Committee to Alvera Tree Ritual, 3 February 2013
 * (https://cardguide.fandom.com/wiki/Alvera_Tree_Ritual_(Errata_2)_(PP)). The rulebook, version 4, does not name it.
 * A Ritual that a card places in the core is not played, so it draws nothing (Glossary › play and place, p. 18). The
 * second sentence is not modelled. A title holds one play model, so a Ritual with a "when you play" clause of its own
 * must join this draw to it.
 */
export const ritualDraw = (): AbilityInput => ({
  ...whenPlayed('When you play this event, if you do not command a Ritual, draw a card.', {
    steps: [draw(1)],
    condition: tableCondition(commandsNoOtherEvent({ keyword: 'ritual' }, { text: 'you do not command another Ritual' })),
    conditionAtPlay: true,
    text: 'Draw a card.',
  }),
  printed: true,
});

/**
 * The effect of an event, `steps`, of `clause`, the text it resolves: the card's own play. `options.prompt` is how
 * the table shows the steps (`ResolveModel`'s `prompt`); `options.needsOpponentDilemmaPile` keeps it to a bot game.
 */
export const resolvedAs = (
  clause: string,
  steps: Instruction[],
  options: Pick<ResolveModel, 'prompt' | 'needsOpponentDilemmaPile'> = {},
): AbilityInput => ({
  clause,
  is: 'action',
  opens: { play: true },
  model: {
    concern: 'resolve',
    row: {
      steps,
      ...(options.prompt ? { prompt: options.prompt } : {}),
      ...(options.needsOpponentDilemmaPile ? { needsOpponentDilemmaPile: true as const } : {}),
    },
  },
});

/** The order `row`, of the clause "Order - <its text>", with its limit. */
export const ordered = (row: Omit<OrderModel, 'title' | 'index'>, clause = `Order - ${row.text}`): AbilityInput => ({
  clause,
  is: 'action',
  opens: { order: true },
  ...(row.limit ? { limit: row.limit } : {}),
  model: { concern: 'order', row },
});

/**
 * An order the table does not model (#1998): it keeps its place, so the `index` of each order after it still
 * matches the card's text, and `indexOf('order')` yields nothing for it.
 */
export const unmodelledOrder = (clause: string): AbilityInput => ({ clause, is: 'action', opens: { order: true } });
