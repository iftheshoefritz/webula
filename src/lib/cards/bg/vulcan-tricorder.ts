import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Vulcan Tricorder', [
  // An equipment's ability (#2788, source `group`): offered from the Tricorder in the attempting away team or crew, one
  // offer per [SF] Leadership personnel there, "personnel present" (Other Important Rules › Present, p. 13). The
  // Leadership is the printed skill, as a card test reads it.
  usedInAttempt({
    text: 'While facing a dilemma, you may discard a card from hand to have your [SF] Leadership personnel present gain Biology, Geology, or Science until the end of that dilemma.',
    label: 'Gain Biology, Geology or Science',
    window: 'facingDilemma',
    source: 'group',
    who: [{ types: ['personnel'], affiliations: ['starfleet'], skills: ['leadership'] }],
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'oneOf',
          of: [
            { kind: 'namedSkill', skill: 'Biology' },
            { kind: 'namedSkill', skill: 'Geology' },
            { kind: 'namedSkill', skill: 'Science' },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
