// The card definitions of MoT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasIcon, hasWholeIcon } from '../modifiers/words';
import { keywordEvent } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { discardACard, playDownload } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

export const MoT: CardDefinition[] = [
  defineCard('Fredericks', [
    modifier(
      'While this personnel is aboard your [Pa][TNG] ship, that ship is Range +1.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasIcon(target, 'pa') && hasIcon(target, 'tng') ? 1 : 0) })
    ),
  ]),
  defineCard('Nog Defiant Captain', [
    // Nog, [Fut], counts himself. The icon of the ship is read whole.
    modifier(
      'While this personnel is aboard your [DS9] ship, it is attributes +1 for each [Fut] personnel aboard (limit +4).',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        shipAttributes(counted(({ target }) => (hasWholeIcon(target, '[ds9]') ? crewPersonnel(target).filter((p) => hasIcon(p, 'fut')).length : 0), 1, 4))
      )
    ),
  ]),
  defineCard('Devidia II Access Temporal Conduit', [
    keywordEvent('Devidia II', 'When you play a Temporal event, if you have completed this mission, that event is cost -1.'),
  ]),
  defineCard('Marris', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Anthony Braxton Forward-thinking Recruiter', [
    whenPlayed(
      'When you play this personnel, you may download a [Fed] personnel.',
      playDownload('a [Fed] personnel', { types: ['personnel'], affiliations: ['federation'] })
    ),
  ]),
];
