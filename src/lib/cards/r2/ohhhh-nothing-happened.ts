import { defineCard } from '../model';
import { takeNamedDilemmas } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// "Plays in your core." (#2513, part 2 of #2508; the VP row shares the definition) A play of another card with the
// keyword Temporal, "When you play" (Glossary › playing a card, steps 8–9, p. 18), the played event's keywords; the
// event's own play does not trigger it. The destroy is the use's cost: "to" separates a cost from its effect (Glossary ›
// actions, p. 15). The name is by card title only (Glossary › naming cards, p. 18), and the first copy found in the
// bot's dilemma pile is removed from the game (Glossary › remove from the game, p. 19), then the pile is shuffled. In
// a bot game only (`dilemmaPileIsBot`): in a game by hand the table's dilemma pile is the player's own.
// An interrupt played by an order, a response (#2596) or an attempt ability (#2675) gives its `played` event too, in the
// resolving zone. `temporalInterruptPlayed.test.ts` plays the real Temporal interrupts (#2520).
export default defineCard('Ohhhh! Nothing Happened!', [
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When you play another Temporal card, you may destroy this event to name a dilemma. Choose an opponent to take a copy of that dilemma from his or her dilemma pile and remove it from the game. That opponent shuffles and replaces his or her dilemma pile face down.',
      'core',
      {
        kind: 'played',
        where: (event, context) =>
          context.view.dilemmaPileIsBot && event.card.id !== context.source?.id && !!event.traits?.keywords?.includes('temporal'),
      },
      [takeNamedDilemmas({ removeOne: true })],
      { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
