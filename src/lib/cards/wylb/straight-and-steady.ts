import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { downloadCostOfCardsOnThis, shuffle } from '../../effectSteps';
import { coverUsersOf } from '../../triggers/events/missionCompleted';

// (#2283) A user of the cover (`cover: 'any'`) aboard a [SF] ship, at a mission worth 40 or more. The placement is the
// use's cost (a `place` of `fromHand` to `onThis`), which the player may skip. The order is not modelled.
export default defineCard('Straight and Steady', [
  mustCommand('event', 3, '[SF]'),
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When your personnel aboard a [SF] ship uses a skill to complete a mission worth 40 or more points, you may place a card from hand on this event.',
      'core',
      {
        kind: 'missionCompleted',
        cover: 'any',
        where: (event, { view }) =>
          (view.missions[event.missionIndex]?.points ?? 0) >= 40 &&
          coverUsersOf(event, view).some(({ ship }) => !!ship?.affiliation.includes('starfleet')),
      },
      [],
      { may: true, useCost: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card' }, to: { kind: 'onThis' } }] },
    ),
  ),
  // (#2554) "Order - Destroy this event to download a card that has a cost equal to the number of cards on this event."
  // The destroy sends the event and its cards to the discard pile, so the cost records the count first; with none on
  // it, a card of cost 0 is the match. The download goes to the hand and shuffles the deck (Play and Draw Cards ›
  // Download, p. 9).
  ordered({
    text: 'Destroy this event to download a card that has a cost equal to the number of cards on this event.',
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [downloadCostOfCardsOnThis('a card that has a cost equal to the number of cards on this event'), shuffle()],
  }),
]);
