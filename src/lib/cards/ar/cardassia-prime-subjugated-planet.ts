import { defineCard } from '../model';
import { printedHeadquartersRule, noOtherHeadquartersRule } from '../placeAbilities';

export default defineCard('Cardassia Prime Subjugated Planet', [
  printedHeadquartersRule('You may play [Dom] cards and equipment at this mission.'),
  noOtherHeadquartersRule('You cannot command another headquarters mission.'),
]);
