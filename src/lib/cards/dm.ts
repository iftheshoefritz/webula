// The card definitions of DM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes } from '../modifiers/builders';
import { crewPersonnel, hasKeyword } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { costAction } from './costAbilities';
import { withRows } from '../costModels/rows';
import { fromDiscardToHand } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { ONCE_EACH_TURN } from '../useLimit';

export const DM: CardDefinition[] = [
  // (#2264) A user of the completion's cover (`cover: 'user'`), which the completion then asks the player for.
  defineCard("T'Pol Non-believer", [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, you may take an Artifact or event from your discard pile into hand. You may do this only once each turn.',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [fromDiscardToHand(1, 'Artifact or event', [{ keywords: ['artifact'] }, { types: ['event'] }])],
        { may: true, limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Vedek Assembly Transport', [
    // Each keyword once: two Vedeks give +1.
    modifier(
      'This ship is attributes +1 for each of these keywords you have aboard: Kai, Prylar and Vedek.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        shipAttributes(
          ({ source }) => ['kai', 'prylar', 'vedek'].filter((word) => crewPersonnel(source).some((p) => hasKeyword(p, word))).length,
        ),
      ),
    ),
  ]),
  defineCard('Jadzia Dax Elder', [
    costAction(
      'When you play this personnel, for each Vedek you command, she is cost -1.',
      withRows(
        { title: 'Jadzia Dax Elder', label: 'Jadzia Dax', family: 'ownCost' },
        minusPerCommanded(commandedPersonnel({ keyword: 'vedek' }), 'Vedek'),
      ),
    ),
  ]),
];
