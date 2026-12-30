import { beginEngagement } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { TO_YOUR_BRIG_BY_HAND } from './shared';

// The text has no "Plays in your core", so the table resolves it on play; "All others stay in play until something
// else destroys them" (Types of Cards › Event, p. 5), so the player moves it to the core (Resolved → Core), where its
// order is offered, as The Killers Are Here's.
export default defineCard('Culling Raid', [
  ordered({
    text: `Destroy this event to begin an engagement involving your [Vid] ship. If you win, ${TO_YOUR_BRIG_BY_HAND}.`,
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [beginEngagement('[Vid] ship', [{ types: ['ship'], affiliations: ['vidiian'] }], [], { byHand: TO_YOUR_BRIG_BY_HAND })],
  }),
]);
