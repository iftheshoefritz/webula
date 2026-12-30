import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Secret Agenda', [
  // Only the first clause (#2598), Natural Instincts' shape: "name a skill" is the shared "choose a value" of a skill,
  // less those any unstopped personnel facing the dilemma has on the table now (`noneFacingHas`). Its Order examines
  // an opponent's hand (#2443): not modelled.
  usedInAttempt({
    text: 'When your [Rom] Leadership personnel is facing a dilemma, name a skill that none of your personnel facing that dilemma has. That [Rom] Leadership personnel gains that skill until the end of that dilemma.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['romulan'], skills: ['leadership'] }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [], noneFacingHas: true }, until: 'dilemma' }],
  }),
]);
