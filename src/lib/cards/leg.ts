// The card definitions of Leg, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { score } from '../effectSteps';
import { coverUsersOf } from '../triggers/titles/completion';
import { ONCE_EACH_TURN } from '../useLimit';
import { crewAttemptGain } from './modifierAbilities';

export const Leg: CardDefinition[] = [
  // (#2967) The ship's gain to each [DS9] personnel of its crew while the crew attempts a mission: a space mission, since
  // "A space mission is attempted by all of your unstopped personnel aboard your choice of your unstopped ships at that
  // mission" (Order – Attempt a Mission, p. 11). The dilemmas beneath the mission are those the attempt began with, as
  // for Joe Carey Next In Line. The card data writes "hasfewer".
  defineCard('U.S.S. Centaur Patrolling Ship', [
    crewAttemptGain(
      'While your [DS9] personnel aboard is attempting a mission that hasfewer than four dilemmas beneath it, he or she is attributes +1.',
      {
        span: 'attemptingMission',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        mission: { maxBeneath: 3 },
        who: { icons: ['[ds9]'] },
      },
    ),
  ]),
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
