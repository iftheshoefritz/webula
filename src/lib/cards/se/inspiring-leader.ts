import { isCommanderOf } from '../../commander';
import { rowAt } from '../../modifiers/builders';
import { crewPersonnel } from '../../modifiers/words';
import { viewCardTitleOf } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Inspiring Leader', [
  modifier(
    "While you have this ship's Commander aboard, it is Range +2.",
    WHILE,
    rowAt('placedOnShip', 'itsShip', {
      range: ({ target }) =>
        crewPersonnel(target).some((p) => isCommanderOf(String(p.row?.keywords ?? ''), viewCardTitleOf(target))) ? 2 : 0,
    }),
  ),
]);
