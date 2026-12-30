import { thisMissionShowsFront } from '../../tableView';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { titled } from '../../playModels/rows';
import { defineCard } from '../model';

// The MAH copy shares this definition, by its card title. "When you complete this mission, flip it over.": the
// back's clauses, after the " - ", are not modelled.
export default defineCard('Ceti Alpha V Forge Settlement', [
  // The discard is the use's cost: with an empty hand there is no offer. The download goes to the hand ("Download:
  // … place it in your hand, and shuffle the remaining cards in your deck.", Play and Draw Cards › Important Game
  // Terms, p. 9), and the player plays To Rule in Hell on Ceti Alpha V from there.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your turn, you may discard a card from hand to download To Rule in Hell.',
      'mission',
      { kind: 'turnStarted' },
      [download(1, '{To Rule in Hell}', [titled('To Rule in Hell')]), shuffle()],
      {
        may: true,
        useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
        condition: thisMissionShowsFront(),
      },
    ),
  ),
]);
