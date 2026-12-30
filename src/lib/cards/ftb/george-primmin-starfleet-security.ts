import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('George Primmin Starfleet Security', [
  // A mandatory response of the table (#2869, part 5b-2 of #2764), not a prevent, on a dilemma's pending stop of
  // himself (`self`, while he is unstopped): "Some response actions are mandatory. These are written without the word
  // "may"" (Glossary › actions › Response actions, p. 15). The use names one unique unstopped personnel present with
  // him, himself too (`presentSubject`), and marks that one on `turnTimed`, which the next turn clears: the dilemma bot
  // then ignores a stop or a kill of that personnel by this dilemma and by the later ones of the turn, the pending stop
  // of himself too when he names himself: "When a card is selected to perform an action and that card cannot perform
  // that action, that action is ignored" (2. Execute Orders › Facing Dilemmas, p. 11).
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When this personnel is about to be stopped by a dilemma, name a unique personnel present. That personnel cannot be killed or stopped by dilemmas until the end of turn.',
      'table',
      {
        kind: 'aboutTo',
        byDilemma: true,
        self: true,
        where: (event, { view, source }) => event.op === 'stop' && !!unstoppedPersonnel(view, source?.id),
      },
      [{ kind: 'forbid', verb: 'stop', kill: true, of: { kind: 'presentSubject', unique: true }, by: 'dilemmas', until: 'turn' }],
    ),
  ),
]);
