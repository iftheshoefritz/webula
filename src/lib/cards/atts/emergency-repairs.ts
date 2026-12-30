import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { unmodelledOrder, ordered } from '../effectAbilities';
import { type Condition, ships, missionAt } from '../../tableView';
import { toPlay } from '../../modifiers/builders';
import type { YourShipOf } from '../../effectSteps';

// Emergency Repairs (#2623): "a ship at a mission with span 4 or more", the printed span of the mission card.
const EMERGENCY_REPAIRS_REQUIREMENT: Condition = {
  holds: (reader) => ships(reader).some((s) => (missionAt(reader, s.missionIndex)?.span ?? 0) >= 4),
  text: () => 'you must command a ship at a mission with span 4 or more',
};

const SHIP_AT_SPAN_4: YourShipOf = { kind: 'yourShip', atMissionMinSpan: 4, text: 'your ship at a mission with span 4 or more' };

export default defineCard('Emergency Repairs', [
  // (#2623) The play requirement: the rule check warns on a play without it, and each order shows it as its condition.
  modifier(
    'To play this interrupt, you must command a ship at a mission with span 4 or more.',
    PLAYED,
    toPlay(EMERGENCY_REPAIRS_REQUIREMENT),
  ),
  // Three orders of an interrupt, each used from the hand, which plays it (Execute Orders, p. 10). "That ship" of each is
  // the player's pick at that order's use, among their ships at a mission of span 4 or more; the ship the requirement
  // found is not recorded. The first is not modelled: the table holds no personnel on a dilemma.
  unmodelledOrder('Order - Place your personnel on a dilemma aboard that ship. (Remove that dilemma from the game.)'),
  // Out of the game (Glossary › remove from the game, p. 19), not to the discard pile as a removed Damage card goes.
  ordered({
    text: 'Remove a Damage card on that ship from the game.',
    cost: [],
    condition: { kind: 'table', ...EMERGENCY_REPAIRS_REQUIREMENT },
    steps: [{ kind: 'removeDamage', ship: SHIP_AT_SPAN_4, removeFromGame: true }],
  }),
  // Kept until `nextTurn` (the table's `turnTimed`), as Full Throttle's.
  ordered({
    text: 'Make that ship Range +4 until the end of this turn.',
    cost: [],
    condition: { kind: 'table', ...EMERGENCY_REPAIRS_REQUIREMENT },
    steps: [{ kind: 'modify', of: SHIP_AT_SPAN_4, changes: { range: 4 }, text: 'make that ship Range +4 until the end of this turn' }],
  }),
]);
