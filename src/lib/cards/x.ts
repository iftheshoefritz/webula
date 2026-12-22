// The card definitions of X, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, notOwnedCannotBeStoppedFacingDilemma, WHILE } from './modifierAbilities';
import { requiresSkill } from '../tableView';
import { atThatMission, scoreOnCompletion } from '../triggers/titles/completion';
import { downloadEach } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';

export const X: CardDefinition[] = [
  // (#2264) A user of the completion's cover (`cover: 'user'`). The Artifact goes into the core when it is an event,
  // and present with him, into his away team or crew, otherwise: one download, each card to its route (`each`, #2320).
  defineCard('Arctus Baran Treasure Seeker', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, you may download an Artifact card and place it in your core (if it is an event) or present with this personnel (if it is an equipment).',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [
          downloadEach(
            1,
            'Artifact',
            [{ keywords: ['artifact'] }],
            [{ to: { kind: 'core' }, test: [{ types: ['event'] }] }, { to: { kind: 'presentWithThis' } }],
            'and place it in your core (if it is an event) or present with this personnel',
          ),
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Benjamin Sisko Shipwright', [
    modifier(
      'While this personnel is aboard a [Baj] ship, it is Range +1.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'bajoran') ? 1 : 0) }),
    ),
  ]),
  defineCard('U.S.S. Enterprise-D Explorer', [
    scoreOnCompletion(
      'When you complete a space mission requiring Diplomacy, if this ship is at that mission, score 10 points.',
      'table',
      { mission: { type: 's', where: (m) => requiresSkill(m, 'diplomacy') }, where: atThatMission },
      10,
    ),
  ]),
  // (#2462) The grant of Lore The One's immunity to the attempting personnel the player commands but does not own, while
  // she is unstopped and faces the dilemma with them. A player-owned personnel, she included, is stopped as usual.
  defineCard('Borg Queen Perfectionist', [
    notOwnedCannotBeStoppedFacingDilemma(
      'While this personnel is facing a dilemma, each personnel you command but do not own cannot be stopped.',
    ),
  ]),
];
