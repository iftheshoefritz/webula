import { defineCard } from '../model';
import { scoreAtLeast } from '../../tableView';
import { losePoints } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Lojal Investigative Ambassador', [
  // (#2903) "lose 5 points to" is the cost, a "may" step with the place after it, as Pemberton's: a Skip of the loss
  // places nothing. "If the cost to play a card or perform an action requires the player to lose points and that player
  // does not have any points, that card cannot be played or that action cannot be taken." (Glossary › lose points,
  // p. 17): the condition reads the score; with 1 to 4 points the loss stops at 0. The player picks up to two [Baj]
  // personnel of the discard pile, which go to a headquarters mission where every one of them could be played
  // (`whereCouldBePlayed`, as Common Ground's place). A place is no play (Glossary › play and place, p. 18), so no cost
  // is paid. The take shows the cards (Glossary › discarding, p. 17).
  whenPlayed(
    'When you play this personnel, you may lose 5 points to take up to two [Baj] personnel from your discard pile and place them on your headquarters mission where they could be played.',
    {
      steps: [
        { ...losePoints(5), may: true },
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 2,
            test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
            testText: 'up to two [Baj] personnel',
          },
          to: { kind: 'headquarters', whereCouldBePlayed: true },
        },
      ],
      condition: { kind: 'table', ...scoreAtLeast(1) },
      text: 'You may lose 5 points to take up to two [Baj] personnel from your discard pile and place them on your headquarters mission where they could be played.',
    },
  ),
]);
