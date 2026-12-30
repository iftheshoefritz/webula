import { defineCard } from '../model';
import { playDownload, otherSpeciesHere } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Mavek Science Officer', [
  // "When you play this personnel, if your non-Cardassian is at this mission, you may download an equipment."
  whenPlayed('When you play this personnel, if your non-Cardassian is at this mission, you may download an equipment.', {
    ...playDownload('an equipment', { types: ['equipment'] }),
    condition: otherSpeciesHere('cardassian', 'Cardassian'),
  }),
]);
