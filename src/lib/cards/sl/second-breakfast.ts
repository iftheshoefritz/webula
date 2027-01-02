import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Second Breakfast', [
  // Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . . drawn dilemmas" triggers process." (#2657), after
  // the draw (2.b) and before the stack is formed (2.d). In a solo game the player draws the dilemmas, so the row
  // listens once the whole draw is done (`drawnDilemmasEventOf`, `game/events/attemptStart.ts`); in a bot game they are the bot's, so it does not.
  // An interrupt, an optional response from the hand (Glossary › actions › Response actions, p. 15). Its use plays it
  // into the resolving zone (#2595), and the discard from hand is the cost. The returned dilemmas go face up to the
  // bottom of the dilemma pile, where 2.d puts the dilemmas not chosen, and the draw is counted in the attempt's choice.
  triggered(
    { when: 'attempt.drawnDilemmas' },
    triggerRow(
      'When you have drawn dilemmas, you may discard a card from hand to return up to two of those dilemmas to your dilemma pile and draw an equal number of dilemmas.',
      'hand',
      { kind: 'dilemmasDrawn', where: (event) => event.bot !== true },
      [
        {
          kind: 'place',
          of: { kind: 'pickedFromSource', source: { kind: 'drawnDilemmas' }, upTo: 2 },
          to: { kind: 'dilemmaPileBottom' },
        },
        { kind: 'draw', count: { kind: 'perPick' }, from: 'dilemmaPile' },
      ],
      {
        may: true,
        useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      },
    ),
  ),
]);
