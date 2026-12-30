import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { wonInvolvingThis } from '../../triggers/titles/combat';

export default defineCard('Kerla Military Advisor', [
  // (#3062) A "may" whose use cost places him on the bottom of the draw deck, as Malcolm Reed Weapons Expert's order
  // does (#2841); then the top of the table's dilemma pile, the bot's (#2361) as Ja'chuq's, beneath the
  // non-headquarters mission the player picks. "The player with the higher total is the winner." (Other Important
  // Rules › Combat and Engagements, p. 14.) "A dilemma being placed beneath a mission for any reason is being overcome"
  // (Glossary › dilemmas, p. 17).
  triggered(
    { when: 'engagement.result' },
    triggerRow(
      "When you win an engagement involving this personnel, you may place him on the bottom of his owner's deck to choose one of your non-headquarters missions. The player on your left places the top card of his or her dilemma pile beneath that mission.",
      'table',
      { kind: 'engagementResult', where: wonInvolvingThis },
      [
        {
          kind: 'place',
          of: { kind: 'dilemmaPileTop', count: 1 },
          to: { kind: 'beneathMission', atText: 'one of your non-headquarters missions', notHeadquarters: true },
        },
      ],
      { may: true, useCost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }] },
    ),
  ),
]);
