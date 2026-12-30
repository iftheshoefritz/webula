import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Kaga Melodious Epicure', [
  whenPlayed('When you play this personnel, you may download {Gagh Tek Or}.', playDownload('Gagh Tek Or', titled('Gagh Tek Or'))),
]);
