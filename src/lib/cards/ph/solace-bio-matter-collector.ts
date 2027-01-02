import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { wonAtThisMission } from '../../triggers/events/combat';

export default defineCard('Solace Bio-Matter Collector', [
  // (#3061) A ship in play, at the result of a combat or an engagement at the mission of its ship row, involved or not:
  // "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other Important Rules
  // › Combat and Engagements, p. 14.) One opener holds one timing event, so the clause is two abilities, as Ja'chuq's
  // is. Only the player begins combat on the solo table (#2242), so the player's win is the one modelled. The dilemma
  // the player picks beneath this mission goes face up to the bottom of the dilemma pile, the table's one pile: "Any
  // dilemma is returned face up to the bottom of its owner's dilemma pile" (Other Important Rules › Damage, p. 14).
  ...(['combat', 'engagement'] as const).map((what) =>
    triggered(
      { when: `${what}.result` },
      triggerRow(
        "When you win combat or an engagement at this mission, you may return a dilemma beneath this mission to its owner's dilemma pile.",
        'table',
        { kind: `${what}Result`, where: wonAtThisMission },
        [
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'beneathYourMissions', here: true },
              upTo: 1,
              exactly: true,
              test: [{ types: ['dilemma'] }],
              testText: 'a dilemma',
            },
            to: { kind: 'dilemmaPileBottom' },
          },
        ],
        { may: true },
      ),
    ),
  ),
]);
