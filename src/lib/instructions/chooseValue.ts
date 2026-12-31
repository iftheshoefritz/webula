// The data half of the instruction kind `chooseValue` (#3228, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/chooseValue.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a chooseValue from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * The values a `chooseValue` instruction offers (#2330), each kept on the subject's own card.
 *
 * `skill`, a recorded choice (#1837): "to add one of their skills (except Acquisition, Intelligence, Law, or
 * Telepathy)". The player picks one skill of the card last placed on the subject's own card, less `exclude`; the pick
 * is kept on that card (`CardInstance.named`), which any move of the card clears, and a second use replaces it.
 *
 * `affiliation`, a kept change of affiliation (#2025): "If you command three personnel of the same affiliation, this
 * personnel becomes that affiliation. This effect lasts until this order is executed again." The player picks one
 * affiliation of which they command `min` unstopped personnel ("You command each card you have in play", Play and Draw
 * Cards › Important Game Terms, p. 9; a stopped personnel's characteristics cannot be used, Glossary › stopped, p. 20).
 * The pick replaces the card's affiliation (`CardInstance.keptAffiliation`); a second use replaces the pick, and a use
 * with no affiliation to pick ends the earlier effect, so the card is its printed affiliation again.
 *
 * `skillItHas`, the value of the verb gain of an attempt ability (#2331): "gain a skill he or she already has". The
 * player picks one skill the target personnel has now (`gainSkillOptionsOf`), kept on the gain's `TimedChange`, not on
 * a card. An instruction has no target personnel, so the effect stages offer it nowhere.
 *
 * `species`, a species the player names (#2945): one species of the card data (`SPECIES`, each part of a compound
 * species such as "Alien/Human" on its own). Juliana Tainer Unknowing Automaton's "become a species of your choice until
 * the end of that dilemma", the value of an attempt ability's gain kept on its `TimedChange` (`species`), which replaces
 * the target's species while it lasts and adds none. Disarming Dream's "Your opponent names a species" names one too.
 */
export type ChooseValueOf =
  | {
      kind: 'skill';
      /** The skills that may not be chosen, as `SKILLS` writes them ("Acquisition"). */
      exclude: string[];
      /**
       * Only a skill that none of the player's personnel facing the dilemma has, as the table reads them (#2399):
       * Natural Instincts' and Secret Agenda's "name a skill that none of your personnel facing that dilemma has".
       */
      noneFacingHas?: true;
      /**
       * Only a skill the gain's target does not have, as the table reads it (#3016): gained skills count, lost ones do
       * not. Aamin Marritza Honorable Patriot's "a skill of your choice that he does not already have".
       */
      notTargetHas?: true;
      /**
       * Any skill of `SKILLS`, not one of a placed card's (#2698): A Royal Welcome's "make your opponent name a skill
       * (except Acquisition, Intelligence, Law, or Telepathy)".
       */
      anySkill?: true;
      /**
       * The pick is an opponent's (#2698, as Call of the Nagus's `forOpponent`): on the solo table the player makes it,
       * and the record says so.
       */
      forOpponent?: true;
      /**
       * Only these skills, each with the words its chip shows (#3054): Benjamin Sisko Outlaw's "Choose one for this
       * personnel to gain: "Honor personnel present are Cunning +1"; or "Treachery personnel present are Cunning +1"". The
       * pick reads no placed card.
       */
      among?: { skill: string; text: string }[];
      /**
       * The pick lasts while the card stays in play (#3054, `CardInstance.namedInPlay`), as a `nameCard` instruction's with
       * `until: 'inPlay'`: a move inside play keeps it, a move out of play clears it, and a second use replaces it, "This
       * effect lasts until this order is executed again."
       */
      inPlay?: true;
    }
  | {
      kind: 'affiliation';
      /** How many unstopped personnel of one affiliation the player must command for it to be offered. */
      min: number;
      anyOn?: never;
    }
  | {
      kind: 'affiliation';
      /**
       * Any affiliation (#2823, `AFFILIATIONS`), kept on the ship a download before it placed on a ship row, not on the
       * order's card: Sector 21396 Commandeer Prototype's "name an affiliation. That ship becomes that affiliation." With
       * no such ship there is nothing to name.
       */
      anyOn: 'downloadedShip';
      min?: never;
    }
  | { kind: 'skillItHas' }
  | { kind: 'species' }
  | SkillOfPersonnel;

/**
 * A skill of another of the player's personnel (#2401), for an attempt ability's gain: "he or she gains a skill from your
 * [TNG] personnel present", "one skill from your non-[Car] personnel at that mission". The personnel pass `test` on
 * their printed cards, and are unstopped, other than the target, and `present` with it (its away team or crew) or `at`
 * its mission (any away team or crew there). The player picks one skill among theirs, as the table reads it. With
 * `aboardShip` (#2914), `atMission` reads only the crews of the ships there, "a [TOS] personnel aboard that ship" (John
 * Harriman Captain of the Enterprise), as a copy's `atMission` source with `aboardShip` reads them.
 */
export interface SkillOfPersonnel {
  kind: 'skillOfPersonnel';
  test: DownloadTest[];
  where: 'present' | 'atMission';
  aboardShip?: true;
}

/** The shared "choose a value" (#2330): the player picks one value of `of`, kept for a later instruction or rule to read. */
export interface ChooseValueInstruction {
  kind: 'chooseValue';
  of: ChooseValueOf;
}

export const chooseSkill = (exclude: string[]): ChooseValueInstruction => ({ kind: 'chooseValue', of: { kind: 'skill', exclude } });
export const chooseAffiliation = (min: number): ChooseValueInstruction => ({ kind: 'chooseValue', of: { kind: 'affiliation', min } });

// It leads a stage of its own: it waits for the player's input.
export const chooseValueSpec: InstructionSpec<ChooseValueInstruction> = {
  follows: () => false,
};
