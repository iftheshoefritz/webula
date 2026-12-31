// The helpers of the "When … is about to be stopped or killed by a dilemma" prevents (#2082, part A1 of #2008): a
// row that waits for the `aboutTo` event of a dilemma's pending action (#2076) at step `'dilemma.action'`, and whose use
// records the action as prevented (`RevealSnapshot.preventedActions`). Beside them, the prevent of a whole revealed
// dilemma (#2140, `preventRevealed`). The rows are in the card definitions (`src/lib/cards/`).
//
// "You cannot use the game text, attributes, icons, or any other characteristic of any of your personnel or ships
// that are stopped." (Glossary › stopped, p. 20) So no row here listens while its card is stopped.

import type { Cost } from '../../costSteps';
import { personnel, type TableView, type ViewTableCard } from '../../tableView';
import { triggered } from '../../cards/actionAbilities';
import { attemptedMissionOf, cannotBeStoppedOf, facedImmunitiesOf, facedPasses, missionPasses, partnersMeet } from '../../dilemmaBot/gains';
import { partnerTraitsOf } from '../../dilemmaBot/simulator';
import type { AbilityInput } from '../../cards/model';
import {
  triggerRow,
  type AboutToOp,
  type GameEventOf,
  type TriggerContext,
  type TriggerExtra,
  type TriggerSource,
  type TriggerInstruction,
} from '../model';

/** The unstopped personnel `id` on the table, or null when it is stopped or not on the table. */
export const unstoppedPersonnel = (view: TableView, id: string | undefined): ViewTableCard | null =>
  id === undefined ? null : (personnel(view, { unstopped: true }).find((p) => p.id === id) ?? null);

/**
 * Whether the personnel `id` is present with the source card: both unstopped, in one away team or one crew at one
 * mission. The Glossary has no entry "present"; the project reads it as `docs/ubiquitous-language.md` › "present with"
 * does, "a stopped personnel is not present". A dilemma acts on the attempting group, so a personnel of its action
 * present with the source puts the source in that group too.
 */
export function presentWithSource(view: TableView, source: TriggerContext['source'], id: string | undefined): boolean {
  const self = unstoppedPersonnel(view, source?.id);
  const other = unstoppedPersonnel(view, id);
  return !!self && !!other && self.missionIndex === other.missionIndex && self.shipId === other.shipId;
}

/**
 * The personnel of the attempt `at` an event names (#2950, a `played` or a `stopped` event's `attempt`): those unstopped
 * in its group, the away team at a planet mission or the crew of the attempting ship. None with no attempt.
 */
export const attemptingPersonnel = (view: TableView, at: { missionIndex: number; shipId?: string } | undefined): ViewTableCard[] =>
  at ? personnel(view, { unstopped: true }).filter((p) => p.missionIndex === at.missionIndex && p.shipId === at.shipId) : [];

/**
 * Whether the personnel `id` is present with another personnel of the table that passes `test` (#2616): both
 * unstopped, in one away team or one crew at one mission, as `presentWithSource` reads it, but between two personnel
 * of the table, not against the source, which a hand interrupt is not among. Emergency Treatment's "if your Medical
 * personnel is present", Genetronic Treatment's "if he or she is present with a Medical personnel".
 */
export function presentWithPersonnel(view: TableView, id: string | undefined, test: (p: ViewTableCard) => boolean): boolean {
  const self = unstoppedPersonnel(view, id);
  return (
    !!self &&
    personnel(view, { unstopped: true }).some(
      (p) => p.id !== self.id && p.missionIndex === self.missionIndex && p.shipId === self.shipId && test(p),
    )
  );
}

/**
 * Whether the personnel `id` is present with the source card when that card is an equipment (#2458, Borg Nanoprobes),
 * which `presentWithSource` does not find, since it reads the source as a personnel. "If a card is on a planet, it is
 * present with any other personnel and equipment on the same planet. If a card is aboard a ship, it is present with any
 * other personnel and equipment aboard the same ship." (Other Important Rules › Present, p. 13) The source is any card
 * of an away team or a crew; the personnel is unstopped, as `presentWithSource` reads it.
 */
export function presentWithEquipment(view: TableView, source: TriggerContext['source'], id: string | undefined): boolean {
  const self =
    source?.id === undefined
      ? undefined
      : view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)]).find((c) => c.id === source.id);
  const other = unstoppedPersonnel(view, id);
  return !!self && !!other && self.missionIndex === other.missionIndex && self.shipId === other.shipId;
}

/**
 * Whether the unstopped personnel `id` is equipped with an equipment (#2827, Glossary › equipped with, p. 17): one is present
 * with it, in its away team or crew.
 */
export const isEquipped = (view: TableView, id: string | undefined): boolean =>
  view.missions
    .flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)])
    .some((c) => c.type === 'equipment' && presentWithEquipment(view, c, id));

/**
 * Whether the cards `a` and `b` are in one away team or one crew at one mission, stopped or not (#2784): "present"
 * after a stop, "When your [Voy] personnel present is stopped", where the stopped personnel was present with the source
 * card when the stop came (Other Important Rules › Present, p. 13). `presentWithSource` needs both unstopped.
 */
export function inOneGroup(view: TableView, a: string | undefined, b: string | undefined): boolean {
  const cards = view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)]);
  const x = a === undefined ? undefined : cards.find((c) => c.id === a);
  const y = b === undefined ? undefined : cards.find((c) => c.id === b);
  return !!x && !!y && x.missionIndex === y.missionIndex && x.shipId === y.shipId;
}

/**
 * Whether the personnel `id` is aboard the source card when that card is a ship (#2850, U.S.S. Sao Paulo's "your [DS9]
 * personnel aboard this ship"): an unstopped personnel of its crew. "If a card is aboard a ship, it is present with any
 * other personnel and equipment aboard the same ship." (Other Important Rules › Present, p. 13)
 */
