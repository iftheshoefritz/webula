import { destroyEvent, drawPickedCost } from '../../effectSteps';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Worth the Price', [
  mustCommand('event', 2, '[Fer]'),
  // (#2547) "Destroy an event. The player who commands that event may draw cards equal to its cost." On the solo table
  // the player commands every event, so the event destroyed is one of the player's own (`destroyEventCandidates`), never
  // this one, which is resolving; with none in play the destroy has no effect and nothing is drawn. The draw reads the
  // destroyed event's printed cost (`pickedCost`) and runs with the destroy. "Destroy this event." is the discard of
  // the resolve.
  resolvedAs('Destroy an event. The player who commands that event may draw cards equal to its cost. Destroy this event.', [
    destroyEvent(),
    drawPickedCost(),
  ]),
]);
