import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Rinnak Pire', [
  // (#3091) Read by `rowAboard`, which names the ship he is aboard in his keywords, so each card that asks for the ship's
  // Commander finds him: the keyword establishes "a corresponding relationship between the personnel and ship" (Glossary ›
  // Commander, p. 16). A stopped one's text cannot be used (Glossary › stopped, p. 20), so he is none then.
  modifier(
    'This personnel is the corresponding Commander of your non-unique [Baj] ship that he is aboard.',
    WHILE,
    rowAt('self', 'self', { commandsShipAboard: { nonUnique: true, affiliation: 'bajoran' } }),
  ),
]);
