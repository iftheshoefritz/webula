// The game half of the reveal of a dilemma (#3299, batch 6a of #3184): its reader of the log, the reveal of a `flip`
// entry, and the window of 3.b, which no entry gives. The data half, the shapes, the specs and the filters, is
// `src/lib/triggers/events/dilemmaRevealed.ts`. A new fact on an event changes the shape there and the reader here. No
// effect record gives these kinds, so the module has no `fromRecord`, and no trigger's cost reads a group of them, so
// it has no `costGroup`.

import { rowCardTitleOf } from '../../../../../lib/cardTitle';
import { dilemmaRequiredSkills, dilemmaRequiresSkill, dilemmaRequirementsUnmet } from '../../../../../lib/dilemmaBot/pile/requiresSkill';
import { STEP_OF_EVENT, type GameEvent, type GameEventOf, type RevealedDilemmaFacts } from '../../../../../lib/triggers/model';
import type { RecordEntry } from '../record/entries';
import { revealedPileAttemptOf } from '../../attempt';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../tableReducer';
import { nameOf, names, type GameEventModule } from './shared';

type DilemmaRevealedEvent = GameEventOf<'dilemmaRevealed' | 'aboutToRevealDilemma'>;

// The top card of the facing stack, revealed by this flip: face up, named by the entry, in `'face'`.
export function revealedEvent(table: TableState, entry: Extract<RecordEntry, { kind: 'flip' }>): GameEvent | null {
  const top = table.dilemmaStack[0];
  if (table.attempt?.phase !== 'face' || !top || top.face !== 'up') return null;
  const name = nameOf(top);
  if (!Array.isArray(entry.cards) || !entry.cards.some((c) => c?.face === 'up' && c.name === name)) return null;
  const snapshot = table.attempt.revealSnapshot;
  const picks = snapshot && snapshot.dilemmaId === top.id && Array.isArray(snapshot.picks) ? snapshot.picks.map(names) : [];
  return dilemmaRevealedEventOf(table, top, picks);
}

/** The `dilemmaRevealed` event of `top`, the revealed top card of the facing stack, with the kept `picks`, by name. */
export function dilemmaRevealedEventOf(table: TableState, top: CardInstance, picks: string[][]): GameEventOf<'dilemmaRevealed'> {
  const revealed = revealedDilemmasOf(table);
  const facing = facingPersonnelOf(table, top);
  return {
    kind: 'dilemmaRevealed',
    dilemma: { id: top.id, name: nameOf(top) },
    dilemmaType: String(top.card?.dilemmatype ?? '').toLowerCase(),
    picks,
    ...(top.card ? { cardTitle: rowCardTitleOf(top.card) } : {}),
    ...(table.attempt ? { missionIndex: table.attempt.missionIndex } : {}),
    ...(revealed ? { revealed } : {}),
    ...(facing ? { facing } : {}),
  };
}

// The personnel who face `top` in a bot attempt (#2141): those unstopped in its reveal snapshot, by name. A stop after
// the reveal does not take a personnel out: "Each copy of that dilemma this personnel faces". Undefined outside a bot
// attempt or with no snapshot of `top`.
function facingPersonnelOf(table: TableState, top: CardInstance): GameEventOf<'dilemmaRevealed'>['facing'] {
  const { attempt } = table;
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || attempt.botSpend === undefined || !snapshot || snapshot.dilemmaId !== top.id) return undefined;
  return snapshot.personnel.flatMap((p) => {
    const instance = p.stopped ? undefined : findInstanceAnywhere(table, p.id)?.instance;
    return instance ? [{ id: p.id, name: nameOf(instance) }] : [];
  });
}

// The dilemmas a bot attempt revealed (#2140), in order (`Attempt.botRevealed`), each with its printed cost and whether
// it requires a skill, read once and only when a row asks: "a cost of 1 or more and does not require a skill" (Sigma
// Iotia II). Undefined outside a bot attempt, so a game by hand never qualifies. A dilemma that cannot be read against
// the attempt requires a skill, as it qualifies for nothing.
function revealedDilemmasOf(table: TableState): RevealedDilemmaFacts[] | undefined {
  const attempt = table.attempt;
  if (!attempt || attempt.botSpend === undefined) return undefined;
  let pileAttempt: ReturnType<typeof revealedPileAttemptOf> | null = null;
  const pileAttemptOf = () => (pileAttempt ??= revealedPileAttemptOf(table));
  return (attempt.botRevealed ?? []).flatMap((id) => {
    const card = findInstanceAnywhere(table, id)?.instance.card;
    if (!card) return [];
    const n = Number(card.cost);
    let requires: boolean | undefined;
    let skills: string[] | undefined;
    let unmet: boolean | undefined;
    return [
      {
        id,
        cost: Number.isFinite(n) ? n : 0,
        get requiresSkill() {
          if (requires === undefined) {
            const read = pileAttemptOf();
            requires = !read || dilemmaRequiresSkill(card, read);
          }
          return requires;
        },
        // Montgomery Scott Relic (#2827): a dilemma that cannot be read against the attempt requires none.
        get requiredSkills() {
          if (skills === undefined) {
            const read = pileAttemptOf();
            skills = read ? dilemmaRequiredSkills(card, read) : [];
          }
          return skills;
        },
        // James T. Kirk Living Legend (#3024): a dilemma that cannot be read against the attempt has none unmet.
        get requirementsUnmet() {
          if (unmet === undefined) {
            const read = pileAttemptOf();
            unmet = !!read && dilemmaRequirementsUnmet(card, read);
          }
          return unmet;
        },
      },
    ];
  });
}

/**
 * Step 3.b of a bot attempt (#2186), or null: "b. "When . . . dilemma . . . about to (be) reveal(ed)" triggers process.
 * c. Opponent reveals the top card of the dilemma stack to Active Player. d. "When . . . reveal" triggers process."
 * (Rulebook v4, Glossary › attempting missions, p. 16). It holds while the top card of the stack is face down and not
 * yet revealed (`Attempt.botRevealed`), the attempt is not failing, and some attempting personnel is unstopped: with
 * none, the rest of the stack is overcome and nothing is revealed. The dilemma has its id and no name, as the player
 * has not seen it. A game by hand has no 3.b: the owner chose bot attempts only. Derived, never stored, so an undo and
 * a reload restore the moment; the `flip` of Reveal ends it.
 */
export function aboutToRevealEventOf(table: TableState): GameEventOf<'aboutToRevealDilemma'> | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || attempt.failing || !top || top.face !== 'down') return null;
  if (attempt.botRevealed?.includes(top.id)) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  return {
    kind: 'aboutToRevealDilemma',
    dilemma: { id: top.id, name: 'a face-down dilemma' },
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    bot: true,
    step: STEP_OF_EVENT.aboutToRevealDilemma,
  };
}

export const dilemmaRevealedModule: GameEventModule<DilemmaRevealedEvent> = {
  // The stops of its placed dilemmas' hooks are the `personnelRemoved` module's, after the reveal (#3297).
  fromEntry: (entry, table) => {
    const event = entry.kind === 'flip' ? revealedEvent(table, entry) : null;
    return event ? [event] : [];
  },
};
