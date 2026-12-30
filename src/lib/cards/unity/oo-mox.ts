import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { rowAt, attributes } from '../../modifiers/builders';
import { isPersonnel, hasAffiliation, commanded } from '../../modifiers/words';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { beneathMission } from '../../effectSteps';

// (#2190) The end of the turn's clause is mandatory: the event goes beneath the player's mission titled Ferenginar, and
// with none it stays. The play requirement is not modelled.
export default defineCard('Oo-mox', [
  modifier(
    'Each of your [Fer] personnel is attributes +1.',
    ALWAYS,
    rowAt(
      'core',
      'any',
      attributes(({ view, target }) => (isPersonnel(target) && hasAffiliation(target, 'ferengi') && commanded(view, target) ? 1 : 0)),
    ),
  ),
  triggered(
    { turn: 'end' },
    triggerRow('At the end of your turn, place this event beneath your Ferenginar.', 'core', { kind: 'turnEnding' }, [
      beneathMission('Ferenginar'),
    ]),
  ),
]);
