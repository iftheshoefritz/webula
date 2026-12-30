import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { fromDiscardToDeckBottom } from '../../effectSteps';
import { defineCard } from '../model';
import { ritualDraw } from '../effectAbilities';

// (#2439) "Plays in your core." Glossary › discarding (p. 17): "Whenever you take a card from your discard pile, you must
// reveal that card to all players." The verb take answers this row before it moves its picks (`aboutToTakePreventsOf`):
// a picked event or interrupt goes to the bottom of the draw deck, unrevealed, and the other picks into the hand. On
// the solo table it acts against its own player, as it does to its owner; the bot keeps no hand, so it takes nothing.
export default defineCard('Emanations', [
  ritualDraw(),
  triggered(
    { when: 'cards.aboutToTake' },
    triggerRow(
      "When any player is about to take an event or interrupt from his or her discard pile into hand, prevent that and place it on the bottom of its owner's deck.",
      'core',
      { kind: 'aboutToTake', where: (event) => event.types.every((t) => t === 'event' || t === 'interrupt') },
      [fromDiscardToDeckBottom('event or interrupt', [{ types: ['event'] }, { types: ['interrupt'] }])],
    ),
    'prevent',
  ),
]);
