import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Dark Secrets', [
  // An interrupt of the hand (#2599). The cost removes two cards of the discard pile from the game, the player's pick,
  // set apart there (Glossary › remove from the game, p. 19). "Each of your [Baj] personnel" are those of the
  // attempting group (`involved`): a change until the end of the dilemma reads nowhere else. Only the +1 is modelled:
  // "or +3 if you choose an opponent to choose the two cards" needs the bot to choose them, which it does not (#2443).
  usedInAttempt({
    text: 'When your [Baj] personnel is facing a dilemma, remove two cards in your discard pile from the game to make each of your [Baj] personnel attributes +1 until the end of that dilemma (or +3 if you choose an opponent to choose the two cards you remove from the game instead).',
    label: 'Each [Baj] personnel attributes +1',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['bajoran'] }],
    cost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{}], text: 'a card', count: 2 } }],
    steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
  }),
]);
