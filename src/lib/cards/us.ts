// The card definitions of US, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { toPlay } from '../modifiers/builders';
import { commandsNone } from '../tableView';
import { ATTEMPT_BEGINS, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, PLAYED } from './modifierAbilities';

export const US: CardDefinition[] = [
  defineCard('To Rule in Hell', [
    modifier(
      'To play this event, you cannot command a headquarters mission.',
      PLAYED,
      toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you cannot command a headquarters mission' }))
    ),
  ]),
  defineCard('Rigel X Locate Mysterious Contact', [
    missionAbility(
      'Rigel X',
      'When six or more personnel begin a mission attempt here, you may draw two cards. If you do, your opponent may draw one extra dilemma and spend one extra in total cost on dilemmas.',
      ATTEMPT_BEGINS,
      { trigger: 'onAttemptStart', condition: { kind: 'attempting', query: { min: 6 } }, change: { draw: 1, spend: 1, offer: { key: 'rigel-x', label: 'Draw 2 cards', drawCards: 2 } } }
    ),
  ]),
];
