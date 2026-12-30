import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Neural Transceiver', [
  // An interrupt of the hand (#2398). The skill is one that an unstopped personnel the player commands has, as the
  // table reads it, anywhere in play. It outlasts the attempt: the table keeps it on `turnTimed` until the end of the
  // turn.
  usedInAttempt({
    text: 'When one of your unique [Bor] personnel is facing a dilemma, discard a card from the top of your deck to give him or her a skill that one of your personnel has until the end of the turn.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['borg'], unique: true }],
    cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [{ of: { kind: 'commanded', test: [{ types: ['personnel'] }], text: 'one of your personnel' }, take: { one: 'skill' } }],
        },
        until: 'turn',
      },
    ],
  }),
]);
