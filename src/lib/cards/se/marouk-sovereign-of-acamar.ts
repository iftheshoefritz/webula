import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Marouk Sovereign of Acamar', [
  // (#2837) "He" is the Gatherer: each Gatherer of the card data has the keyword Thief, and Marouk, who prints none, is
  // no Gatherer. So she gives each Gatherer at her mission, in the away team or aboard a ship there, Geology, and takes
  // Thief from him, while she is unstopped.
  modifier(
    'While a Gatherer is at this mission, he gains Geology and loses Thief.',
    WHILE,
    rowAt('commanded', 'atMission', {
      skills: { gain: ['Geology'], who: { keyword: 'gatherer' } },
      keywords: { who: { keyword: 'gatherer' }, lose: ['thief'] },
    }),
  ),
]);
