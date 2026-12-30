import { hasWord } from '../../modifiers/words';
import { defineCard } from '../model';
import { discardACard } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Odo Wayward Link', [
  whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
  // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped Bajoran (the species) present
  // with him (`presentWithSource`), for that one personnel (`preventsOne`). "Stop him or her and this personnel" is the
  // cost: Odo's stop, then that personnel's (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes'). Either who
  // cannot be stopped cannot pay it (Glossary › actions › Effects, p. 15).
  preventAboutTo(
    'When your Bajoran present is about to be killed by a dilemma, you may stop him or her and this personnel to prevent that.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      stoppableFacingDilemma(view, source?.id) &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return (
          !!p &&
          p.id !== source?.id &&
          hasWord(p.row?.species, 'bajoran') &&
          presentWithSource(view, source, p.id) &&
          stoppableFacingDilemma(view, p.id)
        );
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsOne: true, instead: 'stop', insteadIsCost: true },
  ),
]);
