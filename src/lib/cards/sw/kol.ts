import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Kol', [
  // (#2909) The top card of the draw deck beneath the first of the player's missions of the card title Ferenginar, as
  // Oo-mox's place ("When you name a card, you do so by card title only", Glossary › naming cards, p. 18). With no
  // Ferenginar, or an empty deck, the place has no effect (Glossary › actions › Effects, p. 15).
  whenPlayed('When you play this personnel, you may place the top card of your deck beneath your {Ferenginar}.', {
    steps: [{ kind: 'place', of: { kind: 'drawDeckTop', count: 1 }, to: { kind: 'beneathMission', title: 'Ferenginar' }, may: true }],
    text: 'You may place the top card of your deck beneath your Ferenginar.',
  }),
]);
