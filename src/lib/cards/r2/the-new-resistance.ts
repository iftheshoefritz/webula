import { defineCard } from '../model';
import { coreIds } from '../../costModels/titles/tableUse';
import { costRule } from '../costAbilities';

export default defineCard('The New Resistance', [
  // "Plays in your core. When you play a Dissident personnel, you may reveal the top card of your deck. If it
  // is a Dissident, you may play him or her at cost -3." (#1763) A play of a Dissident personnel offers a
  // reveal of the top card while the draw deck has one; a revealed Dissident personnel then plays from the
  // draw deck at −3 (`pendingDiscountsOf`), the one play from the draw deck the table charges.
  {
    ...costRule('If it is a Dissident, you may play him or her at cost -3.', {
      family: 'standingRule',
      usesForPlay: (play, facts) =>
        play.type === 'personnel' && (play.keywords ?? []).includes('dissident') && (facts.drawDeckTop ?? []).length > 0
          ? // One offer per play, however many copies are there: the first copy's.
            coreIds('The New Resistance', facts)
              .slice(0, 1)
              .map((id) => ({ id, amount: 0, effect: 'revealTop' as const }))
          : [],
    }),
    rank: 10,
  },
]);
