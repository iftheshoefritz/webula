// The card selectors of the shared interpreter (#2315, #2266 › "The design"): a row names a selector (`CardSelector`),
// and the interpreter reads it once when the stage runs. A verb acts on the cards it gives, and "for each" is control
// flow over them: Hostile Takeover's stop, Risa Shore Leave's score per species and Building a Bridge's draw per Vorta
// all read the users of the cover here.

import type { CardSelector } from '../../../../lib/effectSteps';
import type { RecordEntry } from './record/entries';

/**
 * The card ids a selector names. `used` is the trigger entry of a trigger's stage: its `eventUsers` are the users of the
 * cover of its `missionCompleted` event (#2262), as the use recorded them, whether or not they are still on the table. A
 * stage of another subject, and an entry from before the cover, give none.
 */
export function selectedCardsOf(of: CardSelector, used: RecordEntry | undefined): string[] {
  switch (of.kind) {
    case 'coverUsers':
      return used?.kind === 'triggerUsed' && Array.isArray(used.eventUsers) ? used.eventUsers : [];
  }
}
