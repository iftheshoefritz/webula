import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Relative Dimensions', [
  // An interrupt of the hand (#2399), a "While" one. At a space mission the attempting group is the crew of the
  // attempting ship, "aboard your ship". The ship's Shields are read on the table at the use.
  usedInAttempt({
    text: "While your [SF] Engineer aboard your ship is facing a dilemma at a space mission, discard a card from hand to add that ship's Shields to his or her attributes until the end of the mission attempt.",
    label: "Add the ship's Shields",
    window: 'facingDilemma',
    source: 'hand',
    mission: { type: 's' },
    who: [{ affiliations: ['starfleet'], skills: ['engineer'] }],
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1), by: { shipAttribute: 'shields' }, until: 'attempt' }],
  }),
]);
