// The card definitions of X, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { hasTrait, rowAt } from '../modifiers/builders';
import { hasAffiliation, hasSkill } from '../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../useLimit';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, notOwnedCannotBeStoppedFacingDilemma, WHILE } from './modifierAbilities';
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
  // Queen's Borg Cube (#3068): a permission of the ship's own, read where a card begins an engagement
  // (`engagementShipsOf`), that lifts "You cannot begin an engagement at a headquarters mission." (Other Important Rules
  // › Engagements, p. 14) for this ship only.
  defineCard("Queen's Borg Cube", [
    modifier(
      'You may use a card which begins an engagement to begin one involving this ship even if it is at a headquarters mission.',
      ALWAYS,
      rowAt('self', 'self', { hqEngagement: true }),
    ),
  ]),
  defineCard('Borg Queen Perfectionist', [
    notOwnedCannotBeStoppedFacingDilemma(
      'While this personnel is facing a dilemma, each personnel you command but do not own cannot be stopped.',
    ),
  ]),
  defineCard('Gowron Sole Leader of the Empire', [
    // A prevent of the table (#2846, part 5a-1 of #2764), offered while he is unstopped on a dilemma's pending stop or
    // kill of one of the player's unstopped Klingons (the species or the keyword, `hasTrait`) with Honor, anywhere: the
    // text has no "present". For the one the use names (`preventsOne`). The cost discards a Klingon with Treachery from
    // the hand; once each turn (`ONCE_EACH_TURN`). "You cannot use the game text … of any of your personnel … that are
    // stopped." (Glossary › stopped, p. 20) "In the case of dilemmas, "prevent" response actions can be taken before or
    // after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your Honor Klingon is about to be stopped or killed by a dilemma, you may discard a Treachery Klingon from hand to prevent that. You may do this only once each turn.',
      'table',
      ['stop', 'kill'],
      (event, { view, source }) =>
        !!unstoppedPersonnel(view, source?.id) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasTrait(p, 'klingon') && hasSkill(p, 'honor');
        }),
      [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [
              { types: ['personnel'], species: ['klingon'], skills: ['treachery'] },
              { types: ['personnel'], keywords: ['klingon'], skills: ['treachery'] },
            ],
            text: 'a Treachery Klingon',
          },
        },
      ],
      { preventsOne: true, limit: ONCE_EACH_TURN },
    ),
  ]),
];
