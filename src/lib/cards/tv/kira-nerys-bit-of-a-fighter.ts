import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Kira Nerys Bit of a Fighter', [
  selfGain(
    'While you have ten or more cards in your discard pile, this personnel is Cunning +1 and gains Diplomacy, Leadership, and Officer.',
    {
      span: 'attemptingMission',
      attrs: { cunning: 1 },
      skills: ['Diplomacy', 'Leadership', 'Officer'],
      table: { count: 'discardPile', anyOf: [{}], min: 10 },
    },
  ),
]);
