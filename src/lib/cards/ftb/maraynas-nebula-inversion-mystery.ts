import { defineCard } from '../model';
import { nameCard } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { atThatMission } from '../../triggers/events/missionCompleted';
import { isTheNamedCard } from '../../triggers/events/dilemmaRevealed';

export default defineCard("Marayna's Nebula Inversion Mystery", [
  // (#2862) Mandatory, with no "may": the completion of this mission names a dilemma, by card title alone ("When you
  // name a card, you do so by card title only, not subtitle.", Glossary › naming cards, p. 18), kept on the mission
  // card (`named`) as Sendrii System keeps its name. Its "Any affiliation may attempt this mission." is no ability.
  triggered(
    { when: 'mission.completed' },
    triggerRow('When you complete this mission, name a dilemma.', 'mission', { kind: 'missionCompleted', where: atThatMission }, [
      nameCard({ kind: 'dilemma' }),
    ]),
  ),
  // The prevent and overcome of the named dilemma, while this mission is complete, at any mission the player attempts:
  // a "may" response (Glossary › actions › Response actions, p. 15). A mission that named nothing prevents nothing.
  preventRevealed(
    'When you personnel face that dilemma, you may prevent and overcome it.',
    'mission',
    (event, context) => !!context.sourceSlot?.completed && isTheNamedCard(event, context),
    { may: true },
  ),
]);
