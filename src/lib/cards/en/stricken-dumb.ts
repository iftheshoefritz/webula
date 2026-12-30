import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Stricken Dumb', [
  // An interrupt of the hand (#2399): the verb lose, all the target's skills, until the end of that dilemma.
  usedInAttempt({
    text: 'When your personnel is facing a dilemma, discard a card from hand to make that personnel lose all his or her skills until the end of that dilemma.',
    label: 'Lose all skills',
    window: 'facingDilemma',
    source: 'hand',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [{ kind: 'lose', target: 'chosenPersonnel', of: 'allSkills', until: 'dilemma' }],
  }),
]);
