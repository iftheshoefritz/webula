import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('The Rite of Emergence', [
  // An interrupt of the hand (#2641), offered for the whole attempt. The cost is two random discards from the hand, each
  // rolled by the page before the dispatch on the hand the one before it left, never the interrupt itself
  // (`withShuffleOrders`), so an undo, a redo and a reload discard the same two. "Host." is a keyword of the card data.
  // Treachery is a named skill with no pick, and "a skill of your choice" is any skill; both last until the end of
  // the turn, past the attempt's end.
  usedInAttempt({
    text: 'When your Host is attempting a mission, discard two random cards from hand to make him or her gain Treachery and a skill of your choice until the end of this turn.',
    label: 'Gain Treachery and a skill',
    source: 'hand',
    who: [{ types: ['personnel'], keywords: ['host'] }],
    cost: [
      { kind: 'discard', of: { kind: 'randomFromHand' } },
      { kind: 'discard', of: { kind: 'randomFromHand' } },
    ],
    steps: [
      { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'namedSkill', skill: 'Treachery' }, until: 'turn' },
      { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'turn' },
    ],
  }),
]);
