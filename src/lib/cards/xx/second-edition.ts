import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { shuffle, drawIfPicked } from '../../effectSteps';

export default defineCard('Second Edition', [
  // "Download a copy of a personnel you command. If that personnel is an [AU] personnel, draw a card.
  // Destroy this event." A copy is a card of the same title; the brig is not commanded. The download chooses in the
  // carousel with "Choose cards in a carousel" on, with no panel, and in the panel with it off (#2464).
  resolvedAs(
    'Download a copy of a personnel you command. If that personnel is an [AU] personnel, draw a card. Destroy this event.',
    [
      { kind: 'download', of: { kind: 'copyOfCommanded' }, upTo: 1, to: { kind: 'hand' } },
      shuffle(),
      drawIfPicked([{ icons: ['[au]'] }], 1),
    ],
    { prompt: 'inPlace' },
  ),
]);
