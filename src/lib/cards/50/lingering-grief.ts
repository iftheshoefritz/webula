import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Lingering Grief', [
  // (#2562) An event of the core, a "While" one: the cost discards an interrupt, or a personnel with the skill Honor,
  // from hand; the verb lose of Stricken Dumb, all the chosen personnel's skills, until the end of that dilemma.
  usedInAttempt({
    text: 'While your personnel is facing a dilemma, you may discard an interrupt (or an Honor personnel) from hand to make that personnel lose all of his or her skills until the end of that dilemma.',
    label: 'Lose all skills',
    window: 'facingDilemma',
    source: 'core',
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ types: ['interrupt'] }, { types: ['personnel'], skills: ['honor'] }],
          text: 'an interrupt or an Honor personnel',
        },
      },
    ],
    steps: [{ kind: 'lose', target: 'chosenPersonnel', of: 'allSkills', until: 'dilemma' }],
  }),
]);
