// The card selectors of the shared interpreter (#2315, #2266 › "The design"): a row names a selector (`CardSelector`),
// and the interpreter reads it once when the stage runs. A verb acts on the cards it gives, and "for each" is control
// flow over them: Hostile Takeover's stop, Risa Shore Leave's score per species and Building a Bridge's draw per Vorta
// all read the users of the cover here. The sources of cards (`CardSource`, #2318) are read here too.

import type { CardSelector, CardSource } from '../../../../lib/effectSteps';
import type { CardInstance, TableState } from '../tableReducer';
import type { RecordEntry } from './record/entries';

/**
 * The cards of a source (#2318), in its order: the bot's brig of a bot game, the longest held first. A game by hand has
 * no opponent's brig: only the bot's dilemmas put a card in `botBrig`, so it is empty there. The discard pile (#2359) in
 * its own order, and the cards removed from the game (#2360) in the discard pile's order.
 */
export function sourceCardsOf(table: TableState, source: CardSource): CardInstance[] {
  switch (source.kind) {
    case 'botBrig':
      return table.botBrig;
    case 'discardPile':
      // The discard pile less the cards removed from the game, which the table keeps there too (#2359).
      return table.discard.filter((c) => !c.removedFromGame);
    case 'removedFromGame':
      // The cards removed from the game, kept in the discard pile, flagged (#2360).
      return table.discard.filter((c) => c.removedFromGame);
  }
}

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
