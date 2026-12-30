import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { reportsToRule } from '../placeAbilities';
import { TIMESHIP_PLACEMENT } from './shared';

export default defineCard('U.S.S. Relativity Federation Timeship', [
  // (#3071) A mandatory row of the ship on the table ("1. Start of Turn", Turn Sequence, p. 8), with no pick: each
  // personnel the player commands with no [Fut] icon, stopped ones too, since place uses none of their characteristics
  // ("When your card is stopped, you do not "lose command" of that card", Glossary › stopped, p. 19), in the away
  // teams and aboard the ships, never the brig: "You do not command a personnel in your brig" (Other Important Rules ›
  // Brig and Captives, p. 14). Place is no kill and no discard (Glossary › play and place, p. 18). The ship itself is no
  // personnel.
  triggered(
    { turn: 'start' },
    triggerRow(
      "At the start of each of your turns, place each non-[Fut] personnel you command in his or her owner's discard pile.",
      'table',
      { kind: 'turnStarted' },
      [
        {
          kind: 'place',
          of: {
            kind: 'selected',
            of: { kind: 'commanded', test: [{ types: ['personnel'], notIcons: ['[fut]'] }], stopped: true },
            text: 'each non-[Fut] personnel you command',
          },
          to: { kind: 'discardPile' },
        },
      ],
    ),
  ),
  TIMESHIP_PLACEMENT,
  // The deck builder's `reportsto:` value for a deck with no headquarters (#2107): the ship with {Curnab Sector},
  // whose "While you do not command a [H] mission, you may play Temporal ships here." adds its ships to the value.
  reportsToRule('You may play [Fut][Fed] personnel and equipment aboard this ship.', {
    name: 'Prevent Historical Disruption Relativity',
    label: 'Prevent Historical Disruption (Relativity)',
    at: 'Curnab Sector',
  }),
]);
