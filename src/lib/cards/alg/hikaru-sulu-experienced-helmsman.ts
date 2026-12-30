import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Hikaru Sulu Experienced Helmsman', [
  costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
  // (#2903) The player picks a [TOS] ship of theirs and a mission other than the one it is at. A place uses no Range:
  // "This movement requires that the ship be staffed, but neither requires adequate range remaining nor does it use up
  // a portion of the ship's remaining range." (2. Execute Orders › Order – Move a Ship, p. 10) The play at cost -2
  // ignores this ability.
  whenPlayed('When you play this personnel, you may place your [TOS] ship at your mission.', {
    steps: [
      {
        kind: 'place',
        of: { kind: 'yourShip', test: [{ types: ['ship'], icons: ['[tos]'] }], text: 'your [TOS] ship' },
        to: { kind: 'shipRow', atText: 'your mission' },
        may: true,
      },
    ],
    text: 'You may place your [TOS] ship at your mission.',
    ignoredByCostChoice: true,
  }),
]);
