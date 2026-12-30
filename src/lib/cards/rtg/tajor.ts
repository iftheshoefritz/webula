import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Tajor', [
  // (#2958, batch 8b-1 of #2767) He is a subject of the `discarded` event of a discard of the top of the draw deck,
  // which names its cards, so the row of the discard pile hears him (`self`). "Discard means that the card comes from a
  // player's hand or deck" (Play and Draw Cards › Important Game Terms, p. 9). The place puts him from the discard pile
  // into the away team of a mission of the card title Cardassia Prime, of any type, as a planet one is too ("When you
  // name a card, you do so by card title only", Glossary › naming cards, p. 18). With none, nothing moves. A place is no
  // play, so no cost is paid (Glossary › play and place, p. 18).
  triggered(
    { when: 'cards.discarded' },
    triggerRow(
      'When you discard this personnel from the top of your deck, you may place him on your {Cardassia Prime}.',
      'self',
      { kind: 'discarded', self: true, where: (event) => event.from === 'drawDeckTop' },
      [
        {
          kind: 'place',
          of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'him' },
          to: { kind: 'headquarters', titled: 'Cardassia Prime', anyType: true },
        },
      ],
      { may: true },
    ),
  ),
]);
