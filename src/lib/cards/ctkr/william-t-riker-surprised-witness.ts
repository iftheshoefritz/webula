import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { shipOf, isShipTitled } from '../../costModels/titles/ownCostPlace';
import { costRule } from '../costAbilities';
import { shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('William T. Riker Surprised Witness', [
  // "You may play this personnel aboard your {U.S.S. Voyager} at cost -2 to choose an opponent; they may
  // download a Q card." The opponent is not on the table: the printed cost, and the choice aboard Voyager.
  costRule('Voyager} at cost -2 to choose an opponent; they may download a Q card.', {
    label: 'William T. Riker',
    family: 'ownCost',
    playCost: (play, facts) => {
      const ship = shipOf(play, facts);
      return ship && isShipTitled(ship, 'U.S.S. Voyager')
        ? {
            cost: play.printed,
            reason: 'aboard U.S.S. Voyager',
            choice: { label: `Choose an opponent: ${MINUS}2`, cost: play.printed - 2 },
          }
        : null;
    },
  }),
  // (#2960, 8c-1 of #2830) "uses a skill": a user of a completion's cover (`cover: 'user'`) at a [DQ] mission, as
  // Tolian Soran Renegade Scientist; a dilemma's Resolve names no users. Mandatory: he goes into the draw deck, which
  // the shuffle after it shuffles.
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      "When this personnel uses a skill at a [DQ] mission, shuffle him into his owner's deck.",
      'table',
      { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'd' } },
      [{ kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'him' }, to: { kind: 'drawDeck' } }, shuffle()],
    ),
  ),
]);
