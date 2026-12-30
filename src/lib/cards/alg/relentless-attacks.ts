import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Relentless Attacks', [
  // An interrupt of the hand (#2599), a "While" one. "Present with three [Voy] Treachery personnel" is counted among
  // the others of the group than the chosen personnel (`targetPresentWith`; Other Important Rules › Present, p. 13).
  usedInAttempt({
    text: 'While your personnel present with three [Voy] Treachery personnel is facing a dilemma, you may discard a card from hand to make that personnel attributes +3 until the end of that dilemma.',
    label: 'Attributes +3',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'] }],
    targetPresentWith: [{ count: 3, test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }] }],
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(3) }],
  }),
]);
