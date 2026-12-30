import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Goval Follower of the One', [
  // (#2963, 9a-2 of #2795) A "While … attempting a mission" action, the whole attempt (Glossary › attempting missions,
  // p. 16), with its own cost each use, as Mardel Overseer's: the discard from hand of an equipment or an event. The
  // text sets no limit.
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may discard an equipment or event card from hand to make him attributes +2 until end of this mission attempt.',
    label: 'Attributes +2',
    cost: [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['equipment', 'event'] }], text: 'an equipment or event card' },
      },
    ],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }],
  }),
]);
