import { defineCard } from '../model';
import { playedAboardShip } from '../../tableView';
import { chooseOne, removeDamage, download, shuffle } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Leonardo da Vinci Renaissance Man', [
  // (#2878) The condition reads where he was played: in the crew of a ship, not at a mission or a headquarters. "You may
  // choose one" is a "may" choice, whose Skip runs no option. "That ship" is the ship he is aboard (`removeDamage` of a
  // play reads the played card's ship); its Damage card goes to its owner's discard pile, a dilemma to the bottom of the
  // dilemma pile (Other Important Rules › Damage, p. 14). With no Damage card the option has no effect (Glossary ›
  // actions › Effects, p. 15). The download goes into the hand (Play and Draw Cards › Important Game Terms, p. 9).
  whenPlayed(
    'When you play this personnel aboard your ship, you may choose one: remove a Damage card from that ship; or download a non-Hand Weapon equipment.',
    {
      steps: [
        {
          ...chooseOne(
            { text: 'remove a Damage card from that ship', steps: [removeDamage()] },
            {
              text: 'download a non-Hand Weapon equipment',
              steps: [download(1, 'a non-Hand Weapon equipment', [{ types: ['equipment'], notKeywords: ['hand weapon'] }]), shuffle()],
            },
          ),
          may: true,
        },
      ],
      condition: { kind: 'table', ...playedAboardShip() },
      text: 'You may choose one: remove a Damage card from that ship; or download a non-Hand Weapon equipment.',
    },
  ),
]);
