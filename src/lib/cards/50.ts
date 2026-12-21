// The card definitions of 50, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { usedInAttempt } from './actionAbilities';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { costAction } from './costAbilities';
import { hasIcon, ownModel, perMission, plural } from '../costModels/titles/missionCount';
import { mayCostModel } from '../costModels/titles/mayCost';
import { withRows } from '../costModels/rows';

export const SET_50: CardDefinition[] = [
  defineCard("Ba'ku Planet Safeguard Civilization", [
    scoreOnComplete(
      "Ba'ku Planet",
      'When you complete this mission, if none of your personnel completing it have Treachery, each player scores 5 points.',
      { kind: 'involvedLack', skill: 'treachery' },
      5,
      "each opponent's 5 points",
    ),
  ]),
  defineCard('Seska Pragmatic Agent', [
    costAction(
      'When you play this personnel, she is cost -1 for each Treachery personnel you command.',
      withRows(
        { title: 'Seska Pragmatic Agent', label: 'Seska', family: 'ownCost' },
        minusPerCommanded(commandedPersonnel({ skill: 'treachery' }), 'Treachery personnel'),
      ),
    ),
  ]),
  defineCard('Christopher Pike Bold Commander', [
    costAction('You may play this personnel at cost +1 to draw two cards.', mayCostModel(1, 'Draw two cards')),
  ]),
  defineCard('U.S.S. Enterprise-A Olive Branch', [
    costAction(
      'When you play this ship, it is cost -1 for each of your [Kli] missions.',
      ownModel(
        'U.S.S. Enterprise-A Olive Branch',
        'U.S.S. Enterprise-A',
        perMission(-1, hasIcon('[kli]'), (n) => `you command ${plural(n, '[Kli] mission', '[Kli] missions')}`),
      ),
    ),
  ]),
  defineCard('Lingering Grief', [
    // (#2562) An event of the core, a "While" one: the cost discards an interrupt, or a personnel with the skill Honor,
    // from hand; the verb lose of Stricken Dumb, all the chosen personnel's skills, until the end of that dilemma.
    usedInAttempt({
      text: 'While your personnel is facing a dilemma, you may discard an interrupt (or an Honor personnel) from hand to make that personnel lose all of his or her skills until the end of that dilemma.',
      label: 'Lose all skills',
      window: 'facingDilemma',
      source: 'core',
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ types: ['interrupt'] }, { types: ['personnel'], skills: ['honor'] }],
            text: 'an interrupt or an Honor personnel',
          },
        },
      ],
      steps: [{ kind: 'lose', target: 'chosenPersonnel', of: 'allSkills', until: 'dilemma' }],
    }),
  ]),
];
