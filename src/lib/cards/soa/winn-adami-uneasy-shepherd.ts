import { download, shuffle } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Winn Adami Uneasy Shepherd', [
  // (#2849) The removal is a "may" cost with the download after it, as Pemberton's: a Skip of it runs no download.
  // Exactly two cards: with fewer in the discard pile the cost cannot be paid, so the download does not run. Removed
  // cards stay in the discard pile, flagged (Glossary › remove from the game, p. 19).
  whenPlayed(
    'When you play this personnel, you may remove two cards in your discard pile from the game to download two cards. Those cards must be [TN] cards or Maneuver cards.',
    {
      steps: [
        { kind: 'removeFromGame', of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 2, atLeast: 2 }, may: true },
        download(2, '[TN] cards or Maneuver cards', [{ icons: ['[tn]'] }, { keywords: ['maneuver'] }]),
        shuffle(),
      ],
      text: 'You may remove two cards in your discard pile from the game to download two [TN] cards or Maneuver cards.',
    },
  ),
]);
