import { defineCard } from '../model';
import { printedHeadquartersRule, noOtherHeadquartersRule } from '../placeAbilities';

export default defineCard('Luna Orpheus Mining Facility', [
  printedHeadquartersRule('You may play [SF] ships, [SF] Dissident personnel, [Non] Human personnel, and equipment at this mission.'),
  noOtherHeadquartersRule('You cannot command another headquarters mission.'),
]);
