import { defineCard } from '../model';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard("Janice Rand Captain's Yeoman", [
  costAction('You may play this personnel at cost +2 to name a unique [TOS] personnel.', mayCostModel(2, 'Name a personnel')),
  // (#3090) The player's pick among the unstopped personnel they command, herself too: the text has no "another". The
  // mark of George Primmin's `forbid` (#2869), on that personnel alone, which the next turn clears.
  boughtByCost('That personnel cannot be stopped or killed by dilemmas until the end of this turn.', {
    steps: [
      {
        kind: 'forbid',
        verb: 'stop',
        kill: true,
        of: { kind: 'pickedPersonnel', test: [{ unique: true, icons: ['[tos]'] }], text: 'a unique [TOS] personnel' },
        by: 'dilemmas',
        until: 'turn',
      },
    ],
    text: 'Name a unique [TOS] personnel. That personnel cannot be stopped or killed by dilemmas until the end of this turn.',
  }),
]);
