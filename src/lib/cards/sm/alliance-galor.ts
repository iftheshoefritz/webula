import { defineCard } from '../model';
import { DISCARDS, cardsText } from '../../costModels/titles/deckDiscard';
import { costRule } from '../costAbilities';

export default defineCard('Alliance Galor', [
  // "When you play this ship, discard the top three cards of your deck. This ship is cost -1 for each
  // Human personnel discarded in this way." A short deck discards what it holds and counts those.
  costRule('This ship is cost -1 for each Human personnel discarded in this way.', {
    family: 'ownCost',
    playCost: (play, facts) => {
      const top = (facts.drawDeckTop ?? []).slice(0, DISCARDS);
      if (!top.length) return { cost: play.printed, reason: 'no card discarded, the draw deck is empty' };
      const humans = top.filter((c) => c.type === 'personnel' && c.species.includes('human')).length;
      return {
        cost: Math.max(0, play.printed - humans),
        reason: `${humans} Human personnel of ${cardsText(top.length)} discarded`,
        discard: { ids: top.map((c) => c.id) },
      };
    },
  }),
]);
