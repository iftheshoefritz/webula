import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Ekoor', [
  whenPlayed('When you play this personnel, you may download {Arrest Order}.', playDownload('Arrest Order', titled('Arrest Order'))),
]);
