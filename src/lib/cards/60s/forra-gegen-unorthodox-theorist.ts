import { commands } from '../../tableView';
import { preventAboutTo } from '../../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Forra Gegen Unorthodox Theorist', [
  // "This personnel" (#3273): a prevent of his own pending kill by a dilemma at a [DQ] mission, the event's, offered
  // only while the player commands a headquarters mission of the card title Earth, once each turn. "Make him lose all
  // his skills (except Honor) until the end of the turn" is the cost, as it precedes "to": "Such costs will always
  // precede the word "to"" (Play and Draw Cards › Paying Costs, p. 8). Honor keeps every level: "Whenever "all skills"
  // are … subtracted from a card, all levels of those skills are … subtracted" (Glossary › skills, p. 19). With no skill
  // but Honor left he cannot pay it, as it would change nothing. The only "about to be killed" the table emits is a
  // dilemma's pending action (`aboutToEventOf`), so a kill by a card's action or by combat is not heard.
  preventAboutTo(
    'When this personnel is about to be killed at a [DQ] mission, if you command [HQ] {Earth}, you may make him lose all his skills (except Honor) until the end of the turn to prevent that. You may do this only once each turn.',
    'self',
    ['kill'],
    (event, { view }) => view.missions[event.missionIndex]?.quadrant === 'd',
    [{ kind: 'lose', allSkills: true, except: ['Honor'] }],
    {
      self: true,
      condition: commands({ of: 'missions', titled: 'Earth', headquarters: true }, '{[HQ] Earth}'),
      limit: ONCE_EACH_TURN,
    },
  ),
]);
