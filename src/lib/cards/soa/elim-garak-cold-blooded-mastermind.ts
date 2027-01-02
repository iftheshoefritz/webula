import { shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { wonInvolving } from '../../triggers/events/combat';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Elim Garak Cold-Blooded Mastermind', [
  // (#3069) Mandatory: "optional response actions use the word 'may'. Mandatory response actions do not." (Glossary ›
  // actions › Response actions, p. 15). The kill of two personnel present with him, in his away team or crew, is the
  // use's cost, so with fewer than two the row is not offered; he is [Car] himself, so never one of them. The shuffle
  // of him into the deck is written as the first effect: he is in play, so it is always done, and the pick of the mission
  // follows it. The loser's dilemma pile is the table's, the bot's (#2361). "A dilemma being placed beneath a mission
  // for any reason is being overcome" (Glossary › dilemmas, p. 17).
  triggered(
    { when: 'engagement.result' },
    triggerRow(
      "When you win an engagement involving your [Cmd] personnel, kill two of your non-[Car] personnel present and shuffle this personnel into his owner's deck to place the top two dilemmas of the loser's dilemma pile beneath your non-headquarters mission.",
      'table',
      { kind: 'engagementResult', where: wonInvolving({ count: 1, test: [{ types: ['personnel'], icons: ['[cmd]'] }] }) },
      [
        { kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'this personnel' }, to: { kind: 'drawDeck' } },
        shuffle(),
        {
          kind: 'place',
          of: { kind: 'dilemmaPileTop', count: 2 },
          to: { kind: 'beneathMission', atText: 'your non-headquarters mission', notHeadquarters: true },
        },
      ],
      {
        useCost: [
          {
            kind: 'kill',
            of: {
              kind: 'yourPersonnel',
              test: [{ types: ['personnel'], notAffiliations: ['cardassian'] }],
              text: 'two of your non-[Car] personnel present',
              present: true,
              count: 2,
            },
          },
        ],
      },
    ),
  ),
]);
