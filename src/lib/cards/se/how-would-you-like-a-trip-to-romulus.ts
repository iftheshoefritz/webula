import { chooseOne, downloadCorresponding, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';

export default defineCard('How Would You Like a Trip to Romulus?', [
  // "Choose one: download a Commander that corresponds with your ship; or download a ship that corresponds with your
  // Commander. Destroy this event." (#2537) The Commander keyword "is always followed by a colon and the name of a
  // ship, establishing a corresponding relationship between the personnel and ship" (Glossary › Commander, p. 17),
  // read against the cards the player commands when the stage runs (`corresponds`). With none corresponding, the
  // option offers no card and the player ends the stage. The download goes to the hand and shuffles the rest of the
  // deck (Play and Draw Cards › Download, p. 9). The resolve sends the event to the discard pile.
  resolvedAs(
    'Choose one: download a Commander that corresponds with your ship; or download a ship that corresponds with your Commander. Destroy this event.',
    [
      chooseOne(
        {
          text: 'download a Commander that corresponds with your ship',
          steps: [downloadCorresponding('commanderOfShip', 'a Commander that corresponds with your ship'), shuffle()],
        },
        {
          text: 'download a ship that corresponds with your Commander',
          steps: [downloadCorresponding('shipOfCommander', 'a ship that corresponds with your Commander'), shuffle()],
        },
      ),
    ],
  ),
]);
