import { rowAt, subtractWhen, movesBetween, inRegion } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Xhosa Sponsored Transport', [
  modifier(
    'While this ship is about to move between a Region: Bajor System mission and a non-Region: Bajor System mission, subtract 1 from the Range required.',
    WHILE,
    rowAt(
      'moveShip',
      'move',
      subtractWhen(
        (m) =>
          movesBetween(
            m,
            (c) => inRegion(c, 'bajor system'),
            (c) => !inRegion(c, 'bajor system'),
          ),
        1,
      ),
    ),
  ),
  // (#3073) A "may" row of the ship on the table at the start of the player's turn ("1. Start of Turn", Turn Sequence,
  // p. 8). Staffed is the rule's own test (`isStaffed`: "All the icons in the ship's staffing requirements" and a
  // personnel of its affiliation, Execute Orders › Order – Move a Ship, p. 10). Offered while the discard pile holds an
  // equipment or a personnel. A place, no download, so no shuffle follows.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of each of your turns, if this ship is staffed at a non-headquarters mission, you may place an equipment or a personnel from your discard pile on top of your deck.',
      'table',
      {
        kind: 'turnStarted',
        where: (_event, { view, source, sourceSlot }) =>
          !!sourceSlot &&
          sourceSlot.type !== 'h' &&
          sourceSlot.ships.some((s) => s.id === source?.id && s.staffed) &&
          view.discard.some((c) => !c.removedFromGame && (c.type === 'equipment' || c.type === 'personnel')),
      },
      [
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 1,
            exactly: true,
            test: [{ types: ['equipment'] }, { types: ['personnel'] }],
            testText: 'an equipment or a personnel',
          },
          to: { kind: 'drawDeckTop' },
        },
      ],
      { may: true },
    ),
  ),
]);
