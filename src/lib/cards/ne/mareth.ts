import { defineCard } from '../model';
import { preventOwnStopForEvent } from './shared';

// Mareth (#2847, part 5a-2 of #2764): Relam's text, word for word, so Relam's row.
export default defineCard('Mareth', [preventOwnStopForEvent()]);
