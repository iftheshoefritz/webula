import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered, unmodelledOrder } from '../effectAbilities';

export default defineCard('Pooling Resources', [
  // The first order (#2604), used from the hand: its use plays the interrupt (Rulebook v4, 2. Execute Orders, p. 10).
  // A download of the card title, into the hand as every download of the table, then its shuffle. "When you name a
  // card, you do so by card title only" (Glossary › naming cards, p. 18).
  ordered({
    text: 'Download {Display of Wealth}.',
    cost: [],
    steps: [download(1, 'Display of Wealth', [{ titles: ['display of wealth'] }]), shuffle()],
  }),
  // The second order takes a card from an opponent's hand, which the solo table does not hold (#2443).
  unmodelledOrder(
    "Order - Discard a Crime card from hand to randomly select a non-ship card from an opponent's hand and place it on your Display of Wealth.",
  ),
]);
