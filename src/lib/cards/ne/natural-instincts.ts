import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Natural Instincts', [
  // An interrupt of the hand (#2399). "Name a skill" is the shared "choose a value" of a skill, less those any unstopped
  // personnel facing the dilemma has on the table now (`noneFacingHas`).
  usedInAttempt({
    text: 'When your Bajoran Resistance personnel is facing a dilemma, name a skill that none of your personnel facing that dilemma has. That Bajoran Resistance personnel gains that skill until the end of that dilemma.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ keywords: ['bajoran resistance'] }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [], noneFacingHas: true }, until: 'dilemma' }],
  }),
]);
