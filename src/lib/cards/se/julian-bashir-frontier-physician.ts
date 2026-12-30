import { defineCard } from '../model';
import { preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Julian Bashir "Frontier" Physician', [
  // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped personnel present with him
  // (`presentWithSource`), not his own ("your other personnel"), for that one personnel (`preventsOne`). The only
  // "about to be killed" the table emits is a dilemma's pending kill, so the row listens to that one. The cost stops
  // him and discards a card from hand; while he cannot be stopped, it cannot be paid (Glossary › actions › Effects,
  // p. 15). The SS printing shares the title, and the row.
  preventAboutTo(
    'When your other personnel present is about to be killed, you may stop this personnel and discard a card from hand to prevent that.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      stoppableFacingDilemma(view, source?.id) &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && presentWithSource(view, source, p.id);
      }),
    [
      { kind: 'stop', of: { kind: 'thisCard' } },
      { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
    ],
    { preventsOne: true },
  ),
]);
