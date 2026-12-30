import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Hugh Rogue Borg', [
  // The cost destroys an equipment of his away team or crew (`present`, #2788), and his attributes rise by its printed
  // cost (`discardedCost`, #2599, a card the cost moved from play to the discard pile), until the end of the turn.
  usedInAttempt({
    text: "While this personnel is facing a dilemma, you may destroy your equipment present to add its cost to this personnel's attributes until the end of the turn.",
    label: "Attributes + an equipment's cost",
    window: 'facingDilemma',
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['equipment'] }], text: 'your equipment present', present: true } }],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: 'discardedCost', until: 'turn' }],
  }),
]);
