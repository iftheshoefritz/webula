// The card definitions of Leg, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { score } from '../effectSteps';
import { coverUsersOf } from '../triggers/titles/completion';
import { ONCE_EACH_TURN } from '../useLimit';

export const Leg: CardDefinition[] = [
  // (#2283) A unique Cardassian user of the cover (`cover: 'any'`) aboard this ship, at a [Car] mission. "Staffed" as the
  // table reads it elsewhere (`staffedShipAtThisMission`): its crew holds a personnel, which the user is. The Range
  // clause is not modelled here.
  defineCard("Tenak'talar Vanguard of the Occupation", [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When your unique Cardassian aboard uses a skill to complete a [Car] mission, if this ship is staffed, score 10 points. You may do this only once each turn.',
        'table',
        {
          kind: 'missionCompleted',
          cover: 'any',
          where: (event, { view, source }) =>
            !!view.missions[event.missionIndex]?.icons.includes('[car]') &&
            coverUsersOf(event, view).some(
              ({ card, ship }) => !!source && ship?.id === source.id && card.unique && card.species.includes('cardassian'),
            ),
        },
        [score(10)],
        { limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
];
