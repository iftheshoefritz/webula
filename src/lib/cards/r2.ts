// The card definitions of R2, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasSkill, speciesOf } from '../modifiers/words';
import type { TableView } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand } from './modifierAbilities';
import { discardTopByDownloadedCost, download, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { scoreOnCompletion } from '../triggers/titles/completion';

// The personnel of the discard pile with the skill `skill`, a card removed from the game there too.
const discardedWith = ({ discard }: TableView, skill: string) => discard.filter((c) => c.type === 'personnel' && hasSkill(c, skill)).length;

export const R2: CardDefinition[] = [
  defineCard('Odo Curzon Odo', [
    modifier(
      'This personnel is Cunning +1 for each Diplomacy personnel in your discard pile (limit +4). This personnel is Strength +1 for each Security personnel in your discard pile (limit +4).',
      ALWAYS,
      rowAt('self', 'self', {
        cunning: counted(({ view }) => discardedWith(view, 'diplomacy'), 1, 4),
        strength: counted(({ view }) => discardedWith(view, 'security'), 1, 4),
      })
    ),
  ]),
  defineCard('Dominion Battleship', [
    // Each species once.
    modifier(
      "This ship is attributes +1 for each of these species you have aboard it: Changeling, Jem'Hadar, Vorta.",
      ALWAYS,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => ['changeling', "jem'hadar", 'vorta'].filter((species) => crewPersonnel(source).some((p) => speciesOf(p) === species)).length)
      )
    ),
  ]),
  defineCard('Quintessence', [
    mustCommand('event', 3, '[Bor]'),
    // "Plays in your core. … When you do this, discard cards from the top of your deck equal to the cost of that card."
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may download a [Bor] personnel or [Bor] ship.',
        'core',
        { kind: 'turnStarted' },
        [
          download(1, 'a [Bor] personnel or [Bor] ship', [
            { types: ['personnel'], icons: ['[bor]'] },
            { types: ['ship'], icons: ['[bor]'] },
          ]),
          shuffle(),
          discardTopByDownloadedCost(),
        ],
        { may: true }
      )
    ),
  ]),
  defineCard('Disadvantage Into Advantage', [mustCommand('event', 3, '[TNG]')]),
  defineCard('Biogenic Weapon', [mustCommand('event', 2, '[Fed][Maq]')]),
  defineCard('Distant Exploration', [
    // "Plays on your headquarters mission."
    scoreOnCompletion(
      'When you complete a mission that has a different quadrant icon than this mission, score 5 points.',
      'missionCard',
      { where: (event, { sourceSlot }) => !!sourceSlot && event.quadrant !== sourceSlot.quadrant },
      5
    ),
  ]),
];
