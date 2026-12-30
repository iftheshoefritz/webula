import { returnEvent } from '../../effectSteps';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Rule of Acquisition #76', [
  mustCommand('event', 3, '[Fer]'),
  // "Order - Return a Rule to its owner's hand." (#2553) No cost. The verb return of one event in play with the keyword
  // Rule, this card among them, so one is always there to return; in a practice game the owner's hand is the player's.
  ordered({
    text: "Return a Rule to its owner's hand.",
    cost: [],
    steps: [returnEvent('Rule', [{ keywords: ['rule'] }])],
  }),
]);
