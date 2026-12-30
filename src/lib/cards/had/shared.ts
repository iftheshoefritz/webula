// The helpers that more than one card of HaD uses. A helper of one card is in that card's file.

import { removeSourceFromGame } from '../../effectSteps';
import type { AbilityInput } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

/**
 * "At the start of your turn, if this personnel is not on Ba'ku Planet, remove him from the game." (#2975): a mandatory
 * response to the start of the turn of each of the three natives in an away team or crew. On the planet is in the away
 * team of the mission titled Ba'ku Planet: one aboard a ship at a planet mission is "present only with the cards on that
 * ship, not with the cards on that planet" (Other Important Rules › Present, p. 13).
 */
export const removedUnlessOnBakuPlanet = (pronoun: 'him' | 'her'): AbilityInput =>
  triggered(
    { turn: 'start' },
    triggerRow(
      `At the start of your turn, if this personnel is not on Ba'ku Planet, remove ${pronoun} from the game.`,
      'table',
      {
        kind: 'turnStarted',
        where: (_event, { source, sourceSlot }) =>
          sourceSlot?.cardTitle !== "ba'ku planet" || !sourceSlot.awayTeam.some((p) => p.id === source?.id),
      },
      [removeSourceFromGame()],
    ),
  );
