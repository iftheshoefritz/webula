import { download } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { LOSE_FIVE_TO_DOWNLOAD } from './shared';

export default defineCard('Charles Whatley Professional Admiral', [
  whenPlayed(
    'When you play this personnel, you may lose 5 points to download up to two [E] personnel, then place them on your [HQ] {Mouth of the Wormhole}.',
    {
      ...LOSE_FIVE_TO_DOWNLOAD({
        ...download(2, 'up to two [E] personnel', [{ types: ['personnel'], icons: ['[e]'] }]),
        to: { kind: 'headquarters', titled: 'Mouth of the Wormhole' },
      }),
      text: 'You may lose 5 points to download up to two [E] personnel, then place them on your [HQ] {Mouth of the Wormhole}.',
    },
  ),
]);
