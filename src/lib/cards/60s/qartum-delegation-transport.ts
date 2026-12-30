import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Qartum Delegation Transport', [
  whenPlayed('When you play this ship, you may download {Latinum Storage}.', playDownload('Latinum Storage', titled('Latinum Storage'))),
]);
