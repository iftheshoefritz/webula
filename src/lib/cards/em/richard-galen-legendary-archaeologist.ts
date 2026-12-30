import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Richard Galen Legendary Archaeologist', [
  whenPlayed('When you play this personnel, you may download an Artifact.', playDownload('an Artifact', { keywords: ['artifact'] })),
  // (#2985, 11b-3 of #2789) A "While … facing a dilemma" action with no limit, so each use loses 5 more points. The
  // personnel present may be him. "All skills" are every skill the attempted mission's requirements name, at their
  // levels (Glossary › skills, p. 19), with no pick.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may lose 5 points to have a personnel present gain all skills that this mission has in its requirements until the end of this mission attempt.',
    label: "Gain the mission's skills",
    window: 'facingDilemma',
    cost: [{ kind: 'score', points: -5 }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skillRequiredByAttemptedMission', all: true }, until: 'attempt' }],
  }),
]);
