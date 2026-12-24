// The card definitions of 50, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { groupAttemptGain } from './modifierAbilities';
import { triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { facedDilemmaOvercome } from '../effectSteps';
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
  defineCard('Essential Regrets', [
    // An interrupt (#2621, batch 13a of #2361), offered from the hand while the faced dilemma's Resolve is about to
    // return it to the dilemma pile (`aboutToReturn`, a bot game only, as Playing by the Rules') and one of the personnel
    // facing it has an Integrity above 6. "Integrity>6" is the current attribute, as the attempt modifies it
    // (`attributeAbove`, read with `attributeOf`), not the printed one. The cost stops one of those personnel, the
    // player's pick (`present` reads the facing personnel, `triggerCostGroupOf`); the offer stands only while the cost has
    // a candidate (`triggerCostPayable`), so the cost is the row's filter too. "overcome that dilemma": the place beneath the attempted mission, with no
    // pick, which ends the dilemma's Resolve, so the return does not follow. "A dilemma being placed beneath a mission
    // for any reason is being overcome" (Glossary › dilemmas, p. 17).
    triggered(
      { when: 'dilemma.aboutToReturn' },
      triggerRow(
        "When your personnel with Integrity>6 is facing a dilemma that is about to return to its owner's dilemma pile, stop that personnel to overcome that dilemma.",
        'hand',
        { kind: 'aboutToReturn' },
        [facedDilemmaOvercome()],
        {
          may: true,
          useCost: [
            {
              kind: 'stop',
              of: {
                kind: 'yourPersonnel',
                test: [{ types: ['personnel'] }],
                text: 'your personnel with Integrity>6 facing the dilemma',
                present: true,
                attributeAbove: { quantity: 'integrity', value: 6 },
              },
            },
          ],
        },
      ),
    ),
  ]),
  defineCard('Shran Exchange Officer', [
    // (#2966) [SF] is the Starfleet affiliation (#2739), not an icon: each Starfleet Human of his attempting group, for
    // the span of the attempt (Glossary › attempting missions, p. 16). He is Andorian, so not one of them.
    groupAttemptGain('While this personnel is attempting a mission, your [SF] Human personnel present are Integrity +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1 },
      to: { affiliation: 'starfleet', traits: ['human'] },
    }),
  ]),
];
