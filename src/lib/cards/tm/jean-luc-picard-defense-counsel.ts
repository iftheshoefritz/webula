import { preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasWord } from '../../modifiers/words';
import { defineCard } from '../model';

export default defineCard('Jean-Luc Picard Defense Counsel', [
  // A prevent of the table (#2851), offered on a dilemma's pending kill or capture, the `brig` op ("take personnel
  // belonging to an opponent and place them in your brig", Other Important Rules › Brig and Captives, p. 13), of an
  // unstopped Android (the species) present with him (`presentWithSource`), for that one personnel (`preventsOne`).
  // The cost stops him; while he cannot be stopped, it cannot be paid (Glossary › actions › Effects, p. 15).
  preventAboutTo(
    'When a dilemma is about to capture or kill your Android present, you may stop this personnel to prevent that.',
    'table',
    ['kill', 'brig'],
    (event, { view, source }) =>
      stoppableFacingDilemma(view, source?.id) &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && hasWord(p.row?.species, 'android') && presentWithSource(view, source, p.id);
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsOne: true },
  ),
]);
