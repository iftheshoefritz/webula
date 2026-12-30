import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { hasAffiliation, hasWord } from '../../modifiers/words';
import { ships } from '../../tableView';

export default defineCard('Future Enterprise Displaced Starship', [
  // A prevent of the table (#2868, part 5b-1 of #2764), the ship's own, offered on a dilemma's pending kill or stop of
  // an unstopped non-Human [SF] personnel of the player's at the ship's mission, in an away team or a crew there, for
  // that one personnel (`preventsOne`). "Your" personnel: the table's personnel are the player's. A stopped ship's
  // text is not used: "You cannot use the game text … of any of your personnel or ships that are stopped" (Glossary ›
  // stopped, p. 20). It has no cost; the use removes him from the game in its place (`instead: 'remove'`), the card's
  // removal and not the dilemma's: "Only the word "prevent" will prevent a dilemma effect from occurring in the first
  // place" (Glossary › instead, p. 17).
  preventAboutTo(
    'When your non-Human [SF] personnel at this mission is about to be killed or stopped by a dilemma, you may remove that personnel from the game instead.',
    'table',
    ['stop', 'kill'],
    (event, { view, source }) => {
      const ship = ships(view).find((s) => s.id === source?.id && !s.stopped);
      return (
        !!ship &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.missionIndex === ship.missionIndex && hasAffiliation(p, 'starfleet') && !hasWord(p.row?.species, 'human');
        })
      );
    },
    [],
    { preventsOne: true, instead: 'remove' },
  ),
]);
