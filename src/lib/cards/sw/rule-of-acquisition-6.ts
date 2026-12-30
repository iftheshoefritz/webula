import { draw } from '../../effectSteps';
import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { mustCommand, modifier, ALWAYS } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Rule of Acquisition #6', [
  mustCommand('event', 3, '[Fer]'),
  // A charged draw from the draw deck in play and draw warns while it is in the core; an uncharged draw, Draw 7 or
  // a card's own draw, does not.
  modifier('You cannot spend counters to draw cards.', ALWAYS, rowAt('core', 'turnLimit', { spendToDraw: 'forbid' })),
  // "Order - Stop one of your [Fer] personnel to draw a card."
  ordered({
    text: 'Stop one of your [Fer] personnel to draw a card.',
    cost: [
      {
        kind: 'stop',
        of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], affiliations: ['ferengi'] }], text: 'one of your [Fer] personnel' },
      },
    ],
    steps: [draw(1)],
  }),
]);
