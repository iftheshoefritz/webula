import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Winn Adami Devious Manipulator', [
  whenPlayed(
    'When you play this personnel, you may download a Treachery Bajoran.',
    playDownload('a Treachery Bajoran', { species: ['bajoran'], skills: ['treachery'] }),
  ),
]);
