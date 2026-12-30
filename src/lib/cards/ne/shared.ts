// The helpers that more than one card of NE uses. A helper of one card is in that card's file.

import type { AbilityInput } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

// "When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that.": the
// text of Relam and of Mareth, one row for both (#2847).
export const preventOwnStopForEvent = (): AbilityInput => ({
  ...preventAboutTo(
    'When this personnel is about to be stopped by a dilemma, you may discard an event from hand to prevent that.',
    'self',
    ['stop'],
    (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
    { self: true },
  ),
  rank: 10,
});
