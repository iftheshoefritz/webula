// The card definitions of Sym, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, otherCommanded, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';
import { costAction } from './costAbilities';
import { commandingTitled } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';
import { download, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { allOf, movesFromHere, movesToDifferentQuadrant } from '../triggers/titles/move';
import { triggered } from './actionAbilities';

export const Sym: CardDefinition[] = [
  defineCard('Olamu', [
    // The others: the skill and the "becomes [Baj]" part are not modelled here.
    modifier(
      'While you command three [Baj] personnel, this personnel is attributes +1, gains Diplomacy, and becomes [Baj].',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => otherCommanded(c, (p) => hasAffiliation(p, 'bajoran')) >= 3, 1)))
    ),
  ]),
  defineCard('Rodriguez', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'Rodriguez', family: 'ownCost' }, commandingTitled('Khan Noonien Singh', 2))
    ),
  ]),
  // (#2153) Not modelled: the play requirement, "limit one per mission", and "While your opponent commands a Commodity,
  // your ships are Range +2."
  defineCard('The Stars Are Made of Latinum', [
    triggered(
      { when: 'ship.moved' },
      triggerRow(
        'When your ship here moves to a mission in a different quadrant, you may download a Commodity.',
        'missionCard',
        { kind: 'shipMoved', where: allOf(movesFromHere, movesToDifferentQuadrant) },
        [download(1, 'a Commodity', [{ keywords: ['commodity'] }]), shuffle()],
        { may: true }
      )
    ),
  ]),
];
