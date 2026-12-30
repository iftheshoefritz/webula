import { drawIfPicked } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Rata Profiteer', [
  // (#2874) A reveal leaves the card where it came from (Glossary › reveal, p. 19): on top of the deck, so a draw
  // after it takes it. The revealed card is the stage's pick, and the draw runs with the reveal while it is an event.
  // The draw's own "may" is taken, as Noble Intentions' (#2512): the panel's Skip declines the reveal and the draw.
  whenPlayed('When you play this personnel, you may reveal the top card of your deck. If it is an event, you may draw two cards.', {
    steps: [{ kind: 'reveal', of: { kind: 'drawDeckTop', count: 1 }, may: true }, drawIfPicked([{ types: ['event'] }], 2)],
    text: 'You may reveal the top card of your deck. If it is an event, you may draw two cards.',
  }),
]);
