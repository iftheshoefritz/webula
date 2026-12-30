import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Soval Idealist', [
  selfGain('While you have no cards in hand, this personnel gains Biology, Exobiology, and Geology.', {
    span: 'attemptingMission',
    skills: ['Biology', 'Exobiology', 'Geology'],
    table: { count: 'hand', max: 0 },
  }),
]);
