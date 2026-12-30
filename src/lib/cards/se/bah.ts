import { beginEngagement } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// BaH! (#2650): the verb begin combat as an engagement between ships (Other Important Rules › Engagements, p. 14). The
// player picks a staffed [Kli] ship at a mission that is not a headquarters mission; "That ship is Weapons +1" holds
// from the begin until the end, and the total is the Weapons of the ships involved against the opponent's Shields,
// which the player enters. Every involved ship and personnel is then stopped.
export default defineCard('BaH!', [
  // "Plays in your core."
  ordered({
    text: 'Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      beginEngagement('[Kli] ship', [{ types: ['ship'], affiliations: ['klingon'] }], [{ kind: 'score', points: 10 }], { weapons: 1 }),
    ],
  }),
]);
