import { defineCard } from '../model';
import { immuneToDilemmas } from '../modifierAbilities';

export default defineCard("Tom Paris Father of the Kuvah'magh", [
  immuneToDilemmas('While this personnel is attempting a [DQ] mission aboard your [Kli] ship, he cannot be stopped by dilemmas.', {
    stop: true,
    when: { mission: { quadrant: 'd' }, shipAffiliation: 'klingon' },
  }),
]);
