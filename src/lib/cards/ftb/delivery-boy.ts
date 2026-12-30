import { defineCard } from '../model';
import { coreIds } from '../../costModels/titles/tableUse';
import { costAction } from '../costAbilities';

export default defineCard('Delivery Boy', [
  // "Plays in your core. When you are about to play a Q event or a Temporal event, you may destroy this
  // event to play that event at cost -3."
  {
    ...costAction('When you are about to play a Q event or a Temporal event, you may destroy this event to play that event at cost -3.', {
      family: 'standingRule',
      usesForPlay: (play, facts) =>
        play.type === 'event' && (play.keywords ?? []).some((k) => k === 'q' || k === 'temporal')
          ? coreIds('Delivery Boy', facts).map((id) => ({ id, amount: 3, effect: 'destroy' as const }))
          : [],
    }),
    rank: 20,
  },
]);
