import { addToCombatTotal } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { inCombatInvolving } from '../../triggers/titles/combat';
import { triggered } from '../actionAbilities';

// I.K.S. Lukara (#3067): a "may" row of the ship on the table, on the span `inCombat`, as Vision of Violence's, while a
// combat a card's text began involves a [Kli] personnel of the player's at the mission whose ship row holds this ship
// (Other Important Rules › Combat, pp. 13–14). The use adds this ship's Weapons as the table reads them to the total of
// that combat, once each combat (`inCombatTriggersOf`). An engagement is not a combat: "Total the Weapons of all your
// ships involved" (p. 14) counts the ship there already.
export default defineCard('I.K.S. Lukara', [
  triggered(
    { while: 'personnelInCombat', during: 'inCombat' },
    triggerRow(
      "While your [Kli] personnel at this mission is in combat, you may add this ship's Weapons to your total Strength.",
      'table',
      {
        kind: 'inCombat',
        where: (event, context) =>
          (context.view.missions[event.missionIndex]?.ships ?? []).some((s) => s.id === context.source?.id) &&
          inCombatInvolving([{ types: ['personnel'], affiliations: ['klingon'] }])(event, context),
      },
      [addToCombatTotal('strength', { own: 'weapons' }, "add this ship's Weapons to your total Strength")],
      { may: true },
    ),
  ),
]);
