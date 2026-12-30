import { shuffle } from '../../effectSteps';
import { commandsNone } from '../../tableView';
import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Nimbus III Staff Backwater Embassy', [
  // The table looks for Unicomplex in the player's five mission slots only.
  missionAbility(
    'Nimbus III',
    'While you do not command {Unicomplex}, you may spend three counters to download {Caithlin Dar}, {Korrd}, or {St. John Talbot} and place him or her on this planet.',
    { while: commandsNone({ of: 'missions', titled: 'Unicomplex' }, { text: 'you do not command {Unicomplex}' }) },
    {
      trigger: 'spend',
      spend: {
        counters: 3,
        condition: { kind: 'notCommanding', title: 'Unicomplex' },
        steps: [
          {
            kind: 'download',
            of: {
              kind: 'test',
              test: [{ types: ['personnel'], titles: ['caithlin dar', 'korrd', 'st. john talbot'] }],
              testText: 'Caithlin Dar, Korrd, or St. John Talbot',
            },
            upTo: 1,
            to: { kind: 'thisAwayTeam' },
            may: true,
          },
          shuffle(),
        ],
      },
    },
  ),
]);
