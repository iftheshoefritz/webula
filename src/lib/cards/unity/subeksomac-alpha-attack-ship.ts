import { defineCard } from '../model';
import { withRows } from '../../costModels/rows';
import { minusPerCommanded, commandedPersonnel } from '../../costModels/titles/commanded';
import { costAction } from '../costAbilities';

export default defineCard("Subek'somac Alpha Attack Ship", [
  costAction(
    "When you play this ship, for each Alpha Jem'Hadar you command, this ship is cost -1.",
    withRows(
      { title: "Subek'somac Alpha Attack Ship", label: "Subek'somac", family: 'ownCost' },
      minusPerCommanded(commandedPersonnel({ keyword: 'alpha', species: "jem'hadar" }), "Alpha Jem'Hadar"),
    ),
  ),
]);
