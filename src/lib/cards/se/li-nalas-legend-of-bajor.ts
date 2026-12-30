import { draw, discardFromHand } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Li Nalas Legend of Bajor', [
  // "When you play this personnel, you may draw a card." (#2785)
  whenPlayed('When you play this personnel, you may draw a card.', { steps: [draw(1, { may: true })], text: 'You may draw a card.' }),
  // Only a dilemma Resolve's kill is a kill.
  triggered(
    { when: 'killed' },
    triggerRow('When this personnel is killed, you must discard a card from hand.', 'self', { kind: 'killed', self: true }, [
      discardFromHand(1),
    ]),
  ),
]);
