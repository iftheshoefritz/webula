import { defineCard } from '../model';
import { drawPersonnelCost, bottomFromHand } from '../../effectSteps';
import { resolvedAs } from '../effectAbilities';

export default defineCard('These Are The Voyages', [
  // "Draw a number of cards equal to the cost of one of your personnel, then place three cards from hand
  // on the bottom of your deck in any order. Destroy this event." It resolves in the prompt bar, with no panel
  // (#1870), as Miracle Working does (#2463).
  resolvedAs(
    'Draw a number of cards equal to the cost of one of your personnel, then place three cards from hand on the bottom of your deck in any order. Destroy this event.',
    [drawPersonnelCost(), bottomFromHand(3)],
    { prompt: 'inPlace' },
  ),
]);
