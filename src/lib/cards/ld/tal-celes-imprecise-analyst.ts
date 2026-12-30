import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { plusTwoPerPlanet } from '../../costModels/titles/missionCount';

export default defineCard('Tal Celes Imprecise Analyst', [
  costAction(
    'When you play this personnel, she is cost +2 for each planet mission you command.',
    plusTwoPerPlanet('Tal Celes Imprecise Analyst', 'Tal Celes'),
  ),
  // (#2973) "Commander: <ship>" sets up "a corresponding relationship between the personnel and ship" (Glossary ›
  // Commander, p. 16). Present and aboard his or her ship: a partner of her attempting group aboard the ship it is the
  // Commander of, which makes her group that ship's crew ("If a card is aboard a ship, it is present with any other
  // personnel and equipment aboard the same ship", Other Important Rules › Present, p. 13). A stopped Commander is
  // not present: the bot settles the gain again before each dilemma.
  selfGain(
    'While this personnel is facing a dilemma, if your corresponding Commander is present and aboard his or her ship, this personnel is attributes +2.',
    {
      span: 'facingDilemma',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      partner: { anyOf: [{ commandsItsShip: true }], count: 1 },
    },
  ),
]);
