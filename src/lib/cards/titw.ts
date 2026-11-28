// The card definitions of TITW, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { mayCostModel } from '../costModels/titles/mayCost';
import { bottomFromHand } from '../effectSteps';
import { mustCommandToPlay } from '../modifiers/titles/permissions';
import { defineCard, type CardDefinition } from './model';

const TITLE = 'Starship Defiant Ripe for the Taking';

export const TITW: CardDefinition[] = [
  defineCard(TITLE, [
    {
      clause: 'To play this ship, you must command four [AU][SF] personnel.',
      is: 'continuous',
      opens: { while: 'played' },
      model: { concern: 'modifier', row: mustCommandToPlay(TITLE, 4, '[AU][SF]') },
    },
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
      model: { concern: 'order', row: { text: 'Place a card from hand on the bottom of your deck.', cost: { kind: 'none' }, steps: [bottomFromHand(1)] } },
    },
  ]),
];
