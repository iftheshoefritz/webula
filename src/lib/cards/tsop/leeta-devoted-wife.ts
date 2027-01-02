import { commands } from '../../tableView';
import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { sourcePicked } from '../../triggers/events/dilemmaRevealed';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Leeta Devoted Wife', [
  // (#2916) The same event, offered only while the player commands a mission of the card title Ferenginar. Not a
  // "may": the row is mandatory. The download names its place, so the card goes beneath Ferenginar, not into the hand
  // (Play and Draw Cards › Important Game Terms › Download, p. 9), and the stage shuffles the deck after it.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When this personnel is randomly selected by a dilemma, if you command {Ferenginar}, download a card and place it beneath your Ferenginar.',
      'table',
      { kind: 'dilemmaRevealed', where: sourcePicked },
      [{ ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } }, shuffle()],
      { condition: commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}') },
    ),
  ),
]);
