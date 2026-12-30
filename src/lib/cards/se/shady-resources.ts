import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Shady Resources', [
  // An interrupt of the hand (#2598); the FOW reprint shares it by its title. The cost discards any other card of the
  // hand. "One of your other Treachery personnel at this mission": an unstopped one of any away team or crew there
  // (`atMission`), never the target, its skills as the table reads them, until the end of that dilemma.
  usedInAttempt({
    text: 'When your personnel is facing a dilemma, discard a card from hand to make him or her gain all skills on one of your other Treachery personnel at this mission. This effect lasts until the end of that dilemma.',
    label: 'Gain skills',
    window: 'facingDilemma',
    source: 'hand',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'atMission', test: [{ skills: ['treachery'] }], text: 'one of your other Treachery personnel at this mission' },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
