import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard('Varis Sul Tetrarch of the Paqu', [
  selfGain('While a [Baj] Leadership personnel is in your discard pile, this personnel gains Diplomacy and Leadership.', {
    span: 'attemptingMission',
    skills: ['Diplomacy', 'Leadership'],
    table: { count: 'discardPile', anyOf: [{ affiliation: 'bajoran', personnel: true, skills: [SKILL_INDEX.leadership] }], min: 1 },
  }),
]);
