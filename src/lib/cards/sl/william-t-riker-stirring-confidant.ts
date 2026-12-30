import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { titled } from '../../playModels/rows';

export default defineCard('William T. Riker Stirring Confidant', [
  // (#2915) As Second Breakfast, the cards' 2.c: Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . .
  // drawn dilemmas" triggers process." A solo game's whole draw, never a bot's. Riker is in play (`table`), at any
  // mission; the discard from hand is the use's cost, and the download goes to the hand.
  triggered(
    { when: 'attempt.drawnDilemmas' },
    triggerRow(
      'When you have drawn dilemmas, you may discard a card from hand to download {Second Breakfast}.',
      'table',
      { kind: 'dilemmasDrawn', where: (event) => event.bot !== true },
      [download(1, '{Second Breakfast}', [titled('Second Breakfast')]), shuffle()],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
