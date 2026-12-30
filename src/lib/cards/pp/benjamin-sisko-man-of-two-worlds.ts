import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { download, shuffle } from '../../effectSteps';

// (#2879) "and/or": two "may" steps, as Uhura Experienced Technician's (#2848). A Skip ends the effect, so the download
// is `andOr`: the player who wants only the cards back takes no Prophet card. The table keeps a card removed from the
// game in the discard pile, flagged (`removedFromGame`); the take clears the flag, so each one is back in the discard
// pile and in the game. A game by hand holds only the player's own cards, so they are the personnel "you own".
export default defineCard('Benjamin Sisko Man of Two Worlds', [
  whenPlayed(
    'When you play this personnel, you may download a Prophet card and/or take each personnel you own that has been removed from the game and place them in your discard pile.',
    {
      steps: [
        { ...download(1, 'a Prophet card', [{ keywords: ['prophet'] }]), andOr: true },
        shuffle(),
        {
          kind: 'take',
          of: { kind: 'eachFromSource', source: { kind: 'removedFromGame' }, test: [{ types: ['personnel'] }], testText: 'personnel' },
          to: { kind: 'discardPile' },
          may: true,
        },
      ],
      text: 'You may download a Prophet card and/or take each personnel you own that has been removed from the game and place them in your discard pile.',
    },
  ),
]);
