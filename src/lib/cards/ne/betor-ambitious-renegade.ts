import { revealCards } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard("B'Etor Ambitious Renegade", [
  // (#2875) One stage: the player picks an event of the core, as many cards as its printed cost are revealed, each
  // personnel with Treachery goes to the hand, and the rest stay on top as they were. Not a "may", but with no event in
  // the core nothing is revealed (Glossary › actions › Effects, p. 15).
  whenPlayed(
    'When you play this personnel, reveal cards from the top of your deck equal to the cost of an event in your core. Take each Treachery personnel revealed into your hand. Replace the remaining cards in the same order.',
    {
      steps: [
        {
          ...revealCards({ kind: 'drawDeckTop' }),
          byCoreEventCost: true,
          takeEach: { test: [{ types: ['personnel'], skills: ['treachery'] }], testText: 'Treachery personnel revealed' },
        },
      ],
      text: 'Reveal cards from the top of your deck equal to the cost of an event in your core. Take each Treachery personnel revealed into your hand.',
    },
  ),
]);
