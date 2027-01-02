import { defineCard } from '../model';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { sourceFacesRevealed } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Reyga Young Scientist', [
  // (#3024) Donatra Honorable Commander's prevent of the whole revealed dilemma (#2978, `sourceFacesRevealed`), a "may"
  // (Glossary › actions › Response actions, p. 15). Its cost has two steps, paid in order: his stop, then a remove from
  // the game of two of the player's own cards with the keyword Rule beneath the player's Ferenginar, the player's pick,
  // never an overcome dilemma of the bot's. With fewer than two such cards, or when he is stopped, he is not offered.
  preventRevealed(
    'While this personnel is facing a dilemma that has a cost of 1 or more and does not require a skill, you may stop him and remove two Rule cards from beneath your {Ferenginar} from the game to prevent and overcome that dilemma.',
    'self',
    sourceFacesRevealed(1),
    {
      may: true,
      useCost: [
        { kind: 'stop', of: { kind: 'thisCard' } },
        {
          kind: 'remove',
          of: { kind: 'beneathMission', title: 'Ferenginar', test: [{ keywords: ['rule'] }], text: 'two Rule cards', count: 2 },
        },
      ],
    },
  ),
]);
