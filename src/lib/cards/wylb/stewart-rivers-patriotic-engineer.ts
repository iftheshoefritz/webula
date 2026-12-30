import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { download, shuffle } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Stewart Rivers Patriotic Engineer', [
  // "Order - Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once
  // each turn." (#1960) The card data writes the keyword "Decay: 3.", which `downloadTakes` reads as "decay".
  ordered({
    text: 'Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once each turn.',
    cost: [
      { kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'], keywords: ['decay'] }], text: 'a Decay event' } },
    ],
    limit: ONCE_EACH_TURN,
    steps: [download(1, 'a non-Decay event or interrupt', [{ types: ['event', 'interrupt'], notKeywords: ['decay'] }]), shuffle()],
  }),
]);
