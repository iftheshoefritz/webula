import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { draw, discardFromHand } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Indebtedness', [
  // "Order - Draw a card and then discard a card from hand. You may do this only once each turn."
  ordered({
    text: 'Draw a card and then discard a card from hand. You may do this only once each turn.',
    cost: [],
    limit: ONCE_EACH_TURN,
    steps: [draw(1), discardFromHand(1)],
  }),
]);
