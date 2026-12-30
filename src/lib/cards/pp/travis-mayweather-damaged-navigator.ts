import { rowAt, attributes, when } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Travis Mayweather Damaged Navigator', [
  // Unused Range is the Range on the table less the Range used this turn, the Range left the ship's card shows.
  // The skills are not modelled here.
  modifier(
    'While this personnel is at a Region: Delphic Expanse mission, if there is a [SF] ship at this mission with unused Range>5, this personnel is attributes +1 and gains Geology, Honor, and Security.',
    WHILE,
    rowAt(
      'self',
      'self',
      attributes(
        when(
          ({ view, slot, rangeOf }) =>
            !!slot &&
            String(slot.card?.row?.keywords ?? '')
              .toLowerCase()
              .includes('region: delphic expanse') &&
            slot.ships.some((ship) => hasAffiliation(ship, 'starfleet') && rangeOf(ship) - (view.rangeUsed[ship.id] ?? 0) > 5),
          1,
        ),
      ),
    ),
  ),
]);
