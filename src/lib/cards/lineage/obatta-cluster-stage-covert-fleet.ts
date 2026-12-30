import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { standingCost, COST_RELATED } from '../missionAbilities';
import type { CostMission } from '../../costModels/model';
import { missionRuleModel, isCompleted } from '../../costModels/titles/missionRule';
import { shipOf } from '../../costModels/titles/ownCostPlace';
import { rowCardTitleOf } from '../../cardTitle';
import { hasWord } from '../../modifiers/words';
import { headquartersSlots } from '../../playPlaces/headquarters';
import { titleMatches, typeOf, hasIcon } from '../../playPlaces/words';

// The one clause of Obatta Cluster: its place and its cost.
const OBATTA =
  "When you are about to play a [Dom] personnel at your {Founders' Homeworld}, if this mission is complete, you may discard the top card of your deck to play him or her aboard your [Dom] ship.";

export default defineCard('Obatta Cluster Stage Covert Fleet', [
  // (#2857) As Regeneration Alcoves (`ca/regeneration-alcoves.ts`), with the complete mission in place of the core: the crew of each [Dom]
  // ship the player has is a place for a [Dom] personnel that their Founders' Homeworld admits. Like every place it
  // only warns; the discard is the cost choice below.
  {
    clause: OBATTA,
    is: 'continuous',
    opens: { when: 'play.declared' },
    model: {
      concern: 'place',
      row: {
        grants: (card, table, add) => {
          const complete = table.slots.some((s) => (s.completed || table.optimistic) && titleMatches(s.mission, 'Obatta Cluster'));
          if (!complete || typeOf(card) !== 'personnel' || !hasIcon(card, '[Dom]')) return;
          if (!headquartersSlots(table, card).some((i) => titleMatches(table.slots[i].mission, "Founders' Homeworld"))) return;
          for (const ship of table.slots.flatMap((s) => s.ships)) if (hasIcon(ship.card, '[Dom]')) add.crew(ship.id);
        },
      },
    },
  },
  standingCost('Obatta Cluster', OBATTA, COST_RELATED),
  // The discard: a play of a [Dom] personnel into a [Dom] ship's crew away from Founders' Homeworld, while the player
  // commands it, offers "discard the top card of your deck" at the printed cost; only while the draw deck holds a card.
  costAction(
    OBATTA,
    missionRuleModel('Obatta Cluster Stage Covert Fleet', 'Obatta Cluster', (play, facts, slot) => {
      const ship = play.type === 'personnel' ? shipOf(play, facts) : undefined;
      const homeworld = (m: CostMission | undefined) =>
        !!m && rowCardTitleOf({ title: m.cardTitle, name: m.name }) === "founders' homeworld";
      return ship &&
        isCompleted(facts, slot) &&
        hasWord(play.affiliation, 'dominion') &&
        hasWord(ship.affiliation, 'dominion') &&
        (facts.missions ?? []).some(homeworld) &&
        !homeworld(facts.missions?.[play.missionIndex ?? -1]) &&
        (facts.drawDeckTop ?? []).length > 0
        ? {
            cost: play.printed,
            reason: 'aboard a [Dom] ship if you discard the top card of your deck',
            choice: { label: 'Discard the top card: aboard a [Dom] ship', cost: play.printed, discardTop: 1 },
          }
        : null;
    }),
  ),
]);
