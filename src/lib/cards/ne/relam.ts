import { defineCard } from '../model';
import { preventOwnStopForEvent } from './shared';

export default defineCard('Relam', [
  // "This personnel" (#2082): the prevent is of Relam's own stop, out of an action that may stop others too, who are
  // still stopped. "If you choose Relam to be stopped by Command Decisions, then use his text to prevent that, you
  // have not completely performed the first effect, and must then randomly select a personnel to be killed."
  // (Execute Orders › Facing Dilemmas, p. 12)
  preventOwnStopForEvent(),
]);
