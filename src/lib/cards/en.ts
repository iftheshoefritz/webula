// The card definitions of En, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { triggerRow } from '../triggers/model';
import { UNEXPECTED_DIFFICULTIES } from '../triggers/titles/bot';
import { triggered } from './actionAbilities';

export const En: CardDefinition[] = [
  defineCard('Akorem Laan Revered Poet', [
    modifier(
      'While two [Baj] personnel are in your discard pile, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.discard.filter((c) => c.type === 'personnel' && hasAffiliation(c, 'bajoran')).length >= 2, 2)))
    ),
  ]),
  defineCard('Thomas Riker Defiant Leader', [
    modifier(
      'While this personnel is aboard your [Fed] ship, it is Range +2.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'federation') ? 2 : 0) })
    ),
  ]),
  defineCard(UNEXPECTED_DIFFICULTIES, [
    // "Plays in your core." The bot uses it once a game, from its deck with no card on the table, when it drew 4 or
    // more and no stack can fail the attempt (`botRedraws`), and returns them to the bottom, face up.
    triggered(
      { when: 'attempt.drawnDilemmas' },
      triggerRow(
        'When you have drawn dilemmas, you may destroy this event to return them to your dilemma pile and draw an equal number of dilemmas.',
        'botDeck',
        { kind: 'dilemmasDrawn', where: (event) => event.bot === true },
        [{ kind: 'botRedrawDilemmas' }],
        { may: true, useCost: { kind: 'destroySelf' } }
      )
    ),
  ]),
];
