// The helpers that more than one card of EM uses. A helper of one card is in that card's file.

import { type DownloadInstruction, losePoints, download, shuffle } from '../../effectSteps';
import { scoreAtLeast } from '../../tableView';

// Charles Whatley and Jaresh-Inyo (#2878): "you may lose 5 points to download …", Pemberton's shape. The loss is a "may"
// step with the download after it, so a Skip of the loss runs no download. "If the cost to play a card or perform an
// action requires the player to lose points and that player does not have any points, that card cannot be played or that
// action cannot be taken." (Glossary › lose points, p. 17): the condition reads the score. The download places each card
// on the headquarters mission of the card title, not in the hand (Play and Draw Cards › Important Game Terms, p. 9).
export const LOSE_FIVE_TO_DOWNLOAD = (download: DownloadInstruction) => ({
  steps: [{ ...losePoints(5), may: true }, download, shuffle()],
  condition: { kind: 'table' as const, ...scoreAtLeast(1) },
});
