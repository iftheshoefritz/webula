import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Tasha Yar Tactical Officer', [
  // (#3018) A "While … attempting a mission" self row, offered for the whole attempt. Her place on her owner's deck is the
  // cost, what comes before "to" (Glossary › actions, p. 15), so she leaves the attempt. The personnel she keeps from the
  // stops is another one present, picked with the cost: one offer, however many are present.
  usedInAttempt({
    text: "While this personnel is attempting a mission, you may place her on top of her owner's deck to prevent one of your personnel present from being stopped by dilemmas until the end of this turn.",
    label: 'Prevent stops by dilemmas',
    cost: [
      { kind: 'choose', of: { kind: 'present', count: 1, test: [{ types: ['personnel'] }], text: 'one of your personnel present' } },
      { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckTop' } },
    ],
    steps: [{ kind: 'forbid', verb: 'stop', of: 'costCards', by: 'dilemmas', until: 'turn' }],
  }),
]);
