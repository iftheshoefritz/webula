import { toPlay, mustCommandPersonnel } from '../../modifiers/builders';
import { anyCondition, commands } from '../../tableView';
import { defineCard } from '../model';
import { nameCard, removeEventSubjectFromGame } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { completedInvolvingNamed } from '../../triggers/events/missionCompleted';
import { whenPlayed } from '../effectAbilities';
import { triggered } from '../actionAbilities';
import { modifier, PLAYED } from '../modifierAbilities';

export default defineCard('Singular Purpose', [
  // (#3276) Either count alone meets it; `commands` adds its selections together, so the two are apart.
  modifier(
    'To play this event, you must command three [Car] personnel or six Holograms.',
    PLAYED,
    toPlay(
      anyCondition(
        mustCommandPersonnel(3, '[Car]'),
        commands({ of: 'personnel', unstopped: true, species: 'hologram' }, 'Holograms', { min: 6, text: 'six Holograms' }),
      ),
    ),
  ),
  // The name is a card title only (Glossary › naming cards, p. 18), kept on the event (`CardInstance.named`).
  whenPlayed('When you play this event, name a personnel.', {
    text: 'Name a personnel.',
    steps: [nameCard({ kind: 'cardTitle', types: ['personnel'] })],
  }),
  // "When a player completes a mission involving that named personnel, destroy this event to remove that personnel from
  // the game." (#3276): mandatory, with no "may". The use fixes "that personnel" from the completion's involved cards
  // (`eventSubjects`, `preventableSubjectsOf`) before the destroy, which clears the name, is paid. Two involved copies of
  // the title: the player picks one, "that personnel". On the solo table "a player" is you; an opponent's completion and
  // an opponent's personnel wait for #1758.
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When a player completes a mission involving that named personnel, destroy this event to remove that personnel from the game.',
      'core',
      { kind: 'missionCompleted', where: completedInvolvingNamed },
      [removeEventSubjectFromGame()],
      { useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
