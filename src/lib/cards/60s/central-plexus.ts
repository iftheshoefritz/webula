import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { commands, type Condition } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { ONCE_EACH_TURN } from '../../useLimit';

// Central Plexus' play requirement (#3275): three unstopped Borg. "you could not play a card that required you to command
// a Borg if Annexation Drone was your only Borg" (Glossary › stopped, p. 20).
const CENTRAL_PLEXUS_REQUIREMENT: Condition = commands(commandedPersonnel({ species: 'borg' }), 'Borg', {
  min: 3,
  text: 'you must command three Borg',
});

export default defineCard('Central Plexus', [
  // The play requirement (#3275): the rule check warns on a play without it. An event plays in the core.
  modifier('To play this event you must command three Borg. Plays in your core.', PLAYED, toPlay(CENTRAL_PLEXUS_REQUIREMENT)),
  // "Order - Take up to three personnel and/or an equipment you command aboard your ship and place them aboard another
  // ship you command." (#3275): from the core, once each turn, offered only with two ships to place between. The player
  // picks the ship they go aboard, at any mission, and the cards of one other ship's crew. "When you "place" a card
  // somewhere in play … you have not "played" that card" (Glossary › play and place, p. 18): a place is no move, so
  // neither ship uses Range.
  ordered({
    text: 'Take up to three personnel and/or an equipment you command aboard your ship and place them aboard another ship you command. You may do this only once each turn.',
    cost: [],
    limit: ONCE_EACH_TURN,
    offeredWhile: commands({ of: 'ships' }, 'ships', { min: 2, text: 'you command two ships' }),
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'shipToShip',
          limits: [
            { test: [{ types: ['personnel'] }], max: 3 },
            { test: [{ types: ['equipment'] }], max: 1 },
          ],
          text: 'up to three personnel and an equipment',
        },
        to: { kind: 'aboardOtherShip' },
      },
    ],
  }),
]);
