import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Julian Bashir Man of Principle', [
  // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped [E] personnel present with him
  // (`presentWithSource`), not his own, for that one personnel (`preventsOne`). The only "about to be killed" the table
  // emits is a dilemma's pending kill, so the row listens to that one. "Stop both this personnel and that personnel"
  // is the cost: his stop, then that personnel's (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes'). Either
  // who cannot be stopped cannot pay it (Glossary › actions › Effects, p. 15).
  preventAboutTo(
    'When your [E] personnel present is about to be killed, you may stop both this personnel and that personnel to prevent that.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      stoppableFacingDilemma(view, source?.id) &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return (
          !!p &&
          p.id !== source?.id &&
          hasWholeIcon(p, '[e]') &&
          presentWithSource(view, source, p.id) &&
          stoppableFacingDilemma(view, p.id)
        );
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsOne: true, instead: 'stop', insteadIsCost: true },
  ),
]);
