import { defineCard } from '../model';
import { unstop } from '../../effectSteps';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

// (#2507) A core row on the completion (attempting missions 5.d), as Building a Bridge's. "At that mission" is the
// event's mission, as Krem Unidentified Pirate's unstop. Glossary › stopped (p. 19–20) bars a stopped card's use for a
// requirement, but the card text itself names the species of the stopped personnel, so the pick reads it.
export default defineCard('Respect in Diversity', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When you complete a mission, you may unstop any number of your stopped [SF] personnel at that mission. They must each be a different species.',
      'core',
      { kind: 'missionCompleted' },
      [
        unstop(0, 'stopped [SF] personnel at that mission', [{ types: ['personnel'], affiliations: ['starfleet'] }], {
          at: 'eventMission',
          anyNumber: true,
          differentSpecies: true,
        }),
      ],
      { may: true },
    ),
  ),
]);
