import { defineCard } from '../model';
import { tableCondition } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { commands } from '../../tableView';

export default defineCard('Broca "Leader" of the Cardassian Union', [
  // (#2872) "Discard the top six cards of your deck" is the cost, before the word "to" (Glossary › actions, p. 15),
  // paid in full or not at all: with fewer than six cards in the deck the discard is refused, and Skip scores nothing.
  // A "may" cost with the score after it, as Pemberton's.
  whenPlayed(
    'When you play this personnel, if you command three [Car] personnel, you may discard the top six cards of your deck to score 5 points.',
    {
      steps: [
        { kind: 'discard', of: { kind: 'drawDeckTop', count: 6, cost: true }, may: true },
        { kind: 'score', points: 5 },
      ],
      condition: tableCondition(
        commands({ of: 'personnel', unstopped: true, affiliation: 'cardassian' }, '[Car] personnel', {
          min: 3,
          text: 'you command three [Car] personnel',
        }),
      ),
      text: 'You may discard the top six cards of your deck to score 5 points.',
    },
  ),
]);
