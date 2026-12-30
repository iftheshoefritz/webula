import { rowAt, attributes, when } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Martinez', [
  // In a solo game the player is each player: the score counter. The skills are not modelled here.
  modifier(
    'While each player has 40 or more points, this personnel is attributes +1 and gains Diplomacy and Security.',
    WHILE,
    rowAt('self', 'self', attributes(when(({ view }) => view.score >= 40, 1))),
  ),
]);
