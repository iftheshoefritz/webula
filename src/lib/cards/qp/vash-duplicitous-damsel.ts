import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { preventAboutTo, presentWithPersonnel } from '../../triggers/titles/aboutTo';
import { rowIsNamed } from '../../modifiers/words';

export default defineCard('Vash Duplicitous Damsel', [
  // (#2849) "Each player may": the player's half only. The opponent's is not reachable on the solo table (#2242).
  whenPlayed(
    'When you play this personnel, each player may download {Jean-Luc Picard}.',
    playDownload('Jean-Luc Picard', titled('Jean-Luc Picard')),
  ),
  // "This personnel" (#2851): a prevent of her own pending kill or capture by a dilemma, the `brig` op (Other Important
  // Rules › Brig and Captives, p. 13), offered while an unstopped personnel titled Jean-Luc Picard is present with her
  // (`presentWithPersonnel`). "When you name a card, you do so by card title only, not subtitle." (Glossary › naming
  // cards, p. 18) The cost loses 5 points. The only "about to be killed" the table emits is a dilemma's pending kill,
  // so the row listens to that one.
  preventAboutTo(
    'When this personnel is about to be captured or killed, if Jean-Luc Picard is present, you may lose 5 points to prevent that.',
    'self',
    ['kill', 'brig'],
    (_event, { view, source }) => presentWithPersonnel(view, source?.id, (p) => rowIsNamed(p.row, 'Jean-Luc Picard')),
    [{ kind: 'score', points: -5 }],
    { self: true },
  ),
]);
