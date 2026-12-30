// The helpers that more than one card of MoT uses. A helper of one card is in that card's file.

import { rowAt } from '../../modifiers/builders';
import { modifier, ON_PLACE } from '../modifierAbilities';

// U.S.S. Relativity and U.S.S. Wells (#2959), read where a place puts a ship "at your [HQ] mission"
// (`placeShipMissionsOf`), Enduring Love's today: the player may pick a [Fed] space mission of theirs beside each
// headquarters. A stopped ship cannot use its game text (Glossary › stopped, p. 20), so it takes a headquarters only. A mission's [Fed] is the affiliation mark of its card, read through its icons (#2739).
export const TIMESHIP_PLACEMENT = modifier(
  'When a card instructs you to place this ship at your headquarters mission, you may place it at your [Fed] space mission.',
  ON_PLACE,
  rowAt('self', 'self', {
    hqPlacement: { types: ['ship'], at: { type: 's', where: (m) => m.icons.includes('[fed]') }, text: 'your [Fed] space mission' },
  }),
);
