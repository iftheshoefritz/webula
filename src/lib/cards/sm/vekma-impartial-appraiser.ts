import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Vekma Impartial Appraiser', [
  whenPlayed(
    'When you play this personnel, you may download a Human personnel.',
    playDownload('a Human personnel', { types: ['personnel'], species: ['human'] }),
  ),
]);
