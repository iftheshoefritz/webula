// The filter of a "When your <personnel> is killed" row (#2637): the printed card of a killed personnel, which the
// `killed` event names only by its instance id and name. Only a dilemma Resolve's `kill` gives that event, so the
// personnel is in the discard pile by the time the row is offered; a personnel discarded by hand is no kill and offers
// nothing. The rows are in the card definitions (`src/lib/cards/`).

import { downloadTakes, type DownloadTest } from '../../effectSteps';
import type { GameEventOf, TriggerContext } from '../model';

/**
 * Whether a personnel of the `killed` event passes `test`, read from its printed card in the discard pile: We're
 * Everywhere's "your Shape-shifter", Shri-tal's "your [Car] personnel". A killed card no longer in the discard pile
 * passes nothing.
 */
export const killedPersonnelPasses =
  (test: DownloadTest[]) =>
  (event: GameEventOf<'killed'>, { view }: TriggerContext): boolean =>
    event.cards.some((c) => {
      const card = view.discard.find((d) => d.id === c.id);
      return !!card && card.type === 'personnel' && downloadTakes({ test }, card.row);
    });
