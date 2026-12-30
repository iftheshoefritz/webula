import { draw } from '../../effectSteps';
import { defineCard } from '../model';
import { titledAtThisMission } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Vash Treasure Hunter', [
  // (#2874) The place leads a "may" stage and the draw runs with it, so a Skip skips the draw too, as Nel Apgar's. The
  // place takes one card, or none from an empty discard pile, and the draw still runs: "you must perform as much as you
  // can" (Glossary › actions › Effects, p. 15). The draw reads the slot Vash stands at when it runs: a Jean-Luc Picard,
  // any subtitle, there makes it two ("When you name a card, you do so by card title only", Glossary › naming cards,
  // p. 18).
  whenPlayed(
    'When you play this personnel, you may place a card from your discard pile on the bottom of your deck, then draw a card (or, if {Jean-Luc Picard} is at this mission, draw two cards instead).',
    {
      steps: [
        {
          kind: 'place',
          of: { kind: 'pickedFromSource', source: { kind: 'discardPile' }, upTo: 1, exactly: true },
          to: { kind: 'drawDeckBottom' },
          may: true,
        },
        draw(1, { instead: { count: 2, while: titledAtThisMission('Jean-Luc Picard') } }),
      ],
      text: 'You may place a card from your discard pile on the bottom of your deck, then draw a card (or, if Jean-Luc Picard is at this mission, draw two cards instead).',
    },
  ),
]);