export function aboardSource(view: TableView, source: TriggerContext['source'], id: string | undefined): boolean {
  const other = unstoppedPersonnel(view, id);
  return !!other && source?.id !== undefined && other.shipId === source.id;
}

/**
 * Whether the personnel `id`, facing a dilemma, may be stopped (#2458): not one whose own text forbids it, "While this
 * personnel is facing a dilemma, he cannot be stopped." (Lore The One, `cannotBeStoppedOf`). A cost that stops him
 * cannot be paid: "If you meet all the requirements and pay all the costs for taking an action, you may take that
 * action" (Glossary › actions › Effects, p. 15).
 */
export function stoppableFacingDilemma(view: TableView, id: string | undefined): boolean {
  const p = unstoppedPersonnel(view, id);
  // Or one that cannot be stopped by dilemmas for a time (#2685, Leap of Faith, `timedCannotBeStoppedOf`; read here,
  // since `modifiers/index.ts` loads the card definitions).
  return (
    !!p &&
    !cannotBeStoppedOf({ name: p.title, originalName: p.row?.originalName }) &&
    !(view.timed ?? []).some((t) => t.targetId === p.id && t.cannotBeStoppedByDilemmas === true) &&
    !cannotBeStoppedByFaced(view, p)
  );
}

/**
 * Whether a protection of the unstopped personnel `p` from some dilemmas (#2824, `facedImmunitiesOf`) keeps the dilemma
 * faced from stopping it, as the bot's play reads it (`PlayState.immuneTo`).
 */
function cannotBeStoppedByFaced(view: TableView, p: ViewTableCard): boolean {
  const faced = view.attempt?.faced;
  if (!faced || !p.row || p.missionIndex !== view.attempt!.missionIndex) return false;
  const slot = view.missions.find((m) => m.index === p.missionIndex);
  const ship = slot?.ships.find((s) => s.id === p.shipId);
  const others = personnel(view, { unstopped: true }).filter(
    (o) => o.id !== p.id && o.missionIndex === p.missionIndex && o.shipId === p.shipId && o.row,
  );
  return facedImmunitiesOf({ name: p.title, originalName: p.row.originalName }).some(
    ({ stop, when }) =>
      stop &&
      facedPasses(when, faced, p.named) &&
      (!when.mission ||
        (!!slot?.card?.row && missionPasses(when.mission, attemptedMissionOf({ ...slot.card.row, points: slot.points })))) &&
      (!when.shipAffiliation ||
        !!String(ship?.row?.affiliation ?? '')
          .toLowerCase()
          .includes(when.shipAffiliation)) &&
      (!when.present ||
        when.present.some((need) =>
          partnersMeet(
            need,
            others.map((o) => partnerTraitsOf(o.row!)),
          ),
        )),
  );
}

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

/**
 * "When … is about to be <op> by a dilemma, you may discard <test> from hand to prevent that.": the prevent row of
 * `text`, from `source`, on a pending action of a dilemma of one of `ops` that `where` passes, with no steps of its own
 * unless `extra.steps` gives them (#2636): the steps the use runs after it records the prevent, such as a change of the
 * personnel it is for (the selector `eventSubject`), Delegated Assignment's "… to make that [DS9] personnel present
 * attributes +2 until the end of the turn instead".
 * `cost` is the use cost's steps (#2341): a discard from hand of a card that passes a test, an interrupt's random
 * discard or the top of the draw deck (#2083). `extra` gives the count of a prevent for some personnel (`preventsOne`, `preventsUpTo`, or `preventsEach` for every one
 * its filter accepts), the replacement (`instead`)
 * and an interrupt's removal from the game.
 */
export const preventAboutTo = (
  text: string,
  source: TriggerSource,
  ops: readonly AboutToOp[],
  where: (event: GameEventOf<'aboutTo'>, context: TriggerContext) => boolean,
  cost: Cost,
  extra: TriggerExtra & { self?: true; steps?: TriggerInstruction[] } = {},
): AbilityInput => {
  const { self, steps = [], ...rest } = extra;
  return triggered(
    { when: 'dilemma.action' },
    triggerRow(
      text,
      source,
      {
        kind: 'aboutTo',
        byDilemma: true,
        ...(self ? { self } : {}),
        where: (event, context) => ops.includes(event.op) && where(event, context),
      },
      steps,
      { may: true, useCost: cost, ...rest },
    ),
    'prevent',
  );
};

/**
 * "… is prevented and overcome.": the prevent row of `text`, from `source`, on a revealed dilemma (`dilemmaRevealed`, at
 * step `'dilemma.revealed'`) that `where` passes, with no steps of its own. The row names no card: its `may`, its
 * condition and its `limit` are `extra`. Mandatory with no `may`: "Some response actions are mandatory. These are written
 * without the word "may"" (Glossary › actions › Response actions, p. 15). A use records the dilemma as prevented
 * (`RevealSnapshot.preventedBy`), and a mandatory offer that stands counts as taken by the bot's Resolve, which overcomes
 * the dilemma with no effect and puts it beneath the mission (`revealedPreventionOf` in
 * `src/app/decks/practice/triggers.ts`). "If a card, action, or effect is prevented, no further response actions to
 * that card, action, or effect may be taken" (p. 15).
 */
export const preventRevealed = (
  text: string,
  source: TriggerSource,
  where: (event: GameEventOf<'dilemmaRevealed'>, context: TriggerContext) => boolean,
  extra: TriggerExtra = {},
): AbilityInput =>
  triggered({ when: 'dilemma.revealed' }, triggerRow(text, source, { kind: 'dilemmaRevealed', where }, [], extra), 'prevent');
