import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { wonInvolving } from '../../triggers/titles/combat';
import { triggered } from '../actionAbilities';

// Ja'chuq (#2734): "When you win combat or an engagement involving your [Kli] Leadership personnel". "The player with
// the higher total is the winner. If the totals are tied, there is no winner." (Other Important Rules › Combat and
// Engagements, p. 14.) The personnel of an engagement are those aboard the involved ships (`engagementBegan`). One opener
// holds one timing event, so the clause is two abilities, as Call to Arms' is.
const JACHUQ =
  'When you win combat or an engagement involving your [Kli] Leadership personnel, choose one of your missions. The player to your left places the top card of his or her dilemma pile face up beneath that mission (that dilemma is overcome). Remove this interrupt from the game.';

const KLI_LEADERSHIP = wonInvolving({ count: 1, test: [{ types: ['personnel'], affiliations: ['klingon'], skills: ['leadership'] }] });

// "The player to your left's dilemma pile" is the table's, the bot's (#2361), as A British Tar's is. "Choose one of your
// missions": any, headquarters and completed included. "A dilemma being placed beneath a mission for any reason is being
// overcome" (Glossary › dilemmas, p. 17). An interrupt of the hand, removed from the game by its use, not destroyed.
const jachuq = (when: 'combat.result' | 'engagement.result') =>
  triggered(
    { when },
    triggerRow(
      JACHUQ,
      'hand',
      { kind: when === 'combat.result' ? 'combatResult' : 'engagementResult', where: KLI_LEADERSHIP },
      [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', atText: 'one of your missions' } }],
      { may: true, removeFromGame: true },
    ),
  );

export default defineCard("Ja'chuq", [jachuq('combat.result'), jachuq('engagement.result')]);
