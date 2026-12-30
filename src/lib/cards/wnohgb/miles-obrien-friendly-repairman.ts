import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard("Miles O'Brien Friendly Repairman", [
  // A counted gain (#2965): "If your unstopped personnel is present with your equipment, he or she is "equipped with"
  // that equipment." (Glossary › equipped with, p. 17): the equipment of his attempting group.
  selfGain('While this personnel is attempting a [GQ] mission, he is Cunning +1 for each equipment he is equipped with (limit +3).', {
    span: 'attemptingMission',
    attrs: { cunning: 1 },
    mission: { quadrant: 'g' },
    per: { count: 'equipment' },
    limit: 3,
  }),
]);
