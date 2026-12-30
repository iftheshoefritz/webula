import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// "This mission gains Region: Delphic Expanse" (#2571), while it is placed on the mission card: the mission's row in
// play gains the Region (`inPlayRowOf`). "and can be attempted by your [SF] personnel" stays unmodelled: the table
// checks no attempt's affiliation match ("Order – Attempt a Mission", p. 11), the owner's decision on #2482. Its return
// to the owner's hand reads a card an opponent owns (#1758).
export default defineCard('Spatial Reconfiguration', [
  modifier('This mission gains Region: Delphic Expanse', ALWAYS, rowAt('missionCard', 'itsMission', { regions: ['Delphic Expanse'] })),
]);
