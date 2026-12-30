import { defineCard } from '../model';
import { triggered, PERSONNEL_PLUS } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Karyn Archer Displaced Descendant', [
  // (#2974, 10c-1 of #2844) A mandatory response to her own removal from the game (`removedFromGame`, Glossary › remove
  // from the game, p. 19): a `self` source, found where the removal left her, set apart in the discard pile. Each of
  // the player's [SF] personnel is +2 on `turnTimed`, which the next turn clears. An affiliation, not an icon (#2739).
  triggered(
    { when: 'cards.removedFromGame' },
    triggerRow(
      'When this personnel is removed from the game, each of your [SF] personnel are attributes +2 until the end of the turn.',
      'self',
      { kind: 'removedFromGame', self: true },
      [
        {
          kind: 'modify',
          of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], affiliations: ['starfleet'] }] },
          changes: PERSONNEL_PLUS(2),
          text: 'each of your [SF] personnel are attributes +2 until the end of the turn',
        },
      ],
    ),
  ),
]);
