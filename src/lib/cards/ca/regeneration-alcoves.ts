import { hasWord } from '../../modifiers/words';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, inCore } from '../../costModels/rows';
import type { CostMission } from '../../costModels/model';
import { shipOf } from '../../costModels/titles/ownCostPlace';
import { rowCardTitleOf } from '../../cardTitle';
import { headquartersSlots } from '../../playPlaces/headquarters';
import { hasIcon, titleMatches } from '../../playPlaces/words';

// "When you are about to play a [Bor] personnel at your Unicomplex, …" (Regeneration Alcoves): its place and its cost.
const ALCOVES =
  'When you are about to play a [Bor] personnel at your Unicomplex, you may discard the top card of your deck to play that personnel aboard your [Bor] ship instead.';

export default defineCard('Regeneration Alcoves', [
  // "Plays in your core." (#2481) The place: while it is in the core, a [Bor] personnel that the player's Unicomplex
  // admits ("You may play [Bor] cards and equipment at this mission.") may be played into the crew of any [Bor] ship
  // the player has, wherever it is. "Personnel, Ships, and Equipment are played at a headquarters mission if that
  // mission's game text allows those cards to be played there." (Playing and Drawing Cards › Playing Specific Kinds
  // of Cards, p. 9) Like every place it only warns: the discard is the cost choice below, not a step of the play.
  {
    clause: ALCOVES,
    is: 'continuous',
    opens: { when: 'play.declared' },
    model: {
      concern: 'place',
      row: {
        grants: (card, table, add) => {
          if (!hasIcon(card, '[Bor]') || !headquartersSlots(table, card).some((i) => titleMatches(table.slots[i].mission, 'Unicomplex')))
            return;
          for (const ship of table.slots.flatMap((s) => s.ships)) if (hasIcon(ship.card, '[Bor]')) add.crew(ship.id);
        },
      },
    },
  },
  // The discard (#2481): a play of a [Bor] personnel into a [Bor] ship's crew away from Unicomplex, while the player
  // commands Unicomplex, offers "discard the top card of your deck" at the printed cost, as Type III Galor offers its
  // discard; only while the draw deck holds a card. At Unicomplex its own rule lets the personnel board.
  costAction(
    ALCOVES,
    withRows(
      { title: 'Regeneration Alcoves', family: 'ownCost' },
      inCore(({ play, facts }) => {
        const ship = play.type === 'personnel' ? shipOf(play, facts) : undefined;
        const unicomplex = (m: CostMission | undefined) => !!m && rowCardTitleOf({ title: m.cardTitle, name: m.name }) === 'unicomplex';
        return ship &&
          hasWord(play.affiliation, 'borg') &&
          hasWord(ship.affiliation, 'borg') &&
          (facts.missions ?? []).some(unicomplex) &&
          !unicomplex(facts.missions?.[play.missionIndex ?? -1]) &&
          (facts.drawDeckTop ?? []).length > 0
          ? {
              cost: play.printed,
              reason: 'aboard a [Bor] ship if you discard the top card of your deck',
              choice: { label: 'Discard the top card: aboard a [Bor] ship', cost: play.printed, discardTop: 1 },
            }
          : null;
      }),
    ),
  ),
]);
