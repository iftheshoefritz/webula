import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard("Deanna Troi Par'Mach'kai", [
  // A personnel's ability to another personnel present (#2788): one offer per unstopped [AU][TNG] personnel of her
  // group who costs 3 or more, herself too (she costs 4). The cost destroys the player's Quantum Incursions, by title.
  usedInAttempt({
    text: 'While your [AU][TNG] personnel present who costs 3 or more is facing a dilemma, you may destroy your {Quantum Incursions} to have him or her gain a skill of your choice until the end of that dilemma.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], allIcons: ['[au]', '[tng]'], costAtLeast: 3 }],
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ titles: ['quantum incursions'] }], text: 'your {Quantum Incursions}' } }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'dilemma' }],
  }),
]);
