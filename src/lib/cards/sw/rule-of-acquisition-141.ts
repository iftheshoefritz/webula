import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

// (#2568) "Plays in your core." The start-of-turn row's source is the card beneath one of the player's missions
// (`beneathMission`), and its filter reads that mission's title: Oo-mox and Ferenginar Financial Hub put cards there.
// The exchange puts this event in the core and the Rule the player picks beneath that mission; with no Rule in the
// core it has no effect. "When you do not command three [Fer] personnel, destroy this event." is not modelled: it is a
// state, not an event, and no trigger waits for a change of the count of commanded personnel (the owner's decision on
// #2479).
export default defineCard('Rule of Acquisition #141', [
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of each of your turns, if this event is beneath your {Ferenginar}, you may exchange it with a Rule in your core.',
      'beneathMission',
      { kind: 'turnStarted', where: (_event, context) => context.sourceSlot?.cardTitle === 'ferenginar' },
      [
        {
          kind: 'exchange',
          original: { place: { kind: 'sourceCard' } },
          replacement: { place: { kind: 'core' }, pick: 'player' },
          filter: [{ kind: 'keyword', keyword: 'rule', text: 'a Rule' }],
        },
      ],
      { may: true },
    ),
  ),
]);
