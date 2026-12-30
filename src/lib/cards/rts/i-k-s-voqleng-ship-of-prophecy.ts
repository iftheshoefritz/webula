import { defineCard } from '../model';
import { WHILE } from '../modifierAbilities';
import { ownPlaceRule, hostRule } from '../placeAbilities';

// I.K.S. Voq'leng Ship of Prophecy (#3072, #3074): both clauses are read from the game text (`playPlaces/parse.ts`). "No
// other [AQ] missions" counts every mission the player commands, completed or not.
export default defineCard("I.K.S. Voq'leng Ship of Prophecy", [
  ownPlaceRule("While you command {Qo'noS} and no other [AQ] missions, you may play this ship at your [DQ] mission.", WHILE),
  hostRule('While this ship is at a [DQ] mission, you may play [Kli] personnel and equipment aboard this ship.', WHILE),
]);
