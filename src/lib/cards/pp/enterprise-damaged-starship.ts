import { defineCard } from '../model';
import { WHILE } from '../modifierAbilities';
import { hostRule } from '../placeAbilities';

// Enterprise Damaged Starship (#3074): both clauses are read from the game text (`playPlaces/parse.ts`). The [NA] clause's
// completed mission may be any Delphic Expanse mission of the player's, not only the one the ship is at.
export default defineCard('Enterprise Damaged Starship', [
  hostRule('While this ship is at a Region: Delphic Expanse mission, you may play [SF] personnel and equipment aboard this ship.', WHILE),
  hostRule(
    'While you command a completed Region: Delphic Expanse mission and this ship is at a Region: Delphic Expanse mission, you may play [NA] personnel aboard this ship.',
    WHILE,
  ),
]);
