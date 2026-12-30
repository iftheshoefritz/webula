import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Niles', [
  whenPlayed('When you play this personnel, you may download {Retaliation}.', playDownload('Retaliation', titled('Retaliation'))),
]);
