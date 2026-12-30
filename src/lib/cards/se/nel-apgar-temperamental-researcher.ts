import { draw, bottomFromHand } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Nel Apgar Temperamental Researcher', [
  // "When you play this personnel, you may draw three cards, then place three cards from hand on the bottom of your
  // deck in any order." (#2785) The place belongs to the "may": a Skip of the draw skips the place too (`stagesOf`).
  whenPlayed(
    'When you play this personnel, you may draw three cards, then place three cards from hand on the bottom of your deck in any order.',
    {
      steps: [draw(3, { may: true }), bottomFromHand(3)],
      text: 'You may draw three cards, then place three cards from hand on the bottom of your deck in any order.',
      // The draw on the prompt (#2463); the place is picked in the hand arc, as every hand-arc step (#3160).
      prompt: 'inPlace',
    },
  ),
]);
