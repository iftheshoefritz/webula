import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('We Require Your Expertise', [
  // An interrupt of the hand (#2642), offered for the whole attempt as Standard Punishment is (Glossary › attempting
  // missions, p. 16). "Your captive" is a personnel of the brig, read on its printed card (`captive`, Other Important
  // Rules › Brig and Captives, p. 13). "Or a personnel you do not own on your Holoprogram event" is not modelled: every
  // card of the solo table is the player's own, so no such personnel exists there (#2242, #2443).
  usedInAttempt({
    text: 'When your Android or Hologram is attempting a mission, he or she gains all skills from your captive or a personnel you do not own on your Holoprogram event until the end of the mission attempt.',
    label: "A captive's skills",
    source: 'hand',
    who: [
      { types: ['personnel'], species: ['android'] },
      { types: ['personnel'], species: ['hologram'] },
    ],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'copy', from: [{ of: { kind: 'captive', text: 'your captive' }, take: { all: ['skills'] } }] },
        until: 'attempt',
      },
    ],
  }),
]);
