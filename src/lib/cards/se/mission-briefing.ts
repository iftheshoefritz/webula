import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Mission Briefing', [
  // An interrupt of the hand (#2598); the FOW reprint shares it by its title. The source is a stopped [Fed] personnel
  // at the attempted mission (`atMission` with `stopped`), never an unstopped one. The card names it, though "You
  // cannot use the game text, attributes, icons, or any other characteristic of any of your personnel or ships that
  // are stopped" (Glossary › stopped, p. 19): the card's own words decide which personnel it reads.
  usedInAttempt({
    text: 'When your [Fed] personnel is facing a dilemma, discard a card from hand to make him or her gain all skills on one of your stopped [Fed] personnel at the same mission. This effect lasts until the end of that dilemma.',
    label: 'Gain skills',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['federation'] }],
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: {
                kind: 'atMission',
                test: [{ affiliations: ['federation'] }],
                text: 'one of your stopped [Fed] personnel at the same mission',
                stopped: true,
              },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
