// The card definitions of ZH, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { staffedShipAtThisMission } from '../tableView';
import { draw } from '../effectSteps';
import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';
import { costAction } from './costAbilities';
import { forEachHere } from '../costModels/titles/ownCostPlace';
import { mayCostModel } from '../costModels/titles/mayCost';
import { own, withRows } from '../costModels/rows';

export const ZH: CardDefinition[] = [
  defineCard('Soltok IV Transport "Medical Supplies"', [
    // The row reads its own slot (#2149): a staffed [Maq] ship on this mission's ship row.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, if your staffed [Maq] ship is at this mission, you may draw a card.',
        'mission',
        { kind: 'turnStarted' },
        [draw(1)],
        { may: true, condition: staffedShipAtThisMission('maq', '[Maq]') },
      ),
    ),
  ]),
  defineCard('Particle 010', [mustCommand('event', 3, '[Bor]')]),
  defineCard('Pavel A. Chekov Experienced Adept', [
    costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
  ]),
  defineCard('Scimitar Reman Warbird', [
    costAction(
      'When you play this ship, it is cost -1 for each Reman at this mission.',
      withRows(
        { title: 'Scimitar Reman Warbird', label: 'Scimitar', family: 'ownCost' },
        own(
          forEachHere(
            (p) => p.species.includes('reman'),
            (n) => (n === 1 ? '1 Reman' : `${n} Remans`),
          ),
        ),
      ),
    ),
  ]),
];
