import { chooseOne, download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Mark Jameson Senior Mission Specialist', [
  // (#2849) Not a "may" naming: the player names one of the card types a deck holds ("personnel, ships, equipment,
  // events, and interrupts", Types of Cards, p. 2), then may download a card of it. "Each player may": the player's
  // half only; the opponent's is not reachable on the solo table (#2242).
  whenPlayed('When you play this personnel, name a card type. Each player may download a card of that type.', {
    steps: [
      chooseOne(
        ...(['personnel', 'ship', 'equipment', 'event', 'interrupt'] as const).map((type) => ({
          text: type,
          steps: [download(1, `a ${type}`, [{ types: [type] }]), shuffle()],
        })),
      ),
    ],
    text: 'Name a card type. You may download a card of that type.',
  }),
]);
