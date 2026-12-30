import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { ordered } from '../effectAbilities';

export default defineCard('Revised Doctor Mass Murderer', [
  // "Order - Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt." (#1960) The
  // title test matches a persona by prefix, so "The Doctor Emergency Medical Hologram" passes "the doctor".
  ordered({
    text: 'Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt.',
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ titles: ['the doctor', 'revised doctor'] }],
          text: 'a card titled {The Doctor} or Revised Doctor',
        },
      },
    ],
    steps: [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
  }),
]);
