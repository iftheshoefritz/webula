import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Standard Punishment', [
  // An interrupt of the hand (#2401), offered for the whole attempt: the trigger "your personnel is attempting a
  // mission" is a state. "Each of your [AU][Pa] personnel" are those of the attempting group with both icons
  // (`involved`): no other personnel of the player's takes part in the attempt, so a change to one would read nowhere.
  usedInAttempt({
    text: 'When your personnel is attempting a mission, make each of your [AU][Pa] personnel attributes +1 until the end of this mission attempt.',
    label: 'Attributes +1',
    source: 'hand',
    who: [{ types: ['personnel'], allIcons: ['[au]', '[pa]'] }],
    steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
  }),
]);
