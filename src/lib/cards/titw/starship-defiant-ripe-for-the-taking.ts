import { mayCostModel } from '../../costModels/titles/mayCost';
import { bottomFromHand } from '../../effectSteps';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('Starship Defiant Ripe for the Taking', [
  mustCommand('ship', 4, '[AU][SF]'),
  {
    clause: 'You may play this ship at cost +3 to destroy an event (or destroy two Maneuver events).',
    is: 'action',
    opens: { when: 'play.costRelated' },
    response: 'costModifier',
    model: { concern: 'cost', row: mayCostModel(3, 'Destroy an event') },
  },
  {
    clause: 'Order - Place a card from hand on the bottom of your deck.',
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: { text: 'Place a card from hand on the bottom of your deck.', cost: [], steps: [bottomFromHand(1)] },
    },
  },
]);
