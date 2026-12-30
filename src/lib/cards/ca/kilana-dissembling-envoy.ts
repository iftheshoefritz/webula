import { examineReplace } from '../../effectSteps';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { ordered } from '../effectAbilities';

export default defineCard('Kilana Dissembling Envoy', [
  // (#3051) The count is read when the stage runs (`personnelPresent`): the unstopped Changelings of her away team or
  // crew, she too if she is one. The examined cards go back on top in the player's order; with none, none is examined.
  ordered({
    text: 'Examine a number of cards from the top of your deck equal to the number of your Changelings present. Replace those cards in any order. You may do this only once each turn.',
    cost: [],
    limit: ONCE_EACH_TURN,
    steps: [{ ...examineReplace(0, 'topOrdered'), countOf: { kind: 'personnelPresent', test: [{ species: ['changeling'] }] } }],
  }),
]);
