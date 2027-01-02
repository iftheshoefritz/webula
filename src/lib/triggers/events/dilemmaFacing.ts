// The data half of the facing of a dilemma (#3299, batch 6a of #3184; `aboutTo`, #3300, batch 6b): the shapes and the
// specs of `aboutToFaceDilemma`, `facingDilemma`, `dilemmaResolved` and `aboutTo`, and the filter of an `aboutTo`. The
// game half, the readers of the log, the windows of 3.g, of a moment of the facing and of a pending action, the parts of
// a Resolve (`partEvents`) and the cost group of an `aboutTo`, is `src/app/decks/practice/game/events/dilemmaFacing.ts`.
// A new filter changes this file and the card definition that uses it; a new fact on an event changes this file's shape
// and the game half's reader.
//
// - `aboutToFaceDilemma`: step 3.g of a bot attempt (#2185), "When . . . about to face . . . dilemma", after the cost
//   check of 3.f and before the first action of the revealed dilemma: the dilemma, the slot, the ship at a space
//   mission, the unstopped attempting personnel about to face it, and `faced`, its place among the dilemmas the attempt
//   faces (1 for the first; a dilemma prevented, returned or overcome unfaced does not count). No entry gives it: the
//   window is derived from the table (`aboutToFaceEventOf`), and its offers stand at the flip that revealed the dilemma.
//   `dilemmaType` is the dilemma's `dilemmatype`, lowercased ("d" for a dual dilemma), and `underUnfaced` the dilemmas
//   beneath the attempted mission that no attempt faced this turn, each with its type (#2187, Telle Macet's Aide);
// - `dilemmaResolved`: the bot's Resolve of a revealed dilemma;
// - `facingDilemma`: a moment of the facing of a revealed dilemma, between two of its actions in a bot's stepped
//   Resolve (#2075): the dilemma, the mission slot and the unstopped personnel facing it, the "When … facing a
//   dilemma" responses' moment ("2. Execute Orders" › "Facing Dilemmas", p. 11: "only before or after any of these
//   actions, not in the middle of one");
// - `aboutTo`: a pending action of a dilemma in a bot's stepped Resolve (#2076), the next of its list after the
//   progress, which has not happened: the op (`stop`, `kill`, `brig`, or a place's), its personnel, the dilemma, the
//   mission slot and the action's index in the dilemma's list. The "When … is about to be …" responses wait for it, and
//   no subscriber of `stopped`, `killed` or `brigged` hears it. "In the case of dilemmas, "prevent" response actions
//   can be taken before or after any action of the dilemma" (Glossary › actions › Response actions, p. 15).
//
// The rows are in the card definitions (`src/lib/cards/`). The builder of an `aboutTo` prevent, `preventAboutTo`, stays
// in `../titles/aboutTo.ts`: it imports the value `triggerRow` of `../model`, which reads `EVENT_SPECS` at load, so this
// file may not import it, nor that file.

import { personnel, type TableView } from '../../tableView';
import type { GameEventCard, GameEventOf } from '../model';
import type { EventSpec } from './contract';
import { unstoppedPersonnel } from './dilemmaRevealed';

/** The op of a pending action of a dilemma (#2076), as the Resolve names it. */
export type AboutToOp = 'stop' | 'kill' | 'remove' | 'brig' | 'takeCommand' | 'holdInCore' | 'returnToHand' | 'topOfDeck';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface DilemmaFacingEventBodyOf {
  aboutToFaceDilemma: {
    kind: 'aboutToFaceDilemma';
    dilemma: GameEventCard;
    missionIndex: number;
    shipId?: string;
    personnel: GameEventCard[];
    faced: number;
    bot: true;
    dilemmaType?: string;
    underUnfaced?: (GameEventCard & { dilemmaType: string })[];
  };
  dilemmaResolved: { kind: 'dilemmaResolved'; dilemma: GameEventCard };
  facingDilemma: { kind: 'facingDilemma'; dilemma: GameEventCard; missionIndex: number; personnel: GameEventCard[] };
  aboutTo: {
    kind: 'aboutTo';
    op: AboutToOp;
    cards: GameEventCard[];
    byDilemma: boolean;
    dilemma: GameEventCard;
    missionIndex: number;
    action: number;
    /** The printed cost of the dilemma (#2617), Dear Friends' "by a dilemma that costs 3 or more". */
    dilemmaCost?: number;
    /**
     * Whether the dilemma requires a skill (#2864), Neelix "Fearless Warrior"'s "by a dilemma that does not require a
     * skill": the fact of `RevealedDilemmaFacts.requiresSkill` (`dilemmaRequiresSkill`), read when first asked.
     * Absent outside a bot attempt, where no row that reads it qualifies.
     */
    readonly dilemmaRequiresSkill?: boolean;
  };
}

type DilemmaFacingKind = keyof DilemmaFacingEventBodyOf;

const facing = (e: { personnel: GameEventCard[] }): GameEventCard[] => e.personnel;
const atMission = (e: { missionIndex: number }): number => e.missionIndex;

/**
 * Their specs: the steps 3.g, 3.i and a dilemma's action, the personnel facing it, the dilemma or the personnel of the
 * pending action, and the mission.
 */
export const dilemmaFacingSpecs: { [K in DilemmaFacingKind]: EventSpec<GameEventOf<K>> } = {
  aboutToFaceDilemma: { step: 'dilemma.aboutToFace', subjects: facing, missionIndex: atMission },
  dilemmaResolved: { step: 'dilemma.resolved', subjects: (e) => [e.dilemma] },
  facingDilemma: { step: 'dilemma.action', subjects: facing, missionIndex: atMission },
  aboutTo: { step: 'dilemma.action', subjects: (e) => e.cards, missionIndex: atMission },
};

/**
 * "That dilemma is about to stop all of your personnel" (#2397, Bridge Officer's Test): the pending action takes every
 * unstopped personnel of the group of its first card, the away team or the crew that faces the dilemma. "Each of your
 * personnel involved in a mission attempt is "facing" a dilemma" (Glossary › dilemmas, p. 17); a stopped personnel
 * faces no more of it.
 */
export function takesAllFacing(event: GameEventOf<'aboutTo'>, view: TableView): boolean {
  const first = unstoppedPersonnel(view, event.cards[0]?.id);
  if (!first) return false;
  const ids = new Set(event.cards.map((c) => c.id));
  return personnel(view, { unstopped: true })
    .filter((p) => p.missionIndex === first.missionIndex && p.shipId === first.shipId)
    .every((p) => ids.has(p.id));
}
