import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { chooseOne, download, shuffle } from '../../effectSteps';

export default defineCard('The Doctor Emergency Command Hologram', [
  // (#2849) Not a "may": the player picks one option. The Damage card is on a ship the player picks among their ships,
  // and goes to its owner's discard pile, a dilemma to the bottom of the dilemma pile (Other Important Rules › Damage,
  // p. 14). With no Damage card the option has no effect (Glossary › actions › Effects, p. 15).
  whenPlayed('When you play this personnel, choose one - remove a Damage card from one of your ships, or download a Maneuver.', {
    steps: [
      chooseOne(
        {
          text: 'remove a Damage card from one of your ships',
          steps: [{ kind: 'removeDamage', ship: { kind: 'yourShip', text: 'one of your ships' } }],
        },
        { text: 'download a Maneuver', steps: [download(1, 'a Maneuver card', [{ keywords: ['maneuver'] }]), shuffle()] },
      ),
    ],
    text: 'Choose one: remove a Damage card from one of your ships, or download a Maneuver.',
  }),
]);
