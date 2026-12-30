import { rowAt, attributes } from '../../modifiers/builders';
import { commandsKeywordCard, type TableReader } from '../../tableView';
import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';

// "While no player commands a Temporal event" (Morgan Bateson).
const TEMPORAL_EVENT = commandsKeywordCard({ keyword: 'temporal', type: 'event' });

const NO_TEMPORAL_EVENT = { holds: (view: TableReader) => !TEMPORAL_EVENT.holds(view), text: () => 'no player commands a Temporal event' };

export default defineCard('Morgan Bateson Confident Commander', [
  // A Temporal event in the core, or placed on a mission card or a ship.
  modifier(
    'While no player commands a Temporal event, this personnel is attributes +1.',
    { while: NO_TEMPORAL_EVENT },
    rowAt('self', 'self', attributes(1), { condition: NO_TEMPORAL_EVENT }),
  ),
]);
