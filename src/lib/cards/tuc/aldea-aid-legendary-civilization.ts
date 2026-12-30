import { missionAbility, COMPLETED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Aldea Aid Legendary Civilization', [
  // The opponents' half of the text is not checked: a solo table has no opponent's personnel.
  missionAbility(
    'Aldea',
    "When you complete this mission, place up to 12 total cost of your personnel involved beneath their owners' decks.",
    COMPLETED,
    { trigger: 'onComplete', completion: { kind: 'toDeckBottom', cap: 12 } },
  ),
]);
