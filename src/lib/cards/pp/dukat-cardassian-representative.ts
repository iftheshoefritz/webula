import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed, ordered } from '../effectAbilities';
import { destroyEvent } from '../../effectSteps';

export default defineCard('Dukat Cardassian Representative', [
  // "Choose one: download X or download Y" is one download whose tests are OR-ed (#2848). A [Dom] card is of the
  // Dominion affiliation: the card data holds no affiliation among the icons (#2739).
  whenPlayed(
    'When you play this personnel, you may choose one: download {Ruling Council} or download a [Dom] card.',
    playDownload('Ruling Council or a [Dom] card', titled('Ruling Council'), { affiliations: ['dominion'] }),
  ),
  // "Order - Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event." (#2016) A hand
  // holds no dilemma or mission, so the non-personnel cards are its ships, equipment, events and interrupts.
  ordered({
    text: 'Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event.',
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHandChoice',
          options: [
            { count: 3, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'three non-personnel cards' },
            { count: 2, test: [{ icons: ['[tn]'] }], text: 'two [TN] cards' },
          ],
        },
      },
    ],
    steps: [destroyEvent()],
  }),
]);
