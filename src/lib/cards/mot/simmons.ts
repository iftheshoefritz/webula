import { draw, discardFromHand } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Simmons', [
  // "When you play this personnel, you may draw three cards and discard two cards from hand." (#2785) The discard
  // belongs to the "may": a Skip of the draw skips the discard too (`stagesOf`).
  whenPlayed('When you play this personnel, you may draw three cards and discard two cards from hand.', {
    steps: [draw(3, { may: true }), discardFromHand(2)],
    text: 'You may draw three cards and discard two cards from hand.',
    // The draw on the prompt (#2463); the discard is picked in the hand arc, as every hand-arc step (#3160).
    prompt: 'inPlace',
  }),
]);
