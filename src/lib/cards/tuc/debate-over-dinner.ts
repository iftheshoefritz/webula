import { modifier } from '../modifierAbilities';
import { rowAt } from '../../modifiers/builders';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';
import { REVEALED } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Debate Over Dinner', [
  // "Plays on a mission with no dilemmas beneath it (limit one per mission)."
  // (#2485) -1 to the Consume count of a dilemma revealed at the mission it is placed on, read by the bot's Resolve
  // (`consumeOf` of `attempt.ts`), which floors the count at 0. Rulebook v4, Glossary › Consume (p. 17): "X is
  // determined by the number of cards actually placed underneath the mission by this text."
  modifier(
    'When a Consume dilemma is revealed at this mission, place one less dilemma under this mission than that Consume dilemma indicates.',
    REVEALED,
    rowAt('missionCard', 'any', { consume: -1 }),
  ),
  scoreOnCompletion(
    'When a player completes this mission, he or she may score 5 points.',
    'missionCard',
    { where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
    5,
    { may: true },
  ),
]);
