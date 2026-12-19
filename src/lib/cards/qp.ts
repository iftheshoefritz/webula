// The card definitions of QP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { stopEachUser } from '../effectSteps';
import { atThatMission } from '../triggers/titles/completion';

export const QP: CardDefinition[] = [
  defineCard('Christine Chapel Clandestine Vessel', [
    costAction(
      'You may play this personnel at cost +2 to make her gain all skills on a [TOS] personnel at this mission until the end of this turn.',
      mayCostModel(2, 'Gain skills'),
    ),
  ]),
  // (#2263) A bot dilemma placed on the mission (its pile model, `titles/completionCover.ts`): the completion half is
  // this row, from the mission card's placed cards, at the completed mission only. Mandatory, so no "may". It reads the
  // cover (`cover: 'any'`), so the completion asks for one whenever it lies on that mission.
  defineCard('Hostile Takeover', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When you complete this mission, stop each personnel that used a skill to complete that mission.',
        'missionCard',
        { kind: 'missionCompleted', cover: 'any', where: atThatMission },
        [stopEachUser()],
      ),
    ),
  ]),
];
