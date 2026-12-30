import { nameCard } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';

// "At the end of each of your turns" (#2190), mandatory: the name is kept on the event (`named`), and a second end of
// the turn replaces it. "When an opponent plays that card, score 10 points." does nothing here: the solo table has no
// opponent who plays a card, and the bot plays none. The play requirement is not modelled.
export default defineCard('Sensing a Trap', [
  triggered(
    { turn: 'end' },
    triggerRow('At the end of each of your turns, name a card.', 'core', { kind: 'turnEnding' }, [nameCard({ kind: 'cardTitle' })]),
  ),
]);
