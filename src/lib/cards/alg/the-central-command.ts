import { defineCard } from '../model';
import { preventAboutTo } from '../../triggers/titles/aboutTo';
import { hasAffiliation, hasSkill } from '../../modifiers/words';
import { personnel } from '../../tableView';

export default defineCard('The Central Command', [
  // An interrupt (#2083), offered from the hand on a dilemma's pending stop of one or more [Car] personnel with Officer
  // or Treachery. The player chooses up to three of those (`preventsUpTo`); the rest of the action's personnel are
  // stopped. The top three cards are paid in full or not at all, so it is not offered with fewer in the draw deck. The
  // use removes it from the game: "do not place it in any discard pile" (Glossary › remove from the game, p. 19). "All
  // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15) The clause quotes the
  // card data as it is, "thosepersonnel" too.
  preventAboutTo(
    'When any number of your [Car] Officer and/or [Car] Treachery personnel are about to be stopped by a dilemma, discard the top three cards of your deck to prevent up to three of thosepersonnel from being stopped. Remove this interrupt from the game.',
    'hand',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = personnel(view, { unstopped: true }).find((v) => v.id === c.id);
        return !!p && hasAffiliation(p, 'cardassian') && (hasSkill(p, 'officer') || hasSkill(p, 'treachery'));
      }),
    [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
    { preventsUpTo: 3, removeFromGame: true },
  ),
]);
