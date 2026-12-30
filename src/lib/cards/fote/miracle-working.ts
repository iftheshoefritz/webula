import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { draw, bottomFromHand } from '../../effectSteps';

export default defineCard('Miracle Working', [
  // "Draw four cards, then place three cards from hand on the bottom of your deck. Destroy this event."
  resolvedAs(
    'To play this event, you must command a ship with four or more staffing icons. Draw four cards, then place three cards from hand on the bottom of your deck. Destroy this event.',
    [draw(4), bottomFromHand(3)],
    // Both steps on the prompt (#2463): the fixed draw as a bar with only a confirm, then the bottom in the hand arc.
    { prompt: 'inPlace' },
  ),
]);
