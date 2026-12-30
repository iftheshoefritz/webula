import { defineCard } from '../model';
import { printedHeadquartersRule, noOtherHeadquartersRule } from '../placeAbilities';

export default defineCard('Unicomplex Root of the Hive Mind', [
  printedHeadquartersRule('You may play [Bor] cards and equipment at this mission.'),
  noOtherHeadquartersRule('You cannot command another Headquarters mission.'),
]);
