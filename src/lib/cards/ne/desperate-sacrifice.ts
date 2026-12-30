import { defineCard } from '../model';
import { events } from '../../tableView';
import { ordered } from '../effectAbilities';

export default defineCard('Desperate Sacrifice', [
  // (#2558) "Order - If you command four events, destroy this event to make each player choose two events he or she
  // commands, then destroy each other event he or she commands." The condition counts the events in play, this one
  // among them, and is shown, not enforced, as every order's. The cost destroys this event; the player then keeps the
  // two events picked and the rest are destroyed, every one kept with two or fewer. Only the player's own events: the
  // other players' half is not modelled.
  ordered({
    text: 'If you command four events, destroy this event to make each player choose two events he or she commands, then destroy each other event he or she commands.',
    condition: { kind: 'table', holds: (r) => events(r).length >= 4, text: () => 'you command four events' },
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', keep: 2 } }],
  }),
]);
