import { usedInAttempt } from '../actionAbilities';
import { noCardsInHand } from '../../tableView';
import { defineCard } from '../model';

export default defineCard("D'Vela", [
  // A personnel's ability to another personnel present (#2788): one offer per unstopped personnel of the attempting
  // group, D'Vela too, "a personnel present" (Other Important Rules › Present, p. 13). Offered only with the hand empty,
  // read when it is offered; the cost destroys one of the player's events, from the core.
  usedInAttempt({
    text: 'While a personnel present is facing a dilemma, if you have no cards in your hand, you may destroy your event to have that personnel gain a skill of your choice until the end of that dilemma.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    condition: noCardsInHand(),
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'] }], text: 'your event' } }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'dilemma' }],
  }),
]);
