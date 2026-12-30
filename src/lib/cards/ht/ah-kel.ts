import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Ah-Kel', [
  whenPlayed('When you play this personnel, you may download {Smuggling Run}.', playDownload('Smuggling Run', titled('Smuggling Run'))),
]);
