import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { topOnThis } from '../../effectSteps';
import { defineCard } from '../model';

// "At the end of each of your turns" (#2190), mandatory: the top card of the draw deck onto the event. Not modelled:
// the play requirement and "Order - Discard a card placed on this event to draw a card."
export default defineCard('Rule of Acquisition #102', [
  triggered(
    { turn: 'end' },
    triggerRow('At the end of each of your turns, place the top card of your deck on this event.', 'core', { kind: 'turnEnding' }, [
      topOnThis(1),
    ]),
  ),
]);
