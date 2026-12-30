import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { triggered } from '../actionAbilities';
import { topOnThis } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';

export default defineCard('Cardassian Protectorate', [
  mustCommand('event', 3, '[Car]'),
  // (#2439) "Plays in your core." The counter draw of Play and Draw Cards (p. 8), "You may pay one counter to draw a
  // card.", is held while this row listens, and its offer stands before the card moves; a free draw is not answered.
  // Not a prevent: "instead" replaces the draw, and "Only the word "prevent" will prevent … from occurring in the first
  // place" (Glossary › instead, p. 17). The counter stays spent. The examine takes two of the top three into hand and
  // puts the third back on top, and the place puts that card on this event; with fewer than three, it examines those.
  // (#2497) With fewer, it does "as much as you can and ignore the rest" (Glossary › actions › Effects, p. 15), in the
  // card's order: one card on this event whenever one was examined (`leaves: 1`), and "the other two", exactly
  // `min(2, examined - 1)`, into hand. A deck of 2 takes one; a deck of 1 takes none and places it.
  triggered(
    { when: 'cards.aboutToDraw' },
    triggerRow(
      'When you spend 1 counter to draw a card, instead examine the top three cards of your deck, place one of them on this event, and take the other two into hand.',
      'core',
      { kind: 'aboutToDrawCard' },
      [{ kind: 'examine', count: 3, take: { kind: 'fixed', count: 2 }, mustTake: true, leaves: 1, rest: 'topOrdered' }, topOnThis(1)],
    ),
  ),
]);
