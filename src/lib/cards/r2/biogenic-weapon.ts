import { rowAt } from '../../modifiers/builders';
import { eachOtherNonHeadquartersMissionCompleted } from '../../tableView';
import { defineCard } from '../model';
import { mustCommand, modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Biogenic Weapon', [
  mustCommand('event', 2, '[Fed][Maq]'),
  // "Plays on a mission." (#2481) On one of the player's missions its attempt breaks the rule, and warns, unless
  // each other non-headquarters mission of the player's slots is completed (`attemptRules.ts`). On an opponent's
  // mission it waits for #1758.
  modifier(
    'This mission cannot be attempted unless its owner has completed each other non-headquarters mission he or she commands.',
    ALWAYS,
    rowAt(
      'missionCard',
      'attempting',
      { attempt: 'forbid' },
      {
        condition: eachOtherNonHeadquartersMissionCompleted(),
        words: 'this mission cannot be attempted unless you have completed each other non-headquarters mission you command',
      },
    ),
  ),
]);
