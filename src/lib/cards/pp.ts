// The card definitions of PP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { commandsKeywordCard, missionAt, type TableReader } from '../tableView';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, mustCommand, WHILE } from './modifierAbilities';
import { playDownload } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { destroyEvent } from '../effectSteps';
import { costAction } from './costAbilities';
import { inRegion, ownModel, perMission, plural } from '../costModels/titles/missionCount';
import { mayCostModel } from '../costModels/titles/mayCost';

// "While no player commands a Temporal event" (Morgan Bateson).
const TEMPORAL_EVENT = commandsKeywordCard({ keyword: 'temporal', type: 'event' });
const NO_TEMPORAL_EVENT = { holds: (view: TableReader) => !TEMPORAL_EVENT.holds(view), text: () => 'no player commands a Temporal event' };

// T'Pol's "While this personnel is at a Region: Delphic Expanse mission, ignore her next ability" (#2185): her 3.g row
// holds only at a mission of another region.
const NOT_IN_DELPHIC_EXPANSE = {
  holds: (view: TableReader, at?: { missionIndex?: number }) => !(missionAt(view, at?.missionIndex)?.regions ?? []).includes('delphic expanse'),
  text: () => 'she is not at a Region: Delphic Expanse mission',
};

export const PP: CardDefinition[] = [
  defineCard("T'Pol Damaged Science Officer", [
    // Step 3.g of a bot attempt (#2185): `faced` counts the dilemmas the attempt faced, this one included. "Stop her"
    // is the stop of her own card, as the cost step `stop` of `thisCard` does it; the row has no step of its own.
    triggered(
      { when: 'dilemma.aboutToFace' },
      triggerRow(
        'When this personnel is about to face the third dilemma of a mission attempt, stop her.',
        'self',
        { kind: 'aboutToFaceDilemma', self: true, where: (event) => event.faced === 3 },
        [],
        { useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }], condition: NOT_IN_DELPHIC_EXPANSE }
      )
    ),
  ]),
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
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHandChoice',
            options: [
              { count: 3, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'three non-personnel cards' },
              { count: 2, test: [{ icons: ['[tn]'] }], text: 'two [TN] cards' },
            ],
          },
        },
      ],
      steps: [destroyEvent()],
    }),
  ]),
  defineCard('Giotto Security Chief', [
    costAction(
      'You may play this personnel at cost +2 to prevent and overcome the first dilemma he faces this turn that has a cost of 1 or more and does not require a skill.',
      mayCostModel(2, 'Prevent a dilemma')
    ),
  ]),
  defineCard('Trellium-D', [
    costAction(
      'When you play this equipment, it is cost -1 for each Region: Delphic Expanse mission you command.',
      ownModel(
        'Trellium-D',
        undefined,
        perMission(-1, inRegion('delphic expanse'), (n) => `you command ${plural(n, 'Delphic Expanse mission', 'Delphic Expanse missions')}`)
      )
    ),
  ]),
];
