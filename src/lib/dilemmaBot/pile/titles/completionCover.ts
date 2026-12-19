import { noEffect } from '../families';
import { D, dilemmaList } from '../define';

// The dilemmas placed on the mission that act on the cover of its completion (#2263): who uses which skills to meet
// its requirements (#2262). The completion runs at the table, where no `PlayState` exists, so neither uses a
// `PlacedHooks` slot for it: Hostile Takeover's stop is a definition row of `src/lib/cards/qp.ts` on `missionCompleted`
// whose source is the placed card, and Urgency's limit is the model's `oneSkillEach`, which the cover reads.

const { models, dilemma } = dilemmaList();

// "Unless you have a lower score than each of your opponents or choose to lose 5 points, place this dilemma on this
// mission." The bot does not know its own score (`playerAhead`), so the player's is never lower, and the bot assumes
// the player keeps the points. goesUnder: false, never beneath this mission: it lies on the mission until the
// completion's stop.
dilemma('Hostile Takeover', D, 0, 'no-effect', noEffect, {
  goesUnder: false,
  placement: 'placedOn',
  assumption: "your score is never lower than the bot's, and you keep your 5 points",
  gap: 'the choice to lose 5 points so that it is not placed',
});

// "Place this dilemma on this mission. Each personnel may use no more than one skill during each dilemma he or she
// faces. Each personnel may use no more than one skill to meet a mission's requirements." Placed before it is faced, so
// the limit holds from the next dilemma of the stack and at the mission's check (`PlayState.oneSkillEach`).
// goesUnder: false, never beneath this mission: it returns to the dilemma pile at the end of the turn.
dilemma('Urgency', D, 0, 'no-effect', noEffect, {
  goesUnder: false,
  placement: 'placedOn',
  oneSkillEach: true,
  gap: 'it returns to the dilemma pile at the end of the turn (#2092)',
});

export const COMPLETION_COVER_MODELS = models;
