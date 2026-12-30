import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ON_PLACE } from '../modifierAbilities';
import { printedHeadquartersRule } from '../placeAbilities';

export default defineCard('Ferenginar Financial Hub', [
  printedHeadquartersRule('You may play [Fer] cards, [NA] cards, and equipment at this mission.'),
  // (#2863) Two rules of the cards beneath this mission, read by `beneathRulesOf`:
  // - a card that enters the pile goes face down (`entryFace` of `tableReducer.ts`), which the pile's card list marks; a
  //   flip there still turns it;
  // - every pick of a mission to place a dilemma beneath leaves this one out (`placeBeneathMissionsOf`). An attempt
  //   never puts its overcome dilemmas here: "Headquarters missions cannot be attempted." (Execute Orders › Order –
  //   Attempt a Mission, p. 11).
  // The table counts no card beneath any mission in play (`inPlay` of `tableView.ts`), so the last sentence holds with
  // no rule of its own.
  modifier(
    'When you place a card beneath this mission, place it face down. Dilemmas cannot be placed beneath this mission. Cards beneath this mission are not in play.',
    ON_PLACE,
    rowAt('mission', 'self', { beneath: { faceDown: true, noDilemmas: true } }),
  ),
]);
