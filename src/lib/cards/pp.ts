// The card definitions of PP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { commandsKeywordCard, type TableReader } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, mustCommand, WHILE } from './modifierAbilities';
import { playDownload } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { destroyEvent } from '../effectSteps';

// "While no player commands a Temporal event" (Morgan Bateson).
const TEMPORAL_EVENT = commandsKeywordCard({ keyword: 'temporal', type: 'event' });
const NO_TEMPORAL_EVENT = { holds: (view: TableReader) => !TEMPORAL_EVENT.holds(view), text: () => 'no player commands a Temporal event' };

export const PP: CardDefinition[] = [
  defineCard('Travis Mayweather Damaged Navigator', [
    // Unused Range is the Range on the table less the Range used this turn, the Range left the ship's card shows.
    // The skills are not modelled here.
    modifier(
      'While this personnel is at a Region: Delphic Expanse mission, if there is a [SF] ship at this mission with unused Range>5, this personnel is attributes +1 and gains Geology, Honor, and Security.',
      WHILE,
      rowAt(
        'self',
        'self',
        attributes(
          when(
            ({ view, slot, rangeOf }) =>
              !!slot &&
              String(slot.card?.row?.keywords ?? '').toLowerCase().includes('region: delphic expanse') &&
              slot.ships.some((ship) => hasAffiliation(ship, 'starfleet') && rangeOf(ship) - (view.rangeUsed[ship.id] ?? 0) > 5),
            1
          )
        )
      )
    ),
  ]),
  defineCard('Morgan Bateson Confident Commander', [
    // A Temporal event in the core, or placed on a mission card or a ship.
    modifier(
      'While no player commands a Temporal event, this personnel is attributes +1.',
      { while: NO_TEMPORAL_EVENT },
      rowAt('self', 'self', attributes(1), { condition: NO_TEMPORAL_EVENT })
    ),
  ]),
  defineCard('Holding Cell', [mustCommand('event', 6, '[DS9]')]),
  defineCard('Ibboko Kreetassan Chancellor', [
    whenPlayed(
      'When you play this personnel, you may download a Ritual event or a Kreetassan personnel.',
      playDownload('a Ritual event or a Kreetassan personnel', { types: ['event'], keywords: ['ritual'] }, { types: ['personnel'], species: ['kreetassan'] })
    ),
  ]),
  defineCard('Dukat Cardassian Representative', [
    // "Order - Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event." (#2016) A hand
    // holds no dilemma or mission, so the non-personnel cards are its ships, equipment, events and interrupts. His
    // "when you play" clause is not modelled.
    ordered({
      text: 'Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event.',
      cost: {
        kind: 'discardFromHandChoice',
        options: [
          { count: 3, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'three non-personnel cards' },
          { count: 2, test: [{ icons: ['[tn]'] }], text: 'two [TN] cards' },
        ],
      },
      steps: [destroyEvent()],
    }),
  ]),
];
