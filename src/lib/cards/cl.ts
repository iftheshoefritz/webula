// The card definitions of CL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, rowAt, shipAttributes, toPlay, when } from '../modifiers/builders';
import { hasIcon, rowIsNamed } from '../modifiers/words';
import { commandsNone, missions as viewMissions } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, PLAYED, WHILE } from './modifierAbilities';

export const CL: CardDefinition[] = [
  defineCard('Quark Little Green Man', [
    // The skills are not modelled here.
    modifier(
      'While this personnel is present with a [Pa] personnel, he is attributes +1 and gains Acquisition, Diplomacy, and Treachery.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasIcon(p, 'pa')) > 0, 1)))
    ),
  ]),
  defineCard('Tog Lecherous DaiMon', [
    // The cards under the mission of a slot whose mission is Ferenginar. The skill is not modelled here.
    modifier(
      'While you have four or more cards beneath your {Ferenginar}, this personnel is attributes +1 and gains Treachery.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => viewMissions(view, { titled: 'Ferenginar' }).some((m) => m.underMission.length >= 4), 1)))
    ),
  ]),
  defineCard('Erika Hernandez Comparable Captain', [
    modifier(
      'While this personnel is aboard your {Columbia}, that ship is attributes +2.',
      WHILE,
      rowAt('aboard', 'itsShip', shipAttributes(({ target }) => (rowIsNamed(target.row, 'Columbia') ? 2 : 0)))
    ),
  ]),
  defineCard('Finding Our Way', [
    modifier(
      'To play this event, you must not command a headquarters mission.',
      PLAYED,
      toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you must not command a headquarters mission' }))
    ),
  ]),
];
