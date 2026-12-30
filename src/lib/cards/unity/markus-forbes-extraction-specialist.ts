import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { missions } from '../../tableView';

export default defineCard('Markus Forbes Extraction Specialist', [
  // (#3055, 18c-2 of #2836) Offered only while he is at a non-headquarters mission, in an away team or aboard a ship
  // there (`offeredWhile`). The cost discards three [SF] cards or two MACO personnel from hand (`fromHandChoice`). "A
  // captive you command" is a personnel in the player's brig, as Ambitious Intellect's (#2637) and Nog Drill
  // Instructor's (#3042): the table reads every card there as the player's captive, though "You do not command a
  // personnel in your brig" (Other Important Rules › Brig and Captives, p. 14). The player picks it, and it joins his
  // away team or crew (`presentWithThis`). With no captive, the place has no effect (Glossary › actions › Effects, p. 15).
  ordered({
    text: 'If this personnel is at a non-headquarters mission, discard three [SF] cards (or two MACO personnel) from hand to place a captive you command present with this personnel.',
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHandChoice',
          options: [
            { count: 3, test: [{ affiliations: ['starfleet'] }], text: 'three [SF] cards' },
            { count: 2, test: [{ types: ['personnel'], keywords: ['maco'] }], text: 'two MACO personnel' },
          ],
        },
      },
    ],
    offeredWhile: {
      holds: (r, at) => at?.missionIndex !== undefined && missions(r, { index: at.missionIndex, headquarters: false }).length > 0,
      text: () => 'this personnel is at a non-headquarters mission',
    },
    steps: [
      {
        kind: 'place',
        of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'a captive' },
        to: { kind: 'presentWithThis' },
      },
    ],
  }),
]);
