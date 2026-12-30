import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Bareil Antos Petty Thief', [
  // "When you play this personnel, if you command an Anthropology personnel, he is cost -2." (#1749)
  costAction(
    'When you play this personnel, if you command an Anthropology personnel, he is cost -2.',
    withRows(
      { title: 'Bareil Antos Petty Thief', label: 'Bareil Antos', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ skill: 'anthropology' }), 'an Anthropology personnel'), 2),
    ),
  ),
]);
