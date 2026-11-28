// The abilities of the modifier rows (#2000): a continuous effect that wraps one row, so a templated card stays one
// line. A leaf, as `model.ts` is (it says why): it imports the builders of `modifiers/builders.ts`, never the
// registry.

import { mustCommandClause, mustCommandPersonnel, rowAt, toPlay, type ModifierRowInput } from '../modifiers/builders';
import type { AbilityInput, Opener } from './model';

/** A clause with no condition: "Each of your …", "This ship is Range +1 for each …". */
export const ALWAYS: Opener = { always: true };
/** A "While …" whose condition the row's change reads. */
export const WHILE: Opener = { while: 'inChange' };
/** A play requirement or a play place, read on the card's own play. */
export const PLAYED: Opener = { while: 'played' };

/** The continuous modifier `row`, of the clause `clause`, opened by `opens`. */
export const modifier = (clause: string, opens: Opener, row: ModifierRowInput): AbilityInput => ({
  clause,
  is: 'continuous',
  opens,
  model: { concern: 'modifier', row },
});

/** "To play this `type`, you must command `n` `icons` personnel." */
export const mustCommand = (type: string, n: number, icons: string): AbilityInput =>
  modifier(mustCommandClause(type, n, icons), PLAYED, toPlay(mustCommandPersonnel(n, icons)));

/** "This personnel may (and must) play to {Ba'ku Planet}" (#1917): the play adds the slot, and one elsewhere warns. */
export const mustPlayToBakuPlanet = (): AbilityInput =>
  modifier(
    "This personnel may (and must) play to {Ba'ku Planet}.",
    PLAYED,
    rowAt('played', 'play', { playPlace: 'forbid' }, { playTo: "Ba'ku Planet", words: "this personnel may (and must) play to {Ba'ku Planet}" })
  );

/** "When … is about to move …": a span waiver or a change of the span total, read as the move adds it up. */
export const ABOUT_TO_MOVE: Opener = { when: 'ship.aboutToMove' };
