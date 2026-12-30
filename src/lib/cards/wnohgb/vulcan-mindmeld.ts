import { ONCE_EACH_ATTEMPT } from '../../useLimit';
import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Vulcan Mindmeld', [
  // (#2563) An event of the core, a "While" one. The cost places any card from hand on this event; the gain is
  // Telepathy, a named skill with no pick, and one skill of each personnel on this event, the player's pick per
  // personnel, read once the cost is paid, so a personnel the cost placed counts. With no personnel on it the use still
  // gains Telepathy. Both last until the end of that mission attempt, and the use is once each mission attempt.
  // "{Spock}" is the persona, by title.
  usedInAttempt({
    text: 'While your Vulcan (or {Spock}) is facing a dilemma, you may place a card from hand on this event to make him or her gain Telepathy and a skill from each personnel on this event until the end of that mission attempt. You may do this only once each mission attempt.',
    label: 'Gain Telepathy and a skill from each personnel on it',
    window: 'facingDilemma',
    source: 'core',
    who: [{ species: ['vulcan'] }, { titles: ['spock'] }],
    limit: ONCE_EACH_ATTEMPT,
    cost: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card from hand' }, to: { kind: 'onThis' } }],
    steps: [
      { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'namedSkill', skill: 'Telepathy' }, until: 'attempt' },
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'copy', from: [{ of: { kind: 'onThisCard', text: 'each personnel on this event' }, take: { each: 'skill' } }] },
        until: 'attempt',
      },
    ],
  }),
]);
