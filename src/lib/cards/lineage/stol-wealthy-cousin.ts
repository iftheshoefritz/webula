import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Stol Wealthy Cousin', [
  // A counted gain (#2965): the other personnel of his attempting group that are not Ferengi, as the attempt starts.
  selfGain('While this personnel is attempting a mission, he is attributes +1 for each non-Ferengi personnel present (limit +3).', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    per: { count: 'partners', anyOf: [{ notTraits: ['ferengi'] }] },
    limit: 3,
  }),
]);
