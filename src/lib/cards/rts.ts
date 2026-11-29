// The card definitions of RTS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { placeShip, score } from '../effectSteps';
import { attributes, rowAt, shipAttributes, weaponsAndShields, when } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasAffiliation, hasIcon, isPersonnel, printedOf } from '../modifiers/words';
import { missions, missions as viewMissions } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, WHILE } from './modifierAbilities';
import { threeFerengi } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

const points = (mission: { card: { row?: any } | null }) => Number(mission.card?.row?.points) || 0;

const GEORDI_ORDER =
  "If this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG] ship, return him to his owner's hand to place that ship at your mission.";

export const RTS: CardDefinition[] = [
  defineCard('Nador Curious Commander', [
    // Nador, an [AU] personnel, is +1 himself.
    modifier(
      'While you have completed a mission worth 40 or more points, each [AU] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(when(({ view, target }) => isPersonnel(target) && hasIcon(target, 'au') && viewMissions(view, { completed: true }).some((m) => points(m) >= 40), 1))
      )
    ),
  ]),
  defineCard('Bird-of-Prey', [
    modifier(
      'This ship is Range +1 for each [Rom] personnel aboard who has a cost of 4 or more (Limit +3). This ship is Weapons +1 and Shields +1 for each [Pa][Rom] personnel aboard (Limit +3).',
      ALWAYS,
      rowAt('self', 'self', {
        range: counted(({ source }) => crewPersonnel(source).filter((p) => hasAffiliation(p, 'romulan') && printedOf(p, 'cost') >= 4).length, 1, 3),
        ...weaponsAndShields(counted(({ source }) => crewPersonnel(source).filter((p) => hasIcon(p, 'pa') && hasAffiliation(p, 'romulan')).length, 1, 3)),
      })
    ),
  ]),
  defineCard('A. G. Robinson Prototype Captain', [
    modifier(
      'Each of your [SF] ships is attributes +1.',
      ALWAYS,
      rowAt('commanded', 'shipsOnRows', shipAttributes(({ target }) => (hasAffiliation(target, 'starfleet') ? 1 : 0)))
    ),
  ]),
  defineCard('Coordinated Counterattack', [mustCommand('event', 6, '[TOS]')]),
  defineCard('Defensive Upgrades', [mustCommand('event', 6, '[DS9]')]),
  defineCard('Noble Intentions', [mustCommand('event', 6, '[SF]')]),
  // "Order - If this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG]
  // ship, return him to his owner's hand to place that ship at your mission." (#2021) "That ship" is the one he was
  // aboard when he returned to hand; "your mission" is any mission of the player's but the one the ship is at. The
  // condition is shown, not checked.
  defineCard('Geordi La Forge Battleship Engineer', [
    {
      clause: `Order - ${GEORDI_ORDER}`,
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: GEORDI_ORDER,
          condition: {
            kind: 'unchecked',
            needs: 'a check of his crew and his ship',
            text: 'this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG] ship',
          },
          cost: { kind: 'returnThisToHand' },
          steps: [placeShip('your mission')],
        },
      },
    },
  ]),
  defineCard('Brunt Acting Grand Nagus', [
    // "When you play this personnel, if you command a mission worth 40 or more points and three [Fer] personnel,
    // score 5 points." His cost clause is a cost model (`completedMission.ts`).
    whenPlayed(
      'When you play this personnel, if you have completed a mission requiring Acquisition or Treachery, he is cost -4. When you play this personnel, if you command a mission worth 40 or more points and three [Fer] personnel, score 5 points.',
      {
        steps: [score(5)],
        condition: {
          kind: 'table',
          holds: (r) => missions(r, { where: (m) => m.type !== '' && m.points >= 40 }).length > 0 && threeFerengi.holds(r),
          text: () => 'you command a mission worth 40 or more points and three [Fer] personnel',
        },
        text: 'Score 5 points.',
      }
    ),
  ]),
];
