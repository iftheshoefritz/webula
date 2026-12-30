import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { triggerRow } from '../../triggers/model';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggered } from '../actionAbilities';

export default defineCard('Sybok Fanatical Missionary', [
  // (#2961, part 8c-2 of #2767) A response of the table while the faced dilemma's Resolve is about to return it to the
  // dilemma pile (`aboutToReturn`) and he faces it, unstopped: "Each of your personnel involved in a mission attempt
  // is "facing" a dilemma" (Glossary › dilemmas, p. 17), and "You cannot use the game text … of any of your personnel
  // … that are stopped" (Glossary › stopped, p. 20). The event holds only in a bot game, where the dilemma is the
  // bot's (#2242). The removal replaces the return, as Ambitious Intellect's does, so the dilemma's Resolve ends there.
  // Glossary › remove from the game (p. 19): "do not place it in any discard pile. Instead, separate it from all other
  // cards in the game."
  triggered(
    { when: 'dilemma.aboutToReturn' },
    triggerRow(
      "When a dilemma that this personnel is facing is about to be returned to its owner's dilemma pile, you may remove that dilemma from the game. You may do this only once each turn.",
      'table',
      {
        kind: 'aboutToReturn',
        where: (event, { view, source }) => !!unstoppedPersonnel(view, source?.id) && event.personnel.some((c) => c.id === source?.id),
      },
      [{ kind: 'removeFromGame', of: { kind: 'eventDilemma' } }],
      { may: true, limit: ONCE_EACH_TURN },
    ),
  ),
]);
