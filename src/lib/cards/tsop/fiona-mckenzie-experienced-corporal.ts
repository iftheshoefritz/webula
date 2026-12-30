import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Fiona McKenzie Experienced Corporal', [
  // (#2970, 10a-3 of #2842) A "While … facing a dilemma" action of her own, with no limit: each use discards a card.
  // "Three MACO personnel … present with her" are three others of the attempting group (`presentWith`): "If a card is
  // aboard a ship, it is present with any other personnel and equipment aboard the same ship" (Other Important Rules ›
  // Present, p. 13). The change goes to one [SF] personnel of the group, Fiona too.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, if three MACO personnel are present with her, you may discard a card from hand to make a [SF] personnel present attributes +2 until the end of that dilemma.',
    label: 'Attributes +2',
    window: 'facingDilemma',
    presentWith: { count: 3, test: [{ types: ['personnel'], keywords: ['maco'] }] },
    who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) }],
  }),
]);
