import { CostChange } from '../../modifiers/model';
import { CommandedTraits, CostFacts, CostMission, CostPlay, CostShip } from '../model';

// The helpers of the cost models of the cards whose cost depends on where they are played (#1702): at this mission, aboard a ship. The
// play names the mission slot it lands in and the ship whose crew it boards; the facts are the table
// before the move, so the card being played never counts itself.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/** The mission slot the card lands in, or undefined for a play to no slot. */
const slotOf = (play: CostPlay, facts: CostFacts): CostMission | undefined =>
  play.missionIndex === undefined ? undefined : facts.missions?.[play.missionIndex];

/** The personnel at the mission the card lands in: its away team and every crew there. */
export const atThisMission = (play: CostPlay, facts: CostFacts): CommandedTraits[] => slotOf(play, facts)?.personnel ?? [];

/** The ship whose crew the card boards, or undefined. */
export const shipOf = (play: CostPlay, facts: CostFacts): CostShip | undefined =>
  play.shipId === undefined ? undefined : slotOf(play, facts)?.ships?.find((s) => s.id === play.shipId);

const words = (field: string): string[] => field.split(/[^a-z]+/).filter(Boolean);

/** "Cost −1 for each <what> at this mission." */
export const forEachHere =
  (test: (p: CommandedTraits) => boolean, what: (n: number) => string): CostChange =>
  ({ play, facts }) => {
    const n = atThisMission(play, facts).filter(test).length;
    return n > 0 ? { cost: play.printed - n, reason: `${what(n)} at this mission` } : null;
  };

/** "May play aboard your [Kli] ship at a non-[AQ] mission at cost −1." Applied outright. */
export const aboardKlingonOutsideAlpha: CostChange = ({ play, facts }) => {
  const ship = shipOf(play, facts);
  const quadrant = slotOf(play, facts)?.quadrant ?? '';
  return ship && words(ship.affiliation).includes('klingon') && quadrant !== '' && quadrant !== 'a'
    ? { cost: play.printed - 1, reason: 'aboard a [Kli] ship outside the Alpha Quadrant' }
    : null;
};

/** Whether a ship is a `{title}`, "{U.S.S. Voyager}": its title less its subtitle is `title`, in any case. */
export const isShipTitled = (ship: CostShip, title: string): boolean => {
  const own = ship.title.toLowerCase();
  const ref = title.toLowerCase();
  return own === ref || own.startsWith(`${ref} `);
};
