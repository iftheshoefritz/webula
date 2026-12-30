import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Confessions in the Pale Moonlight', [
  // (#2564) An event of the core, a "While … is attempting a mission" one: "(When/While) . . . is attempting a mission"
  // triggers process and may be used at any time until the end of step 4.a (3.h), and until the end of the mission
  // attempt (5.a) (Glossary › attempting missions, p. 16). The cost destroys this event, to the discard pile; the
  // chosen [Fed] [DS9] Treachery personnel gains a skill of the player's choice until the end of the turn. The R2 and
  // VP printings share the title, and the row.
  usedInAttempt({
    text: 'While your [Fed][DS9] Treachery personnel is attempting a mission, you may destroy this event to make him or her gain a skill of your choice until the end of this turn.',
    label: 'Gain a skill',
    window: 'attempting',
    source: 'core',
    who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'], skills: ['treachery'] }],
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'turn' }],
  }),
]);
