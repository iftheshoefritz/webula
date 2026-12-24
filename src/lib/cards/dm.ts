// The card definitions of DM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes } from '../modifiers/builders';
import { crewPersonnel, hasKeyword, hasWholeIcon } from '../modifiers/words';
import { scoreOnCompletion, thisShipAtThatMission } from '../triggers/titles/completion';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { costAction } from './costAbilities';
import { withRows } from '../costModels/rows';
import { download, fromDiscardToHand, shuffle } from '../effectSteps';
import { killedPersonnelPasses } from '../triggers/titles/killed';
import { unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { ONCE_EACH_TURN } from '../useLimit';

export const DM: CardDefinition[] = [
  // (#2942) The ship at the completed space mission with three [Cmd] personnel of its crew, stopped or not: "aboard" reads
  // no stop. On the solo table a completion leaves the attempting crew unstopped.
  defineCard('U.S.S. Enterprise-D Federation Flagship', [
    scoreOnCompletion(
      'When you complete a space mission, if this ship is at that mission and you have three [Cmd] aboard this ship, score 10 points.',
      'table',
      {
        mission: { type: 's' },
        where: thisShipAtThatMission((ship) => ship.crew.filter((c) => c.type === 'personnel' && hasWholeIcon(c, '[cmd]')).length >= 3),
      },
      10,
    ),
  ]),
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
  defineCard('William T. Riker Skilled Commander', [
    // (#2882, part 4b-3 of #2803) An optional response of the table to a dilemma's kill of the player's personnel with
    // Leadership, read from its printed card in the discard pile (`killedPersonnelPasses`). "Present" is one away team or
    // crew at one mission (Other Important Rules › Present, p. 13); the killed personnel is no longer on the table, so it
    // is read from the attempt the kill came from (`attempt`): Riker, unstopped, is in that group. The cost discards two
    // cards from the hand (Play and Draw Cards › Paying Costs, p. 8); the download goes to the hand and shuffles the deck
    // (Play and Draw Cards › Download, p. 9).
    triggered(
      { when: 'killed' },
      triggerRow(
        'When your Leadership personnel present is killed by a dilemma, you may discard two cards from your hand to download a [TNG] personnel.',
        'table',
        {
          kind: 'killed',
          byDilemma: true,
          where: (event, context) => {
            const riker = unstoppedPersonnel(context.view, context.source?.id);
            return (
              !!riker &&
              !!event.attempt &&
              riker.missionIndex === event.attempt.missionIndex &&
              riker.shipId === event.attempt.shipId &&
              killedPersonnelPasses([{ types: ['personnel'], skills: ['leadership'] }])(event, context)
            );
          },
        },
        [download(1, 'a [TNG] personnel', [{ types: ['personnel'], icons: ['[tng]'] }]), shuffle()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'two cards' } }] },
      ),
    ),
  ]),
];
