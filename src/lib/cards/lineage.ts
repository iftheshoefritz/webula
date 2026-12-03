// The card definitions of Lineage, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { personnel } from '../tableView';
import { drawOnPlay, playedPersonnel } from '../triggers/titles/play';
import { ONCE_EACH_TURN } from '../useLimit';
import { defineCard, type CardDefinition } from './model';
import { draw, shuffleHandIntoDeck } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { firstTurn } from '../triggers/titles/turnStart';
import { triggered } from './actionAbilities';

export const Lineage: CardDefinition[] = [
  defineCard('Obrist Temporal Tactician', [
    // A card in the hand (#2148): its use discards it, so the hand it shuffles in is the rest.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, you may discard this card from hand to shuffle your hand into your deck, then draw six cards.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [shuffleHandIntoDeck(), draw(6)],
        { may: true, useCost: { kind: 'discardSelf' } }
      )
    ),
  ]),
  defineCard('Enrique Muniz Dependable Troubleshooter', [
    // Not his own play: none of his species the player commands is the played personnel's, him aside.
    drawOnPlay(
      'When you play a [DS9] personnel of a species you do not command, you may draw a card. You may do this only once each turn.',
      'table',
      (event, { view, source }) => {
        const played = playedPersonnel(event, view);
        if (!played || played.id === source?.id || !played.icons.includes('[ds9]') || !played.species.length) return false;
        const others = personnel(view, { unstopped: true }).filter((p) => p.id !== played.id);
        return !others.some((p) => p.species.some((s) => played.species.includes(s)));
      },
      { limit: ONCE_EACH_TURN }
    ),
  ]),
];
