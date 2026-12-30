import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Frantic Probe', [
  // Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . . drawn dilemmas" triggers process." (#2657), as
  // Second Breakfast: a solo game's whole draw, never a bot's. An interrupt, an optional response from the hand
  // (Glossary › actions › Response actions, p. 15). "one or more": at least one of the drawn dilemmas and no bound but
  // their number, so the row stands only while one was drawn; the extra dilemma is a counted draw of the choice.
  // Its Order, "If the opponent on your left commands a completed mission, …", reads an opponent's missions: #2442.
  triggered(
    { when: 'attempt.drawnDilemmas' },
    triggerRow(
      'When you have drawn dilemmas, you may remove one or more of those dilemmas from the game to draw an additional dilemma.',
      'hand',
      { kind: 'dilemmasDrawn', where: (event) => event.bot !== true && (event.dilemmas?.length ?? 0) > 0 },
      [
        { kind: 'removeFromGame', of: { kind: 'pickedFromSource', source: { kind: 'drawnDilemmas' }, upTo: Infinity, atLeast: 1 } },
        { kind: 'draw', count: { kind: 'fixed', count: 1 }, from: 'dilemmaPile' },
      ],
      { may: true },
    ),
  ),
]);
