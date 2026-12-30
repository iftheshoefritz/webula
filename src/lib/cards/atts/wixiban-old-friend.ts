import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { nameCard } from '../../effectSteps';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Wixiban Old Friend', [
  // (#2954, 7c-1 of #2792) The region he names as he is played is kept on his card while he stays in play
  // (`CardInstance.namedInPlay`). "When this personnel attempts a mission in that region" is step 1.b of Glossary ›
  // attempting missions (p. 16), the `attemptStarted` event with him among its personnel, at a mission whose regions hold
  // the named one. Not a "may", so the trigger is mandatory. The gained skill he has already is one more level
  // ("Important Game Terms" › Skills, p. 9). Both changes are on `Attempt.timed`, which the end of the attempt clears.
  whenPlayed('When you play this personnel, name a region.', {
    text: 'When you play this personnel, name a region.',
    steps: [nameCard({ kind: 'region' }, 'inPlay')],
  }),
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      "When this personnel attempts a mission in that region, add the span of that mission to his Cunning and he gains one level of each skill in that mission's requirements. These effects last until the end of the mission attempt.",
      'table',
      {
        kind: 'attemptStarted',
        where: (event, { view, source }) =>
          !!source?.named &&
          event.personnel.includes(source.id) &&
          !!view.missions[event.missionIndex]?.regions.includes(source.named.toLowerCase()),
      },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          bySpanOfAttemptedMission: ['cunning'],
          gainsRequirementSkillsOfAttemptedMission: true,
          until: 'attempt',
          text: "add the span of that mission to his Cunning and he gains one level of each skill in that mission's requirements",
        },
      ],
    ),
  ),
]);
