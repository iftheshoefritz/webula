import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { destroyEvents, score } from '../../effectSteps';

const ASSAULT_OR_MANEUVER = ['assault', 'maneuver'];

// (#2282) A user of the cover, offered while the player commands three Assault and/or Maneuver events in the core or on
// a mission card, the events a destroy may take (`destroyEventCandidates`).
export default defineCard('Azetbur Visionary Chancellor', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, you may destroy three of your Assault and/or Maneuver events to score 10 points.',
      'table',
      {
        kind: 'missionCompleted',
        cover: 'user',
        where: (_, { view }) =>
          view.events.filter((e) => e.place !== 'ship' && e.keywords.some((k) => ASSAULT_OR_MANEUVER.includes(k))).length >= 3,
      },
      [destroyEvents(3, 'Assault and/or Maneuver events', [{ types: ['event'], keywords: ASSAULT_OR_MANEUVER }]), score(10)],
      { may: true },
    ),
  ),
]);
