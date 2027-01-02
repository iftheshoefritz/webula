import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { takesAllFacing } from '../../triggers/events/dilemmaFacing';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard("Bridge Officer's Test", [
  // An interrupt (#2397, batch 1 of #2361), offered from the hand on a dilemma's pending stop that takes every
  // unstopped personnel facing it (`takesAllFacing`), one of whom has 2 Leadership or more (printed). "The opponent on
  // your left" of the solo table is the bot, which chooses at random as its dilemmas select (Glossary › selections,
  // p. 19): the cost kills one of the unstopped attempting personnel at random, which the page rolls before the
  // dispatch (`withShuffleOrders`), as Empok Nor's kill (`randomAboutToFace`). The use then prevents the whole dilemma
  // (`instead: 'overcome'`): the Resolve overcomes it with no further effect and puts it beneath the mission. "Prevent"
  // response actions "can be taken before or after any action of the dilemma"; "All interrupt response actions are
  // optional." (Glossary › actions › Response actions, p. 15) A game by hand has no pending dilemma action, so no offer.
  preventAboutTo(
    'When your personnel with 2 Leadership is facing a dilemma and that dilemma is about to stop all of your personnel, the opponent on your left chooses a personnel present. Kill that personnel to prevent and overcome that dilemma.',
    'hand',
    ['stop'],
    (event, { view }) =>
      takesAllFacing(event, view) && event.cards.some((c) => (unstoppedPersonnel(view, c.id)?.skills[SKILL_INDEX.leadership] ?? 0) >= 2),
    [{ kind: 'kill', of: { kind: 'randomAboutToFace' } }],
    { instead: 'overcome' },
  ),
]);
