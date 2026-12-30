import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Machinations', [
  // "Plays in your core." Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . . drawn dilemmas" triggers
  // process." (#2657), in a solo game only, where the player draws the dilemmas; in a bot game they are the bot's. "You
  // may use game text that works when you have "drawn dilemmas" even if you drew 0 dilemmas or 1 dilemma."
  // (Glossary › dilemmas, p. 17), so the row stands with none drawn, and then only a dilemma of cost 0 qualifies.
  // "remove this event … to": its removal is the cost (Glossary › actions › Costs, p. 15); the drawn dilemmas leave
  // with no pick, and the search reads how many did (#2664). The dilemma placed on the stack does not count against the
  // spend, and nothing holds it at the front if the player reorders the stack. The window stays open after it.
  triggered(
    { when: 'attempt.drawnDilemmas' },
    triggerRow(
      'When you have drawn dilemmas, you may remove this event and those dilemmas from the game to search your dilemma pile and choose a dilemma that costs no more than the number of dilemmas you removed. Shuffle and replace your dilemma pile face down. Place the chosen dilemma on the top of your dilemma stack.',
      'core',
      { kind: 'dilemmasDrawn', where: (event) => event.bot !== true },
      [
        {
          kind: 'removeFromGame',
          of: { kind: 'eachFromSource', source: { kind: 'drawnDilemmas' }, test: [{ types: ['dilemma'] }], testText: 'dilemma' },
        },
        { kind: 'searchDilemmaPile', costAtMost: 'removedDilemmas', to: 'dilemmaStackTop' },
      ],
      { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
