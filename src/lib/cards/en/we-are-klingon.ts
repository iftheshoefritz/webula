import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { COMMANDS_KAHLESS } from './shared';

export default defineCard('We Are Klingon', [
  // An interrupt of the hand (#2642), offered for the whole attempt as Standard Punishment is (Glossary › attempting
  // missions, p. 16). "+3 if you command {Kahless}" is the +1 times 3 while Kahless, any subtitle, is in play (Glossary
  // › naming cards, p. 18), read when it is used.
  usedInAttempt({
    text: 'When your [Kli] personnel is attempting a mission, he or she is Strength +1 until the end of that mission attempt (or +3 if you command {Kahless}).',
    label: 'Strength +1 (+3 with Kahless)',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['klingon'] }],
    steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: { strength: 1 }, by: { when: COMMANDS_KAHLESS, times: 3 } }],
  }),
]);
