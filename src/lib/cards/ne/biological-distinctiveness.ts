import { mustCommandClause, toPlay, mustCommandPersonnel, rowAt, attributes } from '../../modifiers/builders';
import { isPersonnel, hasAffiliation, commanded } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, PLAYED, ALWAYS } from '../modifierAbilities';

export default defineCard('Biological Distinctiveness', [
  modifier(mustCommandClause('event', 3, '[Bor]'), PLAYED, toPlay(mustCommandPersonnel(3, '[Bor]'))),
  // The personnel placed on it in the core (#1887).
  modifier(
    'Each of your [Bor] personnel is attributes +1 for each personnel on this event.',
    ALWAYS,
    rowAt(
      'core',
      'any',
      attributes(({ view, source, target }) =>
        isPersonnel(target) && hasAffiliation(target, 'borg') && commanded(view, target) ? source.placedOn.filter(isPersonnel).length : 0,
      ),
    ),
  ),
  // Its order (#2448): the placed personnel stays in play under the player's command, "If a card you place on an event
  // comes from anywhere under a player's command, it remains under that player's command" (Glossary › play and place,
  // p. 18). A stopped personnel is a candidate too (`commandedNotOwnedOf`).
  {
    clause: 'Order - Place a personnel you command but do not own on this event.',
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: 'Place a personnel you command but do not own on this event.',
        cost: [
          {
            kind: 'place',
            of: { kind: 'commandedNotOwned', test: [{ types: ['personnel'] }], text: 'a personnel you command but do not own' },
            to: { kind: 'onThis' },
          },
        ],
        steps: [],
      },
    },
  },
]);
