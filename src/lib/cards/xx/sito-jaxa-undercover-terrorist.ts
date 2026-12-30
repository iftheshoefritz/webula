import { defineCard } from '../model';
import { fromDiscardToHand } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggered } from '../actionAbilities';

export default defineCard('Sito Jaxa Undercover "Terrorist"', [
  // (#2882, part 4b-3 of #2803) An optional response of the table to a dilemma's pending kill or capture of herself
  // (`self`, while she is unstopped: Glossary › stopped, p. 20), not a prevent: the kill or the capture then happens.
  // "Captured" is the `brig` op: "take personnel belonging to an opponent and place them in your brig … A personnel in
  // a brig is called a captive." (Other Important Rules › Brig and Captives, p. 13) Only a dilemma's pending action is
  // an "about to" moment on the table, so the row hears no capture or kill of an opponent's card (#2242, #1758).
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When this personnel is about to be captured or killed, you may take a [TNG] card from your discard pile into hand.',
      'table',
      {
        kind: 'aboutTo',
        self: true,
        where: (event, { view, source }) => (event.op === 'kill' || event.op === 'brig') && !!unstoppedPersonnel(view, source?.id),
      },
      [fromDiscardToHand(1, '[TNG] card', [{ icons: ['[tng]'] }])],
      { may: true },
    ),
  ),
]);
