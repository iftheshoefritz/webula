import { printedOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { replacePickRow } from '../../triggers/events/dilemmaRevealed';
import { triggered } from '../actionAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

// Weyoun "Defective" Clone's swap (#2917): a picked personnel present with a printed cost of 4 or more, for himself.
const WEYOUN_REPLACES = replacePickRow({ replaced: (p) => printedOf(p, 'cost') >= 4, replacement: 'thisCard' });

export default defineCard('Weyoun "Defective" Clone', [
  costAction(
    'When you play this personnel, if you command a Law personnel, he is cost -1.',
    withRows(
      { title: 'Weyoun "Defective" Clone', label: 'Weyoun', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ skill: 'law' }), 'a Law personnel'), 1),
    ),
  ),
  // Taken on the revealed dilemma's own button, before its first action (`replacePickOptionsOf`, #2917): he takes the
  // place of a picked personnel of his away team or crew whose printed cost is 4 or more, while he is unpicked and
  // unstopped, and "any effects that were about to happen to the original card are transferred to the replacement"
  // (Glossary › replace, p. 19), so the kept roll names him.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When a personnel present who has a cost of 4 or more is randomly selected by a dilemma, you may replace him or her with this personnel.',
      'table',
      { kind: 'dilemmaRevealed', where: WEYOUN_REPLACES.where },
      WEYOUN_REPLACES.steps,
      { may: true },
    ),
  ),
]);
