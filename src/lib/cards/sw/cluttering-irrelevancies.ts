import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS, triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Cluttering Irrelevancies', [
  // (#2562) An interrupt of the hand, a "When" one, so once each dilemma: "name a skill" is the shared choice of a
  // skill, and the gain and the +2 go to the same chosen Hologram (a species of the card data) until the end of that
  // dilemma, as Infinite Combinations'.
  usedInAttempt({
    text: 'When your Hologram is facing a dilemma, name a skill. That Hologram gains that skill and is attributes +2 until the end of that dilemma.',
    label: 'Gain a skill, attributes +2',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ species: ['hologram'] }],
    steps: [
      { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [] }, until: 'dilemma' },
      { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) },
    ],
  }),
  // (#2815) Its last sentence, at either end of the attempt, the fail or the completion, from the discard pile. "That
  // Hologram" is the target its use recorded, stopped by the fail or not. An attempt an effect ends in another way
  // (`endAttempt`) has no event, and returns no one.
  ...(['attemptFailed', 'missionCompleted'] as const).map((kind) =>
    triggered(
      { when: kind === 'attemptFailed' ? 'attempt.failed' : 'mission.completed' },
      {
        ...triggerRow("At the end of this mission attempt, return that Hologram to its owner's hand.", 'discardPile', { kind }, [
          { kind: 'return', of: { kind: 'eventSubject' } },
        ]),
        afterAbility: 0,
      },
    ),
  ),
]);
