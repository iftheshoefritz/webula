import { rowAt, attributes, when } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard("T'Pol Not a Slave", [
  modifier(
    'While you have no cards in hand, this personnel is attributes +1.',
    WHILE,
    rowAt('self', 'self', attributes(when(({ view }) => view.hand.length === 0, 1))),
  ),
  costAction(
    'When you play this personnel, if you command an Officer personnel, this personnel is cost -1.',
    withRows(
      { title: "T'Pol Not a Slave", label: "T'Pol", family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ skill: 'officer' }), 'an Officer personnel'), 1),
    ),
  ),
]);
