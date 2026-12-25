// The abilities of the modifier rows (#2000): a continuous effect that wraps one row, so a templated card stays one
// line. A leaf, as `model.ts` is (it says why): it imports the builders of `modifiers/builders.ts`, never the
// registry.

import { mustCommandClause, mustCommandPersonnel, rowAt, toPlay, type ModifierRowInput } from '../modifiers/builders';
import type { DilemmaImmunity, FacedImmunityWhen, KeywordChange, SelfGain, SkillLoss } from '../dilemmaBot/gains';
import type { FacedSelection, IconChange } from '../modifiers/model';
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

/**
 * "While …, this personnel is attributes +1 and gains Diplomacy." (#2109): the personnel's gain to itself, as plain
 * data the dilemma bot reads (`personnelGainsOf`).
 */
export const selfGain = (clause: string, gain: SelfGain): AbilityInput =>
  modifier(clause, WHILE, rowAt('self', 'self', { selfGain: gain }));

/**
 * "While your personnel are attempting a space mission worth 35 or fewer points, if you command a completed space
 * mission, they are attributes +1." (#2565, Thirst for Knowledge): an event of the core gives each attempting personnel
 * a gain of the same plain data as a personnel's own (`SelfGain`), its mission and table conditions included. The
 * practice attempt adds it to each attempting personnel's own gains (`coreAttemptGainsOf`), so the bot checks it as it
 * checks an own gain; the table shows none of it, as it shows no own gain with a `mission`.
 */
export const coreAttemptGain = (clause: string, gain: SelfGain): AbilityInput =>
  modifier(clause, { while: 'personnelAttempting', during: 'attemptingMission' }, rowAt('core', 'attempting', { selfGain: gain }));

/**
 * "While your personnel are attempting a space mission that requires Acquisition or Treachery, each [Fer] personnel
 * aboard this ship is Cunning +1." (#2967, Kurdon): a ship's gain to each personnel of its crew that passes `who`, of the
 * same plain data as a personnel's own (`SelfGain`). The practice attempt adds it to the own gains of each attempting
 * personnel aboard while the ship is unstopped (`shipCrewGainsOf`), so the bot checks its mission condition as it checks
 * an own gain's; the table shows none of it.
 */
export const crewAttemptGain = (clause: string, gain: SelfGain): AbilityInput =>
  modifier(clause, { while: 'personnelAttempting', during: 'attemptingMission' }, rowAt('shipRow', 'crew', { selfGain: gain }));

/**
 * "While this personnel is attempting a mission, each of your unique personnel present is attributes +1." (#2966): an
 * unstopped attempting personnel's gain to each personnel of its group that passes `gain.to`, itself too if it passes.
 * The dilemma bot's group step gives it (`partnerGroupOf`), so it shows in the attempt's totals; the table, which knows
 * no attempt, shows none of it.
 */
export const groupAttemptGain = (clause: string, gain: SelfGain & { to: NonNullable<SelfGain['to']> }): AbilityInput =>
  modifier(clause, { while: 'selfAttempting', during: 'attemptingMission' }, rowAt('unstopped', 'group', { selfGain: gain }));

/**
 * "While this personnel is facing a dilemma that requires Honor or Officer, he and each Honor personnel present cannot be
 * randomly selected by that dilemma." (#2827): the personnel's standing change of the selections of each dilemma it faces.
 */
export const changesFacedSelections = (clause: string, facedSelection: FacedSelection): AbilityInput =>
  modifier(clause, { while: 'selfAttempting', during: 'facingDilemma' }, rowAt('self', 'self', { facedSelection }));

/**
 * "While facing a dilemma, each of your Klingons present is Integrity +2." (#2971): `groupAttemptGain` for the time its
 * personnel faces a dilemma. The gain counts against the dilemma, not for the mission's requirements.
 */
export const groupFacingGain = (clause: string, gain: Omit<SelfGain, 'span'> & { to: NonNullable<SelfGain['to']> }): AbilityInput =>
  modifier(
    clause,
    { while: 'selfAttempting', during: 'facingDilemma' },
    rowAt('unstopped', 'group', { selfGain: { ...gain, span: 'facingDilemma' } }),
  );

/**
 * "While facing a dilemma, each Android present is Integrity +2 and Cunning -1." (#2972, Data's Emotion Chip): an
 * equipment's gain to each personnel of its away team or crew that passes `who`, for the time that personnel faces a
 * dilemma. The practice attempt adds it to the own gains of each attempting personnel present (`presentEquipmentGainsOf`);
 * the table shows none of it.
 */
export const equipmentFacingGain = (clause: string, gain: Omit<SelfGain, 'span'>): AbilityInput =>
  modifier(
    clause,
    { while: 'personnelAttempting', during: 'facingDilemma' },
    rowAt('group', 'group', { selfGain: { ...gain, span: 'facingDilemma' } }),
  );

/**
 * "Each of your Cadets is attributes +1 while he or she is facing a dilemma." (#2972, Boothby Groundskeeper): an
 * unstopped personnel's gain to each personnel the player commands that passes `gain.to`, wherever the source is. The
 * dilemma bot's group step gives it to its own attempting group, as a grant it takes away when the source is stopped
 * (`partnerGroupOf`); the practice attempt adds it to the own gains of each attempting personnel of another group
 * (`commandedGainsOf`). The table shows none of it.
 */
