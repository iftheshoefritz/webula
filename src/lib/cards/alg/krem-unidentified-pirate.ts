import { defineCard } from '../model';
import { unstop } from '../../effectSteps';
import { presentWithSource } from '../../triggers/titles/aboutTo';
import { personnel } from '../../tableView';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

// (#2282) A user of the cover, present with two [Pa][Fer] personnel (`presentWithSource`: unstopped, in his away team
// or crew); the unstop takes every stopped [Fer] personnel at the completed mission.
export default defineCard('Krem Unidentified Pirate', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, if he is present with two [Pa][Fer] personnel, you may unstop all your stopped [Fer] personnel at this mission.',
      'table',
      {
        kind: 'missionCompleted',
        cover: 'user',
        where: (_, { view, source }) =>
          personnel(view, { unstopped: true, icon: '[pa]', affiliation: 'ferengi' }).filter(
            (p) => p.id !== source?.id && presentWithSource(view, source, p.id),
          ).length >= 2,
      },
      [
        unstop(0, 'stopped [Fer] personnel at this mission', [{ types: ['personnel'], affiliations: ['ferengi'] }], {
          at: 'eventMission',
          each: true,
        }),
      ],
      { may: true },
    ),
  ),
]);
