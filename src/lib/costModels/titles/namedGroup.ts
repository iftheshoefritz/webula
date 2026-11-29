import { cardTitleOf } from '../../cardTitle';
import { CostMission } from '../model';
import { commands } from '../../tableView';
import { CostRowSpec, own, ownWhen } from '../rows';
import { both, commandedPersonnel, species, Test } from './commanded';

// The helpers of the cost models of the personnel that cost less while the player commands a named group (#1701): two [Pa] Klingons,
// each both a Klingon by species and of the [Pa] icon, or a Khan Noonien Singh, any card of that
// title, or a Kahless. The facts are the table before the move, so the card being played never counts
// itself. Two Khan personnel (#1737) cost less only when played to a Ceti Alpha V.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

const paKlingon: Test = both(species('klingon'), (p) => p.icons.includes('[pa]'));

/**
 * A personnel of the card title `title`, lowercased, any version and any subtitle: "When you name a card, you do so
 * by card title only, not subtitle." (Glossary › naming cards, p. 18). With no `cardTitle`, as in a test's hand-built
 * facts, the card title is the name less its version suffix.
 */
export const titledPersonnel =
  (title: string): Test =>
  (p) =>
    (p.cardTitle ?? cardTitleOf(p.name).toLowerCase()) === title;

export const twoPaKlingons = (off: number) => ownWhen(commands(commandedPersonnel({ where: paKlingon }), '[Pa] Klingons', { min: 2 }), off);
const khanTest = titledPersonnel('khan noonien singh');
const commandsKhan = commands(commandedPersonnel({ where: khanTest }), 'Khan Noonien Singh');
export const khan = ownWhen(commandsKhan, 2);

/** Whether a mission is of the card title {Ceti Alpha V}, any version and any subtitle, in any case. */
const isCetiAlphaV = (m: CostMission): boolean => (m.cardTitle ?? cardTitleOf(m.name).toLowerCase()) === 'ceti alpha v';

/**
 * "While you command {Khan Noonien Singh}, you may play this personnel at <cost> to/at {Ceti Alpha V}."
 * Applied outright when the play lands at a Ceti Alpha V slot, its away team or a ship's crew there.
 * `cost` gives the new cost from the printed one.
 */
export const khanAtCetiAlphaV = (cost: (printed: number) => number): CostRowSpec =>
  own(
    ({ play, facts, because }) => {
      const slot = play.missionIndex === undefined ? undefined : facts.missions?.[play.missionIndex];
      return slot && isCetiAlphaV(slot) ? { cost: cost(play.printed), reason: `${because}, at Ceti Alpha V` } : null;
    },
    { condition: commandsKhan }
  );
