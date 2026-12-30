import { unstop } from '../../effectSteps';
import { defineCard } from '../model';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard("B'Etor Romulan Conspirator", [
  // (#2870, part 5b-3 of #2764) An optional response of the table to a dilemma's pending stop of herself (`self`, while
  // she is unstopped: "You cannot use the game text … of any of your personnel … that are stopped", Glossary › stopped,
  // p. 20), not a prevent: her own stop then happens. "Prevent" response actions "can be taken before or after any
  // action of the dilemma" (Glossary › actions › Response actions, p. 15). "Present" is her away team or crew (Other
  // Important Rules › Present, p. 13), read when the use is taken. "That personnel joins this mission attempt" needs no
  // step: the attempting personnel are the unstopped ones of that group (`attemptingCards`).
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When this personnel is about to be stopped by a dilemma, you may unstop a stopped [Rom] personnel present. That personnel joins this mission attempt.',
      'table',
      {
        kind: 'aboutTo',
        byDilemma: true,
        self: true,
        where: (event, { view, source }) => event.op === 'stop' && !!unstoppedPersonnel(view, source?.id),
      },
      [unstop(1, 'a stopped [Rom] personnel present', [{ types: ['personnel'], affiliations: ['romulan'] }], { present: true })],
      { may: true },
    ),
  ),
]);
