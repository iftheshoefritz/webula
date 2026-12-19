import { cardTitleOf } from '../../cardTitle';
import { CostMission } from '../model';
import { commands } from '../../tableView';
import { CostRowSpec, own, ownWhen } from '../rows';
import { both, commandedPersonnel, species, Test } from './commanded';

// The helpers of the cost models of the personnel that cost less while the player commands a named group (#1701): two [Pa] Klingons,
// each both a Klingon by species and of the [Pa] icon, or a personnel of a named card title, any card of that
// title, as Khan Noonien Singh. The facts are the table before the move, so the card being played never counts
// itself. Two Khan personnel (#1737) cost less only when played to a named mission, Ceti Alpha V. The callers pass
// the titles from their clause's `{…}` references.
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

/** "if you command {Khan Noonien Singh}": a personnel of the card title `title`, as the clause writes it. */
export const commandsTitled = (title: string) => commands(commandedPersonnel({ where: titledPersonnel(title.toLowerCase()) }), title);

/** "When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2." */
export const commandingTitled = (title: string, off: number) => ownWhen(commandsTitled(title), off);

/** Whether a mission is of the card title `title`, any version and any subtitle, in any case. */
const isMissionTitled = (m: CostMission, title: string): boolean =>
  (m.cardTitle ?? cardTitleOf(m.name).toLowerCase()) === title.toLowerCase();

/**
 * "While you command {Khan Noonien Singh}, you may play this personnel at <cost> to/at {Ceti Alpha V}."
 * Applied outright when the play lands at a slot of the mission `mission`, its away team or a ship's crew there.
 * `cost` gives the new cost from the printed one.
 */
export const commandingTitledAt = (commanded: string, mission: string, cost: (printed: number) => number): CostRowSpec =>
  own(
    ({ play, facts, because }) => {
      const slot = play.missionIndex === undefined ? undefined : facts.missions?.[play.missionIndex];
      return slot && isMissionTitled(slot, mission) ? { cost: cost(play.printed), reason: `${because}, at ${mission}` } : null;
    },
    { condition: commandsTitled(commanded) },
  );
