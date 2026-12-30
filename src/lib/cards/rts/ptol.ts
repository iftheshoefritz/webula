import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { forEachChosen, PTOL_REVEALS } from '../../costModels/titles/opponentCost';
import { costAction } from '../costAbilities';

export default defineCard('Ptol', [
  // In a bot game the table holds the opponent's dilemma pile (#1738): the play reveals its top four,
  // counts the dual dilemmas and puts the four on the bottom of the pile. Elsewhere the player counts.
  // The whole clause is quoted here (#2839): this one ability does the reveal and the place on the bottom, with no
  // second reveal. "In any order" is not modelled: the four go to the bottom in the order they were revealed.
  costAction(
    "When you play this personnel, reveal four cards from the top of an opponent's dilemma pile. This personnel is cost -1 for each dual dilemma revealed. Place the revealed cards on the bottom of the owner's dilemma pile in any order.",
    {
      family: 'ownCost',
      playCost: (play, facts) => {
        const pile = facts.opponentDilemmaPile;
        if (!pile) return forEachChosen(1, 4, 'Dual dilemmas revealed', `${MINUS}1 for each dual dilemma of four revealed`)(play);
        const revealed = pile.slice(0, PTOL_REVEALS);
        const duals = revealed.filter((c) => c.dilemmaType === 'd').length;
        const cards = revealed.length === 1 ? 'card' : 'cards';
        return {
          cost: Math.max(0, play.printed - duals),
          reason: `${duals} dual ${duals === 1 ? 'dilemma' : 'dilemmas'} of ${revealed.length} ${cards} revealed, put on the bottom of the dilemma pile`,
          ...(revealed.length ? { reveal: { ids: revealed.map((c) => c.id) } } : {}),
        };
      },
    },
  ),
]);
