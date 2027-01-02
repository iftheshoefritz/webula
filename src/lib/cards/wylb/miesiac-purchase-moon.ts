import { missions as viewMissions } from '../../tableView';
import { defineCard } from '../model';
import { onThisCompleted, completedHaving } from '../../triggers/events/missionCompleted';

export default defineCard('Miesiac Purchase Moon', [
  // (#2822) The Acquisition of the personnel involved in the completion, level by level. The card goes beneath the first
  // of the player's missions of the card title, as Obol's does; with no Ferenginar the clause has no effect.
  onThisCompleted(
    'When you complete this mission, if your personnel completing it have 4 Acquisition, you may place a card from hand beneath your {Ferenginar}.',
    [
      {
        kind: 'place',
        of: { kind: 'fromHand', count: 1, upTo: true, text: 'a card' },
        to: { kind: 'beneathMission', title: 'Ferenginar' },
      },
    ],
    {
      may: true,
      where: (event, context) =>
        completedHaving(4, 'acquisition')(event, context) && viewMissions(context.view, { titled: 'Ferenginar' }).length > 0,
    },
  ),
]);
