import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Founder Leader Forbidding Judge', [
  whenPlayed('When you play this personnel, you may download a Changeling.', playDownload('a Changeling', { species: ['changeling'] })),
]);
