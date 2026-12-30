import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Julian Bashir "Unnatural Freak"', [
  // (#3017, 13a-2 of #2758) A "While … attempting a mission" action of his own, for the whole attempt. The cost removes
  // two cards of the discard pile from the game, the player's pick, as Dark Secrets' does (Glossary › remove from the
  // game, p. 19), and he gains Treachery until the end of the turn.
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may remove two cards in your discard pile from the game to make him gain Treachery until the end of this turn. You may do this only once each turn.',
    label: 'Gain Treachery',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{}], text: 'two cards', count: 2 } }],
    steps: [{ kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Treachery' }, until: 'turn' }],
  }),
]);
