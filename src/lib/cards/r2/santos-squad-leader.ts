import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Santos Squad Leader', [
  // (#3017, 13a-2 of #2758) A "While … attempting a mission" action of his own, for the whole attempt. The cost destroys
  // one of the player's events in play (`commanded`), and his attributes rise by that event's printed cost
  // (`discardedCost`, the card the cost named, not the cards placed on it, which go to the discard pile with it), until
  // the end of the attempt. The text sets no limit: each use destroys another event.
  usedInAttempt({
    text: "While this personnel is attempting a mission, you may destroy your event to add that event's cost to this personnel's attributes until the end of that mission attempt.",
    label: "Attributes + an event's cost",
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'your event' } }],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: 'discardedCost', until: 'attempt' }],
  }),
]);
