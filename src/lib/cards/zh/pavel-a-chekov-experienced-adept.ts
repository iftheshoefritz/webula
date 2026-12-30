import { whenPlayed } from '../effectAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Pavel A. Chekov Experienced Adept', [
  costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
  // (#2902) Not a "may": the player picks one of their [TOS] ships, whose attributes are "Range, Weapons, and Shields"
  // (Types of Cards, p. 3), each +3 until `nextTurn`. The cost -2 above ignores it.
  whenPlayed('When you play this personnel, choose one of your [TOS] ships to be attributes +3 until the end of this turn.', {
    steps: [
      {
        kind: 'modify',
        of: { kind: 'yourShip', test: [{ types: ['ship'], icons: ['[tos]'] }], text: 'one of your [TOS] ships' },
        changes: { range: 3, weapons: 3, shields: 3 },
        text: 'it is attributes +3 until the end of this turn',
      },
    ],
    text: 'Choose one of your [TOS] ships to be attributes +3 until the end of this turn.',
    ignoredByCostChoice: true,
  }),
]);
