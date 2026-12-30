import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { whenPlayed } from '../effectAbilities';
import { nameCard } from '../../effectSteps';

export default defineCard('Holding Cell', [
  mustCommand('event', 6, '[DS9]'),
  // "When you play this event, name a personnel, then each player places each copy of that personnel they command on
  // this event (those personnel cannot use abilities)." (#2696): the player's half. The name is a card title only
  // (Glossary › naming cards, p. 18), kept on the event (`CardInstance.named`); then each personnel the player commands
  // with that title, stopped ones too, goes onto the event, with no pick. A card placed on an event is not in play
  // (Glossary › play and place, p. 18), and no order, trigger, attempt ability or modifier reads a personnel on a core
  // card, so a placed personnel uses no ability. The opponent's copies (#2443) and "When an opponent is about to play an
  // interrupt, prevent that interrupt and place it on this event." (#2440) stay unmodelled: they need an opponent.
  whenPlayed(
    'When you play this event, name a personnel, then each player places each copy of that personnel they command on this event (those personnel cannot use abilities).',
    {
      text: 'Name a personnel, then place each copy of that personnel you command on this event.',
      steps: [
        nameCard({ kind: 'cardTitle', types: ['personnel'] }),
        { kind: 'place', of: { kind: 'selected', of: { kind: 'namedPersonnel' } }, to: { kind: 'onThis' } },
      ],
    },
  ),
]);
