import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Nog Drill Instructor', [
  // (#3042, 18a-1 of #2834) The cost discards one of the player's own equipment beneath their Ferenginar. "A captive you
  // command" is a personnel in the player's brig, as Ambitious Intellect's (#2637): the table reads every card there as
  // the player's captive, though "You do not command a personnel in your brig" (Other Important Rules › Brig and
  // Captives, p. 14). The player picks it, and it joins the away team of a headquarters mission they command, the first
  // by default. With no captive, the place has no effect (Glossary › actions › Effects, p. 15).
  ordered({
    text: 'Discard an equipment from beneath your {Ferenginar} to place a captive you command at your headquarters mission. You may do this only once each turn.',
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'beneathMission',
          title: 'Ferenginar',
          test: [{ types: ['equipment'] }],
          text: 'an equipment from beneath your Ferenginar',
        },
      },
    ],
    limit: ONCE_EACH_TURN,
    steps: [
      {
        kind: 'place',
        of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'a captive' },
        to: { kind: 'headquarters' },
      },
    ],
  }),
]);
