import { draw } from '../../effectSteps';
import { when } from '../../modifiers/builders';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

// (#2643) "When a mission attempt … ends": its fail (5.c) or its completion (5.a, Glossary › attempting missions, p. 16),
// one row each, with one clause. "Began with six or more personnel": the unstopped personnel attempting as it began
// (1.b), which the end's event carries (`began`); one who joined later does not count, as New Life reads it. An end
// with no count (an entry from before, or a completion outside an attempt) gives no offer. An interrupt of the hand,
// played into the resolving zone by its use. "Each player": only the player's half (#2443); the bot never attempts.
// The discard from hand is the use's cost.
export default defineCard(
  'Data Laughing',
  (['attempt.failed', 'mission.completed'] as const).map((when) =>
    triggered(
      { when },
      triggerRow(
        'When a mission attempt that began with six or more personnel ends, each player may discard a card from hand to draw three cards.',
        'hand',
        { kind: when === 'attempt.failed' ? 'attemptFailed' : 'missionCompleted', where: (event) => (event.began ?? 0) >= 6 },
        [draw(3)],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
  ),
);
