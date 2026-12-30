import { defineCard } from '../model';
import { hostRule } from '../placeAbilities';
import { WHILE } from '../modifierAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('U.S.S. Enterprise-C Temporal Linchpin', [
  // (#3091) Read from the game text (`playPlaces/parse.ts`). The play marks the ship for the turn (`TimedChange.hostUsed`),
  // so her crew is no place of this clause until the next turn.
  {
    ...hostRule(
      'While this ship is at a space mission, you may play [Pa][TNG] or [AU][TNG] personnel aboard this ship. You may do this only once each turn.',
      WHILE,
    ),
    limit: ONCE_EACH_TURN,
  },
]);
