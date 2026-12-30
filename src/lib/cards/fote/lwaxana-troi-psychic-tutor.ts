import { defineCard } from '../model';
import { downloadSteps, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Lwaxana Troi Psychic Tutor', [
  whenPlayed(
    'When you play this personnel, you may download up to two cards. Those cards must be {Common Ground}, {Disadvantage Into Advantage}, or {New Life}.',
    {
      steps: downloadSteps(2, 'Common Ground, Disadvantage Into Advantage, or New Life', [
        titled('Common Ground', 'Disadvantage Into Advantage', 'New Life'),
      ]),
      text: 'You may download up to two cards: Common Ground, Disadvantage Into Advantage, or New Life.',
    },
  ),
]);
