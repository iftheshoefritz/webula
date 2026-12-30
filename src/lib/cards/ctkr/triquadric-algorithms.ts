import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { usedInAttempt } from '../actionAbilities';
import { commands } from '../../tableView';
import { toPlay } from '../../modifiers/builders';
import { cardTitleOf } from '../../cardTitle';

// "To play this interrupt, you must command {U.S.S. Equinox}." (#2618) A ship of that card title, any printing.
const COMMANDS_EQUINOX = commands(
  { of: 'ships', where: (s) => (s.cardTitle ?? cardTitleOf(s.title).toLowerCase()) === 'u.s.s. equinox' },
  '{U.S.S. Equinox}',
  {
    text: 'you must command {U.S.S. Equinox}',
  },
);

export default defineCard('Triquadric Algorithms', [
  modifier('To play this interrupt, you must command {U.S.S. Equinox}.', PLAYED, toPlay(COMMANDS_EQUINOX)),
  // An interrupt of the hand (#2618), a "While" one, offered at the moments of the facing while the play requirement
  // holds (`condition`). "Your personnel present with three [Voy] Treachery personnel" counts the unstopped personnel
  // of the group other than one facing the dilemma (`targetPresentWith`), as Interspatial Fissures does (#2598); the
  // use names no personnel. The cost discards any other card of the hand. The examine shows the bottom card of the
  // dilemma stack to the player alone, while it is a face-down card other than the faced one; the log never names it
  // (Glossary › examine, p. 17: "that card is shown only to that player").
  usedInAttempt({
    text: "While your personnel present with three [Voy] Treachery personnel is facing a dilemma, you may discard a card from hand to examine the bottom dilemma in your opponent's dilemma stack.",
    label: 'Examine the bottom dilemma',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'] }],
    targetPresentWith: [{ count: 3, test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }] }],
    condition: COMMANDS_EQUINOX,
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [{ kind: 'examine', of: { kind: 'dilemmaStack', bottom: true } }],
  }),
]);
