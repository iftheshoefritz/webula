// The card definitions of DM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes } from '../modifiers/builders';
import { crewPersonnel, hasKeyword } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { costAction } from './costAbilities';
import { withRows } from '../costModels/rows';

export const DM: CardDefinition[] = [
  defineCard('Vedek Assembly Transport', [
    // Each keyword once: two Vedeks give +1.
    modifier(
      'This ship is attributes +1 for each of these keywords you have aboard: Kai, Prylar and Vedek.',
      ALWAYS,
      rowAt('self', 'self', shipAttributes(({ source }) => ['kai', 'prylar', 'vedek'].filter((word) => crewPersonnel(source).some((p) => hasKeyword(p, word))).length))
    ),
  ]),
  defineCard('Jadzia Dax Elder', [
    costAction(
      'When you play this personnel, for each Vedek you command, she is cost -1.',
      withRows({ title: 'Jadzia Dax Elder', label: 'Jadzia Dax', family: 'ownCost' }, minusPerCommanded(commandedPersonnel({ keyword: 'vedek' }), 'Vedek'))
    ),
  ]),
];