export const commandedFacingGain = (clause: string, gain: Omit<SelfGain, 'span'> & { to: NonNullable<SelfGain['to']> }): AbilityInput =>
  modifier(
    clause,
    { while: 'personnelAttempting', during: 'facingDilemma' },
    rowAt('commanded', 'commanded', { selfGain: { ...gain, span: 'facingDilemma' } }),
  );

/** The personnel's loss of all of its skills (#1360, #2109), as plain data the dilemma bot reads (`personnelLossOf`). */
export const skillLoss = (clause: string, loss: SkillLoss): AbilityInput =>
  modifier(clause, WHILE, rowAt('self', 'self', { skillLoss: loss }));

/** "While facing a dilemma." The span of a row the dilemma bot reads only while the personnel faces one. */
export const FACING_DILEMMA: Opener = { while: 'inChange', during: 'facingDilemma' };

/**
 * "While this personnel is facing a dilemma, he cannot be stopped." (#2167): a `stop` permission of the personnel's
 * own, which the dilemma bot reads (`cannotBeStoppedOf`) into its `PilePersonnel`, so no dilemma stops him and no
 * choice of a personnel to be stopped offers him. A kill, a brig and the stop of a failed attempt still apply.
 */
export const cannotBeStoppedFacingDilemma = (clause: string): AbilityInput =>
  modifier(clause, FACING_DILEMMA, rowAt('self', 'self', { stop: 'forbid' }));

/**
 * "While present with two Vulcans, this personnel cannot be stopped or killed by dilemmas that cost 3 or less." (#2824): a
 * protection of the personnel's own from some dilemmas, which the dilemma bot's play reads for each dilemma it faces
 * (`facedImmunitiesOf`). A protection on a condition of the table alone is a `byDilemmas` row with that condition (#2920).
 */
export const immuneToDilemmas = (clause: string, immunity: DilemmaImmunity & { when: FacedImmunityWhen }): AbilityInput =>
  modifier(clause, FACING_DILEMMA, rowAt('self', 'self', { byDilemmas: immunity }));

/**
 * "While this personnel is facing a dilemma, each personnel you command but do not own cannot be stopped." (#2462): a
 * `stop` permission from the unstopped personnel to each attempting personnel the player commands but does not own,
 * which the dilemma bot reads (`grantsStopImmunityOf`) over the whole attempting group as it builds its attempt
 * (`pileAttemptOf`). As for `cannotBeStoppedFacingDilemma`, a kill, a brig and the stop of a failed attempt still apply.
 */
export const notOwnedCannotBeStoppedFacingDilemma = (clause: string): AbilityInput =>
  modifier(clause, FACING_DILEMMA, rowAt('unstopped', 'notOwned', { stop: 'forbid' }));

/**
 * "While …, each {Drone} you own gains Dissident and loses Drone." (#2111): a ship's change of the keywords of every
 * personnel the player commands, as plain data the dilemma bot's table facts and the dilemma lab read.
 */
export const keywordChange = (clause: string, change: KeywordChange): AbilityInput =>
  modifier(clause, WHILE, rowAt('shipRow', 'commanded', { keywords: change }));

/**
 * "Each of your [Stf] personnel loses [Stf] and gains [Cmd]." (#2570): a core card's change of the icons of every
 * personnel the player commands whose printed traits pass `who`, which the table view applies as it builds them.
 */
export const iconChange = (clause: string, change: IconChange): AbilityInput =>
  modifier(clause, ALWAYS, rowAt('core', 'commanded', { icons: change }));

/**
 * "While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills (and his next ability)."
 * The next ability's gains carry `nextAbility` on their own rows.
 */
export const borgSkillLoss = (clause: string, nextAbility: boolean): AbilityInput =>
  skillLoss(clause, { table: { count: 'commanded', anyOf: [{ affiliation: 'borg', notTraits: ['dissident'] }], min: 1 }, nextAbility });

/** "To play this `type`, you must command `n` `icons` personnel." */
export const mustCommand = (type: string, n: number, icons: string): AbilityInput =>
  modifier(mustCommandClause(type, n, icons), PLAYED, toPlay(mustCommandPersonnel(n, icons)));

/** "This personnel may (and must) play to {Ba'ku Planet}" (#1917): the play adds the slot, and one elsewhere warns. */
export const mustPlayToBakuPlanet = (): AbilityInput =>
  modifier(
    "This personnel may (and must) play to {Ba'ku Planet}.",
    PLAYED,
    rowAt(
      'played',
      'play',
      { playPlace: 'forbid' },
      { playTo: "Ba'ku Planet", words: "this personnel may (and must) play to {Ba'ku Planet}" },
    ),
  );

/** "When … is about to move …": a span waiver or a change of the span total, read as the move adds it up. */
export const ABOUT_TO_MOVE: Opener = { when: 'ship.aboutToMove' };
/**
 * "When a card instructs you to place … on your headquarters mission, … may be placed … instead" (#2487): a replacement
 * of the place's destination, read as the place resolves it (`headquartersDestinationsOf`).
 */
export const ON_PLACE: Opener = { when: 'cards.placed' };
