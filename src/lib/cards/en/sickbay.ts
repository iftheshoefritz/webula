import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { destroyThis } from '../../effectSteps';

// "At the end of your turn" (#2190), mandatory: the event destroys itself. Not modelled: its play requirement, and
// the prevent "When your personnel is about to be killed by a dilemma, if you command a ship at the same mission,
// place that personnel on top of his or her owner's deck instead."
export default defineCard('Sickbay', [
  triggered({ turn: 'end' }, triggerRow('At the end of your turn, destroy this event.', 'core', { kind: 'turnEnding' }, [destroyThis()])),
]);
