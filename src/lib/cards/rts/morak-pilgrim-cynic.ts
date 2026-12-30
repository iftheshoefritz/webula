import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Morak Pilgrim Cynic', [
  selfGain('While this personnel is facing a dilemma at a [DQ] mission he gains Security, Transporters, and Treachery.', {
    span: 'facingDilemma',
    skills: ['Security', 'Transporters', 'Treachery'],
    mission: { quadrant: 'd' },
  }),
]);
