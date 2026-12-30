// The helpers that more than one card of En uses. A helper of one card is in that card's file.

import { commandedPersonnel } from '../../costModels/titles/commanded';
import { type Condition, commands } from '../../tableView';
import { titledPersonnel } from '../../costModels/titles/namedGroup';

// "If you command {Kahless}" (#1737, #2642): Khar's cost and We Are Klingon's Strength.
export const COMMANDS_KAHLESS: Condition = commands(commandedPersonnel({ where: titledPersonnel('kahless') }), 'Kahless');
