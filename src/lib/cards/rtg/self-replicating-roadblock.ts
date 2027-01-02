import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { triggered } from '../actionAbilities';
import { nameCard } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { namedHere } from '../../triggers/events/dilemmaRevealed';

// "Plays on your non-headquarters mission (limit one per mission). When you play this event, name a dilemma or an
// event. The named event cannot be played on this mission. When the named dilemma is revealed here, return it to its
// owner's dilemma pile." (#1789)
// - The charged play onto a mission card asks for the name (the play's `nameCard` step), kept on the card as its
//   `named`; a tap on its badge in the mission's card list panel renames it. A free move asks for nothing.
// - In a bot game, the bot's Resolve of a revealed dilemma with that title at the attempted mission returns it to the
//   bottom of the dilemma pile, face up, with no effect, and the bot's search plays it that way.
// - Not enforced: "non-headquarters", "limit one per mission" and "The named event cannot be played on this mission".
export default defineCard('Self-Replicating Roadblock', [
  whenPlayed('When you play this event, name a dilemma or an event. The named event cannot be played on this mission.', {
    text: 'Name a dilemma or an event.',
    steps: [nameCard({ kind: 'cardTitle', types: ['dilemma', 'event'] })],
  }),
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      "When the named dilemma is revealed here, return it to its owner's dilemma pile.",
      'missionCard',
      { kind: 'dilemmaRevealed', where: namedHere },
      [{ kind: 'returnRevealedDilemma' }],
    ),
  ),
]);
