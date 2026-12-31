// The text of the game log (#1065, #2217): the words of each entry, the log grouped by turn and by
// segment, and the counters each segment charged. It only reports. It reads the entries and their
// facts from the record (`game/record/`), and the record, the game model (`game/`), the rules
// and `src/lib/` never import it: a module that needs a fact of the game reads the record, not this
// text.
//
// One text function is in the record because a fact of the record also calls it:
// `missionSpendLabel`, the name of a mission spend's charge (`chargesOf`).

import { TurnSegment, ResolveNote, ResolveOp } from './tableReducer';
import { drawSpend, drawSpendText } from './drawSpend';
import { ruleNamedFirst, ruleWarningsIn, ruleWarningText } from './playRules';
import { affiliationLabel } from './keptAffiliation';
import { triggerRowsFor } from '../../../lib/triggers';
import { changesText } from '../../../lib/attemptAbilities';
import type { CostSource } from '../../../lib/costModels/model';
import type { AmountQuantity } from '../../../lib/modifiers/model';
import {
  type AttemptAbilityUse,
  type DilemmaResolvedFields,
  type EffectStepRecord,
  type RecordCard,
  type RecordEntry,
  type RecordMove,
  type RecordPlace,
  type RecordRange,
  type NestedAttemptAbilityUse,
  type NestedTriggerUse,
  type OrderCostRecord,
  type PlayEffectRecord,
  type ResolveCheck,
  type TriggerUse,
  USED_VERBS,
  downloadedCards,
  entrySegment,
  isBotDeckUse,
  isEffectStepRecord,
  isIndex,
  isNames,
  isNestedAbilityUse,
  isNestedTriggerUse,
  isPlayEffectRecord,
  isRevealedCard,
  isUsedCard,
  missionSpendRecords,
  moveCosts,
  playCostsOf,
  moveEffects,
  moveSources,
} from './game/record/entries';
import { effectiveRecord } from './game/record/facts';
import { BACK_INTO_THE_DRAW_DECK } from './game/download';
import { unhandledKind } from '../../../lib/unhandledKind';

// "12 personnel − 3 = draw/spend 9", then the mission's changes and its free draw (#1759). An entry
// from before #1759 has no draw and spend, and reads as N.
const attemptNumbersText = (entry: {
  personnel: number;
  subtract: number;
  draw?: number;
  spend?: number;
  changes?: string[];
  drewCards?: number;
  downloaded?: string;
  removed?: string[];
}): string => {
  const n = drawSpend(entry.personnel, entry.subtract);
  const draw = typeof entry.draw === 'number' ? entry.draw : n;
  const spend = typeof entry.spend === 'number' ? entry.spend : n;
  const notes = [
    ...(Array.isArray(entry.changes) ? entry.changes : []),
    ...(typeof entry.drewCards === 'number' && entry.drewCards > 0
      ? [`drew ${entry.drewCards} ${entry.drewCards === 1 ? 'card' : 'cards'}`]
      : []),
    ...(typeof entry.downloaded === 'string' ? [`downloaded ${entry.downloaded}, shuffled the draw deck`] : []),
    // "removed Inferiority from the game" (#3191): the bot's dilemmas of the core.
    ...(isNames(entry.removed) && entry.removed.length ? [`removed ${cardsText(entry.removed)} from the game`] : []),
  ];
  return `${entry.personnel} personnel − ${entry.subtract} = ${drawSpendText(draw, spend)}${notes.length ? ` (${notes.join('; ')})` : ''}`;
};

// The text of a place, with "the", the same words as the labels of the card list panel.
export function placeText(place: RecordPlace): string {
  switch (place.kind) {
    case 'drawDeck':
      return 'the draw deck';
    case 'hand':
      return 'the hand';
    case 'discard':
      return 'the discard pile';
    case 'core':
      return 'the core';
    case 'brig':
      return 'the brig';
    case 'dilemmaPile':
      return 'the dilemma pile';
    case 'dilemmaHand':
      return 'the dilemma hand';
    case 'dilemmaStack':
      return 'the dilemma stack';
    case 'botBrig':
      return "the bot's brig";
    case 'botCommanded':
      return "the bot's command";
    case 'resolving':
      return 'the resolving zone';
    case 'missions':
      return 'the mission row';
    case 'shipRow':
      return place.mission;
    case 'crew':
      return `the crew of ${place.ship}`;
    case 'awayTeam':
      return `the away team at ${place.mission}`;
    case 'underMission':
      return `the pile under ${place.mission}`;
    case 'on':
      return `the cards on ${place.card}`;
  }
}

// "Data", "Data and Worf", "Data, Worf and Riker". The unseen cards come last, as "a card" or
// "2 cards".
export function cardsText(cards: RecordCard[]): string {
  const names = cards.filter((c): c is string => c !== null);
  const unseen = cards.length - names.length;
  const parts = [...names, ...(unseen === 1 ? ['a card'] : unseen > 1 ? [`${unseen} cards`] : [])];
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

// A `modify` step's change (#2557): "made U.S.S. Defiant Range +2"; with gained skills (#2605, Torture), "made Invented
// Spy gain Biology and Medical from Invented Captive".
function modifiedText(m: {
  cards: string[];
  changes: Partial<Record<AmountQuantity, number>>;
  skills?: string[];
  from?: string;
  keywords?: string[];
  total?: true;
  granted?: true;
  requirementAttributes?: number;
}): string {
  // Vision of Violence (#2655): "added 6 Strength of Kira Nerys to the total of the combat".
  if (m.total) {
    if (!m.from) return 'added nothing to the total of the combat: no card to pick';
    const added = Object.entries(m.changes).map(([q, n]) => `${n} ${q.charAt(0).toUpperCase()}${q.slice(1)}`);
    return `added ${added.length ? added.join(' and ') : 'nothing'} of ${m.from} to the total of the combat`;
  }
  if (!m.cards.length) return 'changed no card';
  // Chakotay Steadfast Commander (#2954): "reduced each attribute requirement of Moab IV by 4".
  if (m.requirementAttributes)
    return `${m.requirementAttributes < 0 ? 'reduced' : 'raised'} each attribute requirement of ${cardsText(m.cards)} by ${Math.abs(m.requirementAttributes)}`;
  const changes = Object.keys(m.changes).length ? [changesText(m.changes)] : [];
  const skills = m.skills?.length ? [`gain ${cardsText(m.skills)}${m.from ? ` from ${m.from}` : ''}`] : [];
  // T'Les Syrrannite (#2949): "made Invented Vulcan gain Dissident".
  const keywords = m.keywords?.length ? [`gain ${cardsText(m.keywords.map((k) => k.replace(/\b\w/g, (c) => c.toUpperCase())))}`] : [];
  // James T. Kirk Experienced Commander (#2913): "let James T. Kirk exclude personnel from random selections this turn".
  if (m.granted && !changes.length && !skills.length) return `let ${cardsText(m.cards)} exclude personnel from random selections this turn`;
  return `made ${cardsText(m.cards)} ${[...changes, ...skills, ...keywords].join(' and ')}`;
}

const destinationText = (move: RecordMove): string =>
  move.position ? `the ${move.position} of ${placeText(move.to)}` : placeText(move.to);

// "used range 4, 4 left" or "used range 4, over by 2" (#1634).
const rangeText = (range: RecordRange): string =>
  `used range ${range.used}, ${range.left >= 0 ? `${range.left} left` : `over by ${-range.left}`}`;

// ", Borg Nanoprobes: you command a Borg" after a cost the table suggested.
const sourceText = (source: CostSource | null): string => (source ? `, ${source.title}: ${source.reason}` : '');

// " (cost 3)" after a play of one card, and for more than one card each played card's own cost:
// " (Data cost 3; Worf cost 2)". A cost of 0 shows too: an interrupt is printed 0.
const movedCostText = (move: RecordMove): string => {
  const costs = moveCosts(move);
  if (!costs) return '';
  const sources = moveSources(move);
  if (costs.length === 1) return ` (cost ${costs[0]}${sourceText(sources[0])})`;
  const parts = costs.flatMap((c, i) => (c === null ? [] : [`${move.cards[i] ?? 'a card'} cost ${c}${sourceText(sources[i])}`]));
  return ` (${parts.join('; ')})`;
};

// Where a card was played (#1606): " at Bajor" for a ship row or an away team, " on Data" for a card,
// " to" the crew or the core, and nothing for an event that resolves (#1727).
const playedPlaceText = (place: RecordPlace): string => {
  if (place.kind === 'shipRow' || place.kind === 'awayTeam') return ` at ${place.mission}`;
  if (place.kind === 'on') return ` on ${place.card}`;
  if (place.kind === 'resolving') return '';
  return ` to ${placeText(place)}`;
};

// The text of one move, with its verb: "played" when every card of it was a play, and "resolved" for
// the resolving event that goes to the discard pile (#1727) or the core (#1796), or is removed from the game (#1730).
const moveText = (move: RecordMove): { verb: 'played' | 'moved' | 'resolved'; text: string } => {
  // The landing of a held play (#2057), whose cost its held entry paid: "played Data at Bajor (cost paid)".
  const landed = move.paid === true ? playCostsOf(move) : null;
  if (landed && landed.every((c) => c !== null))
    return {
      verb: 'played',
      text: `${cardsText(move.cards)}${playedPlaceText(move.to)} (cost paid)${movedNamedText(move)}${movedEffectsText(move)}`,
    };
  const costs = moveCosts(move);
  if (costs && costs.every((c) => c !== null)) {
    return {
      verb: 'played',
      text: `${cardsText(move.cards)}${playedPlaceText(move.to)}${movedCostText(move)}${movedNamedText(move)}${movedEffectsText(move)}${warningsText(move.warnings)}`,
    };
  }
  if (move.from.kind === 'resolving' && move.to.kind === 'discard' && move.removedFromGame) {
    return { verb: 'resolved', text: `${cardsText(move.cards)}, and removed it from the game` };
  }
  // A core event with a "When you play this event" clause (#1796) goes to the core once resolved.
  if (move.from.kind === 'resolving' && (move.to.kind === 'discard' || move.to.kind === 'core')) {
    return { verb: 'resolved', text: `${cardsText(move.cards)}, and it went to ${placeText(move.to)}` };
  }
  return {
    verb: 'moved',
    text: `${cardsText(move.cards)} from ${placeText(move.from)} to ${destinationText(move)}${movedRangeText(move)}${movedCostText(move)}${move.removedFromGame ? ', and removed from the game' : ''}${movedNamedText(move)}${movedEffectsText(move)}${warningsText(move.warnings)}`,
  };
};

// The warnings of the play rules a move broke (#1821), "; unique: Data is already in play".
const warningsText = (warnings: unknown): string =>
  ruleWarningsIn(warnings)
    .map((w) => {
      const text = ruleWarningText(w);
      // "Unique: …" reads "unique: …"; a permission's warning starts with its card's title, which keeps its case.
      return `; ${ruleNamedFirst(w) ? text.charAt(0).toLowerCase() : text.charAt(0)}${text.slice(1)}`;
    })
    .join('');

const movedRangeText = (move: RecordMove): string => {
  const ranges = Array.isArray(move.range) ? move.range.filter((r) => r && typeof r.used === 'number' && typeof r.left === 'number') : [];
  if (!ranges.length || ranges.length !== move.cards.length) return '';
  if (ranges.length === 1) return ` (${rangeText(ranges[0])})`;
  return ` (${ranges.map((r, i) => `${move.cards[i] ?? 'a card'} ${rangeText(r)}`).join('; ')})`;
};

// The verb of each op of a resolved dilemma (#1587), and the phrase of its "already done" note.
const RESOLVE_OP_TEXT: Record<ResolveOp, string> = {
  stop: 'stopped',
  kill: 'killed',
  remove: 'removed from the game',
  brig: "sent to the bot's brig",
  takeCommand: 'taken command of by the bot',
  holdInCore: 'held in the core',
  returnToHand: 'returned to the hand',
  topOfDeck: 'put on top of the draw deck',
  join: "freed from the bot's brig",
};

// What a prevent of a dilemma's action did in its place (#2083, #2505): ", stopped instead", ", placed on Medical Teams
// instead". A stop that was the use's cost (#2458, `asCost`) is read among the costs, not here.
// Twist of Fate's (#2617): ", Invented Common killed instead". Future Enterprise's (#2868): ", removed from the game instead".
// Roga Danar's (#2961): ", put on top of the draw deck instead".
const preventedInstead = (prevented: { instead?: unknown; placedOn?: unknown; killedInstead?: unknown; asCost?: unknown }): string =>
  prevented.instead === 'stop' && prevented.asCost !== true
    ? ', stopped instead'
    : prevented.instead === 'placeOnThis'
      ? `, placed on ${typeof prevented.placedOn === 'string' ? prevented.placedOn : 'this event'} instead`
      : prevented.instead === 'killRandomPresent'
        ? `, ${Array.isArray(prevented.killedInstead) ? prevented.killedInstead.join(', ') : 'another personnel'} killed instead`
        : prevented.instead === 'remove'
          ? ', removed from the game instead'
          : prevented.instead === 'topOfDeck'
            ? ', put on top of the draw deck instead'
            : '';

const resolveNoteText = (note: ResolveNote): string =>
  note.kind === 'alreadyDone' ? `${note.done} of ${note.of} already ${RESOLVE_OP_TEXT[note.op]} by hand` : `${note.text} goes by the table`;

// "Worf has Integrity, Cunning or Strength > 6", "none has …", or "the selected personnel do not have …",
// the words of the Resolve preview's check (#1628).
const resolveCheckText = (check: ResolveCheck): string => {
  if (check.subject) return `${check.subject} ${check.all ? 'have' : 'do not have'} ${check.text}`;
  if (!check.met.length) return `none has ${check.text}`;
  return `${check.met.join(', ')} ${check.met.length === 1 ? 'has' : 'have'} ${check.text}`;
};

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

// The text of a dilemma's Resolve, after `head`: "Resolved Bynars' Password: stopped Data; it goes under …". With no
// nested use (#2069) it reads as before.
function dilemmaResolvedText(entry: DilemmaResolvedFields, head: string): string {
  const opsText = (ops: { op: ResolveOp; cards: string[] }[]) =>
    ops
      .filter((o) => o.cards.length)
      .map(({ op, cards }) => `${RESOLVE_OP_TEXT[op]} ${cardsText(cards)}`)
      .join(', ');
  const allOps = Array.isArray(entry.ops) ? entry.ops : [];
  const ops = opsText(allOps);
  const modifiers = typeof entry.modifiers === 'string' ? entry.modifiers : '';
  // An overcome over the spend (#1760): "Overcome: Stakoron II raised the cost past the spend".
  const overcome = typeof entry.overcome === 'string' ? `Overcome: ${entry.overcome}` : '';
  // Prevented and overcome (#1761): "prevented and overcome (<the card title>)".
  const prevented = typeof entry.prevented === 'string' ? `prevented and overcome (${entry.prevented})` : '';
  // Named at the mission (#1789): "named by <the card>, no effect".
  const returned = typeof entry.returned === 'string' ? `named by ${entry.returned}, no effect` : '';
  // The player's choice (#2077), before the effects: "chose Data". A dilemma that has applied nothing else reads it alone.
  const chose = isNames(entry.chosen) && entry.chosen.length ? [`chose ${cardsText(entry.chosen)}`] : [];
  // Its Consume (#2485), first: "consumed 2 from the dilemma pile".
  const consumed = typeof entry.consumed === 'number' && entry.consumed > 0 ? [`consumed ${entry.consumed} from the dilemma pile`] : [];
  const effects = prevented || returned || overcome || [ops, modifiers].filter(Boolean).join('; ') || (chose.length ? '' : 'no effect');
  // The steps of a kept roll (#1629): each selection, then each check, before the effects. An old
  // entry has none.
  const steps = [
    ...(Array.isArray(entry.selected) ? entry.selected.map((names) => `selected ${names.join(', ') || 'no personnel'}`) : []),
    ...(Array.isArray(entry.checks) ? entry.checks.map(resolveCheckText) : []),
  ];
  const went = [
    typeof entry.went === 'string' ? `it ${entry.went}` : '',
    typeof entry.added === 'string' ? `adds ${entry.added} on top of the stack` : '',
    typeof entry.restReturned === 'number' ? 'the rest of the stack returns to the dilemma pile' : '',
    typeof entry.restUnder === 'number' ? `the ${entry.restUnder} after it ${entry.restUnder === 1 ? 'goes' : 'go'} under the mission` : '',
  ]
    .filter(Boolean)
    .map((part) => `; ${part}`)
    .join('');
  const notes = entry.notes?.length ? ` (${entry.notes.map(resolveNoteText).join('; ')})` : '';
  // The use of a prevent that the Resolve took (#2140) reads as "prevented and overcome", not as a part.
  const uses = nestedPartsOf(entry).filter((u) => !(prevented && !isNestedAbilityUse(u)));
  // The uses between its actions (#2069): each segment of selections, checks and ops, then the use made after it.
  const at = (use: NestedAttemptAbilityUse | NestedTriggerUse | null) =>
    !use
      ? null
      : use.at && Array.isArray(use.at.ops) && isIndex(use.at.selected) && isIndex(use.at.checks)
        ? use.at
        : { ops: [], selected: 0, checks: 0 };
  const parts = uses.length
    ? [
        ...[...uses, null].flatMap((use, i) => {
          const from = at(uses[i - 1] ?? null) ?? { ops: [], selected: 0, checks: 0 };
          const to = at(use);
          const selected = Array.isArray(entry.selected)
            ? entry.selected.slice(from.selected, to?.selected).map((names) => `selected ${names.join(', ') || 'no personnel'}`)
            : [];
          const checked = Array.isArray(entry.checks) ? entry.checks.slice(from.checks, to?.checks).map(resolveCheckText) : [];
          const segment = opsText(
            allOps.map((o, k) => ({ op: o.op, cards: o.cards.slice(from.ops[k] ?? 0, to ? (to.ops[k] ?? 0) : undefined) })),
          );
          const used = !use ? [] : [isNestedAbilityUse(use) ? attemptAbilityUsedText(use) : triggerUsedText(use)];
          return [...selected, ...checked, ...(segment ? [segment] : []), ...used];
        }),
        ...[prevented || returned || overcome, modifiers].filter(Boolean),
      ]
    : [...steps, effects];
  return `${head}: ${[...consumed, ...chose, ...parts].filter(Boolean).join('; ')}${notes}${went}${warningsText(entry.warnings)}`;
}

// The optional offers the step of an entry declined (#3138), in the words of a Pass, before the step's own text:
// "Passed: <card>; <the step's text>".
export function logEntryText(entry: RecordEntry): string {
  const declined = Array.isArray(entry.declined?.cards) ? entry.declined.cards.filter((c) => typeof c === 'string' && c) : [];
  const own = ownEntryText(entry);
  return declined.length ? `Passed: ${declined.join(', ')}; ${own}` : own;
}

function ownEntryText(entry: RecordEntry): string {
  switch (entry.kind) {
    case 'draw': {
      const cost = typeof entry.cost === 'number' ? ` (cost ${entry.cost})` : '';
      if (entry.held)
        return `Spent ${entry.cost ?? 1} counter to draw a card from ${placeText({ kind: entry.from })}; the draw waits${warningsText(entry.warnings)}`;
      const drew = `drew a ${entry.from === 'drawDeck' ? 'card' : 'dilemma'} from ${placeText({ kind: entry.from })} into ${placeText({ kind: entry.to })}${cost}${warningsText(entry.warnings)}`;
      return entry.shuffled ? `Shuffled ${placeText({ kind: entry.from })}, then ${drew}` : capitalize(drew);
    }
    case 'move': {
      // Each run of moves of one verb shares it: "Moved A from …; B from …; played C at …".
      // A held play (#2057) is not in play yet: "Playing Data at Bajor (cost 3)".
      const moves = entry.moves
        .map(moveText)
        .map((m) => (entry.held === true && m.verb === 'played' ? { ...m, verb: 'playing' } : m))
        .map((m, i, all) => (i > 0 && all[i - 1].verb === m.verb ? m.text : `${m.verb} ${m.text}`));
      const shuffled = entry.shuffled ? `shuffled ${placeText(entry.shuffled)}` : null;
      const effect =
        entry.effectOf && isPlayEffectRecord(entry.effectOf.effect)
          ? `${entry.effectOf.card}: ${playEffectText(entry.effectOf.effect)}; `
          : '';
      const text = moves.length ? `${effect}${effect ? moves.join('; ') : capitalize(moves.join('; '))}` : '';
      if (!shuffled) return text;
      return text ? `${text}, then ${shuffled}` : capitalize(shuffled);
    }
    case 'selectedAgain':
      return `${entry.card}: ${entry.dilemma} selected again, and ${entry.card} went to the discard pile`;
    case 'pickReplaced':
      return `${entry.card}: replaced ${entry.from} with ${entry.to} in the selection of ${entry.dilemma}, and ${entry.card} went to the discard pile`;
    case 'cardNamed':
      return `${entry.card}${typeof entry.on === 'string' ? ` on ${entry.on}` : ''} named ${entry.named}`;
    case 'flip': {
      const byFace = (['up', 'down'] as const)
        .map((face) => ({ face, names: entry.cards.filter((c) => c.face === face).map((c) => c.name) }))
        .filter(({ names }) => names.length > 0)
        .map(({ face, names }) => `${cardsText(names)} face ${face}`);
      // The placed dilemmas' 3.g stops (#2185): "Turned Chula: Echoes face up; Chula: The Game stopped Data".
      const hooks = Array.isArray(entry.hooks) ? entry.hooks.map((h) => `${h.by} stopped ${cardsText(h.cards)}`) : [];
      return `Turned ${[...byFace, ...hooks].join('; ')}`;
    }
    case 'flipMission':
      return `Flipped ${entry.mission} to its ${entry.flipped ? 'back' : 'front'}`;
    case 'shuffle':
      return `Shuffled ${placeText(entry.place)}`;
    case 'reorder':
      return entry.zone === 'dilemmaStack' ? 'Reordered the dilemma stack' : `Reordered the top of ${placeText({ kind: entry.zone })}`;
    case 'stopped':
      return `${entry.stopped ? 'Stopped' : 'Unstopped'} ${cardsText(entry.cards)}`;
    case 'removedFromGame':
      return `${entry.removedFromGame ? 'Removed' : 'Returned'} ${cardsText(entry.cards)} ${entry.removedFromGame ? 'from' : 'to'} the game`;
    case 'missionCompleted': {
      const marked = `Marked ${entry.mission} ${entry.completed ? 'complete' : 'not complete'}`;
      const effect = entry.effect;
      if (!effect) return marked;
      // Cheron (#1828): "Completed Cheron Aid Planetary Recovery: 4 different species involved; scored 5 points".
      if (typeof effect.species === 'number' && entry.completed) {
        const scored =
          typeof effect.scored === 'number' && effect.scored > 0
            ? `scored ${effect.scored} ${effect.scored === 1 ? 'point' : 'points'}`
            : 'no points';
        return `Completed ${entry.mission}: ${effect.species} different species involved; ${scored}`;
      }
      // Ba'ku Planet (#1909): "Completed Ba'ku Planet Collect Metaphasic Particles: killed Vina, Kor; scored 10 points".
      if (Array.isArray(effect.killed) && effect.killed.length && entry.completed) {
        const scored =
          typeof effect.scored === 'number' && effect.scored > 0
            ? `; scored ${effect.scored} ${effect.scored === 1 ? 'point' : 'points'}`
            : '';
        return `Completed ${entry.mission}: killed ${cardsText(effect.killed.filter((n) => typeof n === 'string'))}${scored}`;
      }
      const moves = (effect.moves ?? [])
        .map(moveText)
        .map((m, i, all) => (i > 0 && all[i - 1].verb === m.verb ? m.text : `${m.verb} ${m.text}`));
      const parts = [
        ...(moves.length ? [moves.join('; ')] : []),
        ...(effect.shuffled ? [`shuffled ${placeText(effect.shuffled)}`] : []),
        ...(effect.flipped ? ['flipped it to its back'] : []),
        // A score of another condition (#1908): "Marked Moab IV complete, and scored 5 points".
        ...(typeof effect.scored === 'number' && effect.scored > 0
          ? [`scored ${effect.scored} ${effect.scored === 1 ? 'point' : 'points'}`]
          : []),
      ];
      return parts.length ? `${marked}, and ${parts.join(', then ')}` : marked;
    }
    case 'nextTurn':
      return `Started turn ${entry.turn}`;
    case 'openingHand':
      return `Drew the opening hand (${entry.count} ${entry.count === 1 ? 'card' : 'cards'})${
        Array.isArray(entry.grants) && entry.grants.length
          ? `; ${entry.grants.map((g) => `${g.title} +${g.amount} counters this turn`).join(', ')}`
          : ''
      }`;
    case 'segment':
      return `Went to ${entry.to === 'discard' ? 'discard' : 'orders'}`;
    case 'score':
      return `Score ${entry.delta > 0 ? '+' : ''}${entry.delta} (now ${entry.score})`;
    case 'attemptStarted':
      return `Attempted ${entry.mission}${entry.ship ? ` with ${entry.ship}` : ''}: ${attemptNumbersText(entry)}${warningsText(entry.warnings)}`;
    case 'attemptFailing':
      return `About to fail the attempt at ${entry.mission}`;
    case 'attemptEnded': {
      const ended = entry.failed
        ? `Failed the attempt at ${entry.mission}${typeof entry.refused === 'string' ? ` (${entry.refused})` : ''}${Array.isArray(entry.stopped) && entry.stopped.length ? `; stopped ${cardsText(entry.stopped)}` : ''}`
        : `Ended the attempt at ${entry.mission}`;
      const text = entry.moved?.length ? `${ended}, and moved ${cardsText(entry.moved)} under ${entry.mission}` : ended;
      return entry.discardSegment ? `${text}; began the Discard Excess Cards segment` : text;
    }
    case 'botAttempt': {
      const dilemmas = (n: number) => `${n} ${n === 1 ? 'dilemma' : 'dilemmas'}`;
      const text = `Attempted ${entry.mission}${entry.ship ? ` with ${entry.ship}` : ''}: ${attemptNumbersText(entry)}; the bot ${drewText(entry, dilemmas(entry.redrew ?? entry.drew))}${
        entry.redrew ? `, used ${redrawTitleOf(entry)} to return them and draw ${entry.drew} more,` : ''
      } and put ${entry.stacked} in the stack${entry.random ? ' at random' : ''}`;
      const returned = Array.isArray(entry.returned) ? entry.returned.length : (entry.returned ?? 0);
      return `${returned ? `${text}, and moved ${dilemmas(returned)} to the bottom of the dilemma pile` : text}${warningsText(entry.warnings)}`;
    }
    case 'botDrew': {
      const dilemmas = (n: number) => `${n} ${n === 1 ? 'dilemma' : 'dilemmas'}`;
      const text = `The bot ${drewText(entry, dilemmas(entry.redrew ?? entry.drew))} at ${entry.mission} (draw ${entry.draw}, spend ${entry.spend})${
        entry.redrew ? `, used ${redrawTitleOf(entry)} to return them and draw ${entry.drew} more,` : ''
      } and put ${entry.stacked} in the stack${entry.random ? ' at random' : ''}`;
      return entry.returned ? `${text}, and moved ${dilemmas(entry.returned)} to the bottom of the dilemma pile` : text;
    }
    case 'dilemmaResolved':
      return dilemmaResolvedText(entry, `Resolved ${entry.dilemma}`);
    case 'dilemmaContinued':
      return dilemmaResolvedText(
        entry,
        `Resolved ${typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'a dilemma'}, continued`,
      );
    case 'attemptPhase': {
      const text =
        entry.phase === 'face' ? `Started facing dilemmas at ${entry.mission}` : `Went back to the dilemma choice at ${entry.mission}`;
      return entry.returned?.length ? `${text}, and moved ${cardsText(entry.returned)} to the bottom of the dilemma pile` : text;
    }
    case 'chargeCorrected': {
      const source = typeof entry.source === 'string' && entry.source ? entry.source : '';
      // "Revealed Hogue (The New Resistance): a Dissident" (#1763).
      if (isRevealedCard(entry.revealed)) {
        return `Revealed ${entry.revealed.name}${source ? ` (${source})` : ''}: ${entry.revealed.dissident ? 'a Dissident' : 'not a Dissident'}`;
      }
      // "Destroyed Delivery Boy: charged Machinations 0 counters (was 2)" (#1713).
      if (isUsedCard(entry.used)) {
        return `${USED_VERBS[entry.used.effect]} ${entry.used.name}: charged ${entry.card ?? 'a card'} ${countersText(entry.to)} (was ${entry.from})`;
      }
      // " (Tacking Into the Wind, completed missions of the opponent: 2)" for a counted choice (#1695).
      const what = typeof entry.counted === 'string' && entry.counted ? `, ${entry.counted.toLowerCase()}` : '';
      const counted = source && isIndex(entry.count) ? `${what}: ${entry.count}` : '';
      // "Discarded A, B and C from the top of the draw deck: charged Type III Galor 4 counters (was 6)" (#1744).
      const discarded = Array.isArray(entry.discarded) ? entry.discarded.filter((n) => typeof n === 'string') : [];
      if (discarded.length) {
        return `Discarded ${cardsText(discarded)} from the top of the draw deck: charged ${entry.card ?? 'a card'} ${countersText(entry.to)} (was ${entry.from})${
          source ? ` (${source})` : ''
        }`;
      }
      // ", named Wavefront" for a choice that names a dilemma (#1761).
      const named = typeof entry.named === 'string' && entry.named ? `, named ${entry.named}` : '';
      return `Charged ${entry.draw ? 'a draw' : (entry.card ?? 'a card')} ${countersText(entry.to)} (was ${entry.from})${
        source ? ` (${source}${counted}${named})` : ''
      }`;
    }
    case 'counterLimit': {
      const text = `et this turn's counters to ${entry.limit}${typeof entry.source === 'string' && entry.source ? ` (${entry.source})` : ''}`;
      // "Stopped Data, Kira Nerys (2 affiliations): set this turn's counters to 9 (Common Purpose)" (#1712).
      const stopped = Array.isArray(entry.stopped) ? entry.stopped.filter((n) => typeof n === 'string') : [];
      if (!stopped.length) return `S${text}`;
      const n = isIndex(entry.affiliations) ? entry.affiliations : null;
      return `Stopped ${stopped.join(', ')}${n !== null ? ` (${n} ${n === 1 ? 'affiliation' : 'affiliations'})` : ''}: s${text}`;
    }
    case 'eventsDownloaded': {
      // "Downloaded Ferengi Tradition and At What Cost? (K'mtar), then shuffled the draw deck" (#1762).
      const names = downloadedCards(entry).map((c) => c.name);
      const source = typeof entry.source === 'string' && entry.source ? ` (${entry.source})` : '';
      return `Downloaded ${names.length ? cardsText(names) : 'no card'}${source}, then shuffled the draw deck`;
    }
    case 'discountDismissed':
      return `Dismissed the discount of ${typeof entry.source === 'string' && entry.source ? entry.source : 'a card'}`;
    case 'playCancelled':
      return `Cancelled playing ${typeof entry.card === 'string' && entry.card ? entry.card : 'a card'}${
        entry.returnedTo === 'discard' ? ', and it went back to the discard pile' : ''
      }`;
    case 'resolveDrew': {
      // "Drew 4 cards (These Are The Voyages, Data cost 4)" (#1739).
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'an event';
      const personnel =
        typeof entry.personnel === 'string' && entry.personnel && isIndex(entry.personnelCost)
          ? `, ${entry.personnel} cost ${entry.personnelCost}`
          : '';
      return `Drew ${n} ${n === 1 ? 'card' : 'cards'} (${event}${personnel})`;
    }
    case 'resolveBottom': {
      // "Put 3 cards on the bottom of the draw deck, and These Are The Voyages went to the discard pile".
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      return n > 0
        ? `Put ${n} ${n === 1 ? 'card' : 'cards'} on the bottom of the draw deck, and ${event} ${eventWent(entry)}`
        : `${event} ${eventWent(entry)}`;
    }
    case 'resolveDiscardDraw': {
      // "Discarded Tricorder, drew 2 cards, and Days of Atonement went to the discard pile" (#1745).
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      const discarded = typeof entry.discarded === 'string' && entry.discarded ? entry.discarded : 'a card';
      return `Discarded ${discarded}, drew ${n} ${n === 1 ? 'card' : 'cards'}, and ${event} ${eventWent(entry)}`;
    }
    case 'resolveDownloaded': {
      // "Downloaded Data (Second Edition), shuffled the draw deck, drew 1 card, and Second Edition went to the
      // discard pile" (#1746), with no draw clause for a personnel that is not [AU].
      const n = isIndex(entry.count) ? entry.count : 0;
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      const personnel = typeof entry.personnel === 'string' && entry.personnel ? entry.personnel : 'a personnel';
      const drew = n > 0 ? `, drew ${n} ${n === 1 ? 'card' : 'cards'}` : '';
      return `Downloaded ${personnel} (${event}), shuffled the draw deck${drew}, and ${event} ${eventWent(entry)}`;
    }
    case 'resolveExchanged': {
      // "Exchanged Danara Pel for Motura, and Vidiian Organ Bank went to the discard pile" (#1765): the hand's
      // personnel first, the table's second.
      const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
      const fromHand = typeof entry.fromHand === 'string' && entry.fromHand ? entry.fromHand : 'a personnel';
      const fromTable = typeof entry.fromTable === 'string' && entry.fromTable ? entry.fromTable : 'a personnel';
      // The Crossing (#1826): "Replaced Archer with Reed, Archer went to the discard pile, and The Crossing went
      // to the discard pile".
      if (entry.replaced === true)
        return `Replaced ${fromTable} with ${fromHand}, ${fromTable} went to the discard pile, and ${event} ${eventWent(entry)}`;
      return `Exchanged ${fromHand} for ${fromTable}, and ${event} ${eventWent(entry)}`;
    }
    case 'effectStep':
      return effectStepEntryText(entry);
    case 'missionSpend': {
      // "Spent 1 counter at Invented Planet, and drew 2 cards", "Spent 3 counters at Invented Planet, and downloaded
      // Korrd Obsolete Consul into its away team".
      const spent = `Spent ${countersText(isIndex(entry.cost) ? entry.cost : 0)} at ${entry.mission}`;
      const clauses = missionSpendRecords(entry).flatMap(missionSpendClauses);
      return clauses.length ? `${spent}, and ${clauses.join(', and ')}` : spent;
    }
    case 'orderUsed':
      return orderUsedText(entry);
    case 'orderEffect': {
      const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
      return `${card}'s order: ${isPlayEffectRecord(entry.effect) ? orderStepsText(entry.effect) : 'no effect'}`;
    }
    case 'triggerUsed':
      return triggerUsedText(entry);
    case 'triggerEffect': {
      const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
      return `${card}: ${isPlayEffectRecord(entry.effect) ? playEffectText(entry.effect) : 'no effect'}`;
    }
    case 'stateEffect':
      // Kes Curious Ocampa (#3099): "Kes Curious Ocampa: while you command a completed planet mission, placed Kes Curious
      // Ocampa in the discard pile".
      return `${entry.card}: while ${entry.condition}, ${isPlayEffectRecord(entry.effect) ? playEffectText(entry.effect) : 'no effect'}`;
    case 'attemptAbilityUsed':
      return attemptAbilityUsedText(entry);
    case 'attemptAbilityEffect':
      // The change of an attempt ability from the hand after the window of its play (#2675), as its use's text without
      // the play: "Relative Dimensions: made Data Integrity +4 … until the end of this mission attempt".
      return entry.noChange === true
        ? `${typeof entry.card === 'string' && entry.card ? entry.card : 'a card'}: no change, its target had left`
        : attemptAbilityUsedText(entry);
    case 'triggerSkipped':
      return `Skipped ${typeof entry.card === 'string' && entry.card ? entry.card : 'a card'}`;
    case 'triggersPassed': {
      const cards = Array.isArray(entry.cards) ? entry.cards.filter((c) => typeof c === 'string' && c) : [];
      return cards.length ? `Passed: ${cards.join(', ')}` : 'Passed';
    }
    case 'playEffect': {
      // "Enabran Tain: discarded Tricorder and Phaser" (#1800).
      const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
      return `${card}: ${isPlayEffectRecord(entry.effect) ? playEffectText(entry.effect) : 'no effect'}`;
    }
  }
}

// "1 counter", "3 counters".
const countersText = (n: number): string => `${n} ${n === 1 ? 'counter' : 'counters'}`;

// The rulebook names of the segments of a turn (#1605), the headings of the log.
export const TURN_SEGMENT_HEADINGS: Record<TurnSegment, string> = {
  playAndDraw: 'Play and Draw Cards',
  orders: 'Execute Orders',
  discard: 'Discard Excess Cards',
};

export interface LogSegmentGroup {
  segment: TurnSegment;
  entries: RecordEntry[];
}

// The entries of each turn, oldest first, and within a turn each run of entries of one segment
// (#1605).
export function logByTurn(log: RecordEntry[]): { turn: number; entries: RecordEntry[]; segments: LogSegmentGroup[] }[] {
  const groups: { turn: number; entries: RecordEntry[]; segments: LogSegmentGroup[] }[] = [];
  for (const entry of log) {
    const segment = entrySegment(entry);
    let last = groups[groups.length - 1];
    if (!last || last.turn !== entry.turn) {
      last = { turn: entry.turn, entries: [], segments: [] };
      groups.push(last);
    }
    last.entries.push(entry);
    const run = last.segments[last.segments.length - 1];
    if (run && run.segment === segment) run.entries.push(entry);
    else last.segments.push({ segment, entries: [entry] });
  }
  return groups;
}

export interface SegmentCounters {
  cards: number;
  draws: number;
}

// The counters the entries of one play and draw segment charged (#1606): the printed costs of the
// cards played and the draws at 1. Null when nothing charged, so no total shows. It is derived from
// the entries alone, so an undo, which drops an entry, takes its cost off the total.
export function segmentCounters(entries: RecordEntry[]): SegmentCounters | null {
  let cards = 0;
  let draws = 0;
  let charged = false;
  for (const entry of entries) {
    if (entry.kind === 'draw' && typeof entry.cost === 'number') {
      draws += entry.cost;
      charged = true;
    }
    // A mission's spend (#1754): one that draws buys draws, any other a card.
    if (entry.kind === 'missionSpend' && typeof entry.cost === 'number') {
      if (missionSpendRecords(entry).some((s) => s.step === 'draw')) draws += entry.cost;
      else cards += entry.cost;
      charged = true;
    }
    if (entry.kind === 'move') {
      for (const move of entry.moves) {
        for (const cost of moveCosts(move) ?? []) {
          if (cost === null) continue;
          cards += cost;
          charged = true;
        }
      }
    }
  }
  return charged ? { cards, draws } : null;
}

// "7 counters: 6 on cards, 1 on draws".
export const segmentCountersText = ({ cards, draws }: SegmentCounters): string => {
  return `${countersText(cards + draws)}: ${cards} on cards, ${draws} on draws`;
};

// The total line of a segment of the log, only for a play and draw segment that charged counters.
export function segmentTotalText(segment: TurnSegment, entries: RecordEntry[]): string | null {
  if (segment !== 'playAndDraw') return null;
  const counters = segmentCounters(entries);
  return counters ? segmentCountersText(counters) : null;
}

export const EMPTY_LOG_TEXT = 'Nothing has happened yet.';

// The whole log as plain text for the clipboard: a "Turn N" line, then under it each segment's
// heading and one line per entry.
export function gameLogText(log: RecordEntry[]): string {
  if (log.length === 0) return EMPTY_LOG_TEXT;
  return logByTurn(effectiveRecord(log))
    .map(({ turn, segments }) =>
      [
        `Turn ${turn}`,
        ...segments.flatMap(({ segment, entries }) => {
          const total = segmentTotalText(segment, entries);
          return [TURN_SEGMENT_HEADINGS[segment], ...(total ? [total] : []), ...entries.map((e) => `- ${logEntryText(e)}`)];
        }),
      ].join('\n'),
    )
    .join('\n\n');
}

const eventWent = (entry: { removed?: unknown }): string =>
  entry.removed === true ? 'was removed from the game' : 'went to the discard pile';

// The words of one record of a mission's spend, after "Spent 1 counter at …, and": "drew 2 cards", "downloaded Korrd
// Obsolete Consul into its away team". Its shuffle and a skipped stage add none.
function missionSpendClauses(s: EffectStepRecord): string[] {
  if ('skipped' in s) return [];
  if (s.step === 'draw') return [`drew ${cardsCountText(s.count)}`];
  if (s.step === 'download')
    return [
      `downloaded ${s.cards.length ? cardsText(s.cards) : 'a card'}${typeof s.placed === 'string' && s.placed ? ` ${s.placed}` : ''}`,
    ];
  if (s.step === 'shuffle') return [];
  return effectStageClauses(s);
}

const cardsCountText = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;

// An examine that puts the cards back (#2017): "examined 2 cards, put 2 back on top", "examined 1 card, placed it on
// the bottom", "examined no card".
function examineReplaceClauses(examined: number, top: number, bottom: number, taken: string[] = []): string[] {
  const back = (n: number) => (examined === 1 ? 'it' : `${n}`);
  return [
    `examined ${examined ? cardsCountText(examined) : 'no card'}`,
    // A take before the rest goes back on top (#2439, Cardassian Protectorate).
    ...(taken.length ? [`took ${cardsText(taken)} into hand`] : []),
    ...(top ? [`put ${back(top)} back on top`] : []),
    ...(bottom ? [`placed ${back(bottom)} on the bottom`] : []),
  ];
}

// The words of a skipped stage whose record name is no word of the table's.
const SKIPPED_WORDS: Partial<Record<EffectStepRecord['step'], string>> = {
  combatResult: 'result of the combat',
  combatEnd: 'end of the combat',
  fromDiscard: 'move from the discard pile',
};

// The text of one stage of an effect (#1863), its clauses in order: the stage's own, then its tail. `event` names
// the resolving event whose stage it is, for the words of its entries, "Drew 4 cards (Miracle Working)".
function effectStageClauses(s: EffectStepRecord, event?: string): string[] {
  if ('skipped' in s) return [`skipped the ${SKIPPED_WORDS[s.step] ?? s.step}`];
  const shuffled = s.step === 'download' ? s.shuffled !== false : s.shuffled === true;
  const own: string[] = (() => {
    switch (s.step) {
      case 'draw': {
        const personnel =
          typeof s.personnel === 'string' && s.personnel && isIndex(s.personnelCost) ? `${s.personnel} cost ${s.personnelCost}` : '';
        const why = event ? ` (${event}${personnel ? `, ${personnel}` : ''})` : personnel ? ` (${personnel})` : '';
        // "Choose none" of a "may" draw (#2365).
        if (s.noneChosen === true) return [`chose no card${why}`];
        // Quantum Incursions (#2569): the set-aside cards are counted, as a draw names none.
        if (isIndex(s.setAside))
          return s.setAside
            ? [
                `set aside ${cardsCountText(s.setAside)}`,
                `drew ${cardsCountText(s.count)}`,
                `put the ${s.setAside === 1 ? 'card' : 'cards'} set aside on top of the draw deck`,
              ]
            : ['set aside no card'];
        return [`drew ${cardsCountText(s.count)}${why}`, ...(s.botNoEffect === true ? ["the bot's draw has no effect"] : [])];
      }
      case 'discard':
        return [`discarded ${s.cards.length ? cardsText(s.cards) : 'no card'}`];
      case 'bottom':
        return s.count > 0 ? [`put ${cardsCountText(s.count)} on the ${s.top ? 'top' : 'bottom'} of the draw deck`] : [];
      case 'examine':
        // Tampering With Time (#2567): the bot's dilemmas counted, never named (#1561).
        if (s.dilemmaPile)
          return [
            `examined the ${s.dilemmaPile} ${cardsCountText((s.top ?? 0) + s.bottom)} of the dilemma pile`,
            ...(s.top ? [`put ${s.top} on top`] : []),
            ...(s.bottom ? [`placed ${s.bottom} on the bottom`] : []),
          ];
        // Areel Shaw (#3089): the rest shuffled into the deck, which the shuffle's own clause says.
        if (s.shuffledIn && isIndex(s.top))
          return [
            `examined ${cardsCountText(s.taken.length + s.top)}`,
            `took ${s.taken.length ? cardsText(s.taken) : 'no card'} into hand`,
          ];
        // Hikaru Sulu (#3089): "examined 4 cards of the top and the bottom of the draw deck".
        if (s.andBottom && isIndex(s.top))
          return [`examined ${cardsCountText(s.top)} of the top and the bottom of the draw deck`, `put ${s.top} on top`];
        if (isIndex(s.top)) return examineReplaceClauses(s.taken.length + s.top + s.bottom, s.top, s.bottom, s.taken);
        // You Could Be Invaluable (#2619): "revealed A, B, C and D", then the take. Cryptic Revelation (#2619): "removed C
        // from the game".
        return [
          ...(isNames(s.revealed) ? [`revealed ${s.revealed.length ? cardsText(s.revealed) : 'no card'}`] : []),
          `took ${s.taken.length ? cardsText(s.taken) : 'no card'}, placed ${s.bottom} on the bottom`,
          ...(isNames(s.removed) && s.removed.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
        ];
      case 'download': {
        const what = typeof s.copyOf === 'string' && s.copyOf ? s.copyOf : s.cards.length ? cardsText(s.cards) : 'no card';
        // Kreetassa (#2175): "placed Ritual A in the core, discarded Ritual B".
        const discarded = typeof s.discarded === 'string' && s.discarded ? s.discarded : '';
        const placed = typeof s.placed === 'string' && s.placed ? `placed ${discarded ? s.cards[0] : 'it'} ${s.placed}` : '';
        // Call of the Nagus (#2538): "selected for the opponent, placed A beneath Ferenginar, placed C into the hand".
        const each = Array.isArray(s.placeEach)
          ? s.placeEach.flatMap((p, i) => (typeof p === 'string' && s.cards[i] ? [`placed ${s.cards[i]} ${p}`] : []))
          : [];
        // One-Upsmanship (#2603): "downloaded A, placed it back into the draw deck, shuffled the draw deck".
        const placedFirst = s.placed === BACK_INTO_THE_DRAW_DECK;
        return [
          `downloaded ${what}${event ? ` (${event})` : ''}`,
          ...(placed && placedFirst ? [placed] : []),
          ...(shuffled ? ['shuffled the draw deck'] : []),
          ...(s.forOpponent === true ? ['selected for the opponent'] : []),
          ...(placed && !placedFirst ? [placed] : []),
          ...(discarded ? [`discarded ${discarded}`] : []),
          ...each,
        ];
      }
      case 'revealHand':
        return [
          s.cards.length ? `revealed the hand: ${cardsText(s.cards)}` : 'revealed an empty hand',
          // Benjamin Finney Bitter Records Officer (#3090): the revealed personnel with the named skill.
          ...(s.toDeckTop
            ? [s.toDeckTop.length ? `put ${cardsText(s.toDeckTop)} on the top of the draw deck` : 'put no card on the top of the draw deck']
            : []),
        ];
      case 'revealTop':
        // B'Etor Ambitious Renegade (#2875): as many as the cost of an event of the core, and the cards taken.
        if (s.taken) {
          if (!s.cards.length)
            return [s.byCostOf ? `revealed no card for the cost of ${s.byCostOf}` : 'revealed no card: no event in the core'];
          const cards = `revealed the top of the draw deck for the cost of ${s.byCostOf}: ${cardsText(s.cards)}`;
          return [cards, s.taken.length ? `took ${cardsText(s.taken)} into hand` : 'took none'];
        }
        // Edward Jellico Brusque Martinet (#3053): the revealed cards of a test discarded.
        if (s.discarded) {
          if (!s.cards.length) return ['revealed no card: the draw deck is empty'];
          return [
            `revealed the top of the draw deck: ${cardsText(s.cards)}`,
            s.discarded.length ? `discarded ${cardsText(s.discarded)}` : 'discarded none',
          ];
        }
        return [s.cards.length ? `revealed the top of the draw deck: ${cardsText(s.cards)}` : 'revealed no card: the draw deck is empty'];
      case 'shuffle':
        return isIndex(s.hand) ? [`shuffled ${cardsCountText(s.hand)} of the hand into the draw deck`] : [];
      case 'score': {
        const n = Math.abs(s.points);
        return [`${s.points < 0 ? 'lost' : 'scored'} ${n} ${n === 1 ? 'point' : 'points'}`];
      }
      // Combat (#2649): "began combat at Moab IV, involving Lupaza", "won the combat, 12 to 9", "stopped Lupaza". A win
      // with a part done by hand (#2676): "won the combat, 12 to 9: by hand, randomly kill an opponent's personnel involved".
      // An engagement (#2650): "began an engagement at Moab IV with I.K.S. Lukara (Weapons +1), involving Worf", "won the
      // engagement, 9 to 7", "engagement ended: stopped I.K.S. Lukara and Worf".
      case 'combat':
        return [
          s.ships
            ? `began an engagement at ${s.mission} with ${s.ship ?? 'a ship'}${s.weapons ? ` (Weapons +${s.weapons})` : ''}${
                s.cards.length ? `, involving ${cardsText(s.cards)}` : ''
              }`
            : `began combat at ${s.mission}${s.ship ? ` with the crew of ${s.ship}` : ''}, involving ${cardsText(s.cards)}`,
        ];
      case 'combatResult': {
        const what = s.engagement ? 'engagement' : 'combat';
        const byHandText = s.byHand ? `: by hand, ${s.byHand}` : '';
        // The additions to the total (#2655): "won the combat, 11 to 9 (6 added to the total)".
        const addedText = s.added ? ` (${s.added} added to the total)` : '';
        return [
          s.result === 'prevented' && s.by
            ? `${s.by} prevented the ${what}`
            : s.result === 'prevented'
              ? `the opponent prevented the ${what}, ${s.total} to ${s.opponent}${addedText}: no winner${
                  s.returned?.length ? `; returned ${cardsText(s.returned)} to hand` : ''
                }`
              : s.result === 'tied'
                ? `tied the ${what}, ${s.total} to ${s.opponent}${addedText}: no winner${byHandText}`
                : `${s.result === 'won' ? 'won' : 'lost'} the ${what}, ${s.total} to ${s.opponent}${addedText}${byHandText}`,
        ];
      }
      case 'combatEnd': {
        const what = s.engagement ? 'engagement' : 'combat';
        return [s.cards.length ? `${what} ended: stopped ${cardsText(s.cards)}` : `${what} ended: stopped no one`];
      }
      // The engagement in progress prevented by the player's own card (#3069).
      case 'preventEngagement':
        return [`prevented the engagement at ${s.mission}`];
      // A join (#2726): "I.K.S. Hegh'ta joined the engagement at Moab IV, with Kurn and Worf aboard".
      case 'join':
        return [`${s.ship} joined the engagement at ${s.mission}${s.cards.length ? `, with ${cardsText(s.cards)} aboard` : ''}`];
      case 'stopUsers':
        return [s.cards.length ? `stopped ${cardsText(s.cards)}` : 'stopped no one'];
      case 'lose':
        if ('subtract' in s) return [`subtracted ${s.subtract} from the requirements of ${s.mission}`];
        return [
          s.cards.length
            ? `${cardsText(s.cards)} cannot use abilities, attributes and skills until the end of the turn`
            : 'named no personnel in play',
        ];
      case 'forbid':
        if ('mission' in s) return [`${s.mission} cannot be attempted again this turn`];
        if (s.beginCombat) return ['no other combat or engagement can begin this turn'];
        if (s.randomSelection)
          return [
            s.cards.length
              ? `${cardsText(s.cards)} excluded from random selections until the end of the mission attempt`
              : 'named no personnel in play',
          ];
        return [
          s.cards.length
            ? `${cardsText(s.cards)} cannot be ${s.kill ? 'killed or stopped' : 'stopped'}${s.byAnything ? '' : ' by dilemmas'} until the end of the turn`
            : 'named no personnel in play',
        ];
      case 'fromBotBrig':
        return [
          s.cards.length && s.ship
            ? `took ${cardsText(s.cards)} from the opponent's brig aboard ${s.ship}`
            : "took no one from the opponent's brig",
        ];
      case 'flipMission':
        return [`flipped ${s.mission} to its ${s.flipped ? 'back' : 'front'}`];
      case 'beginSegment':
        return [`began the Discard Excess Cards segment${s.handLimit === 'any' ? ', keeping any number of cards in hand' : ''}`];
      case 'flipPile':
        return [`flipped the dilemma pile over (${cardsCountText(s.count)})`];
      // Monac Shipyards Honor the Fallen (#2823): "restored the Range U.S.S. Defiant used this turn".
      case 'restoreRange':
        return [
          s.ships.length ? `restored the Range ${cardsText(s.ships)} used this turn` : 'restored no Range: no ship used any this turn',
        ];
      // Kes Getting Back (#2982): the attempt ended, its stack back in the dilemma pile.
      case 'endAttempt':
        return s.mission
          ? [
              `ended the mission attempt at ${s.mission}${s.returned.length ? `, returning ${cardsText(s.returned)} to the dilemma pile` : ''}`,
            ]
          : ['ended no mission attempt'];
      // Kortar Slayer of Gods (#2912): "may play up to 2 Klingon personnel from the discard pile as if in hand: Worf, Kurn".
      case 'playAsIfInHand':
        return [
          s.cards.length
            ? `may play ${s.upTo > 1 ? 'up to ' : ''}${s.upTo} ${s.testText} from the discard pile as if in hand: ${cardsText(s.cards)}`
            : `has no ${s.testText} in the discard pile to play`,
        ];
      case 'exchange':
        // The Crossing (#1826): "Replaced Archer with Reed, Archer went to the discard pile".
        return s.replaced === true
          ? [`replaced ${s.fromTable} with ${s.fromHand}`, `${s.fromTable} went to the discard pile`]
          : [`exchanged ${s.fromHand} for ${s.fromTable}`];
      case 'choose':
        // A Royal Welcome (#2698): "named Medical for the opponent".
        return [s.forOpponent === true ? `named ${s.skill} for the opponent` : `chose ${s.skill}`];
      case 'affiliation':
        // "Mitena Haro Planted Observer became Bajoran", or, with none to pick, her printed affiliation again.
        return [s.affiliation ? `${s.card} became ${affiliationLabel(s.affiliation)}` : `${s.card} became no other affiliation`];
      case 'removeDamage':
        // "removed Crippling Attack from U.S.S. Voyager to the bottom of the dilemma pile"
        if (s.card)
          // Emergency Repairs (#2623): "removed Invented Damage from U.S.S. Voyager from the game".
          return [
            s.to === 'removed'
              ? `removed ${s.card} from ${s.ship} from the game`
              : `removed ${s.card} from ${s.ship} to ${s.to === 'dilemmaPile' ? 'the bottom of the dilemma pile' : 'the discard pile'}`,
          ];
        if (s.from) return [`removed no Damage card from ${s.from}`];
        return [s.ship ? `found no Damage card on ${s.ship}` : 'removed no Damage card (not aboard a ship)'];
      case 'name':
        return [`named ${s.named}`];
      case 'unstop':
        return [`unstopped ${s.cards.length ? cardsText(s.cards) : 'no one'}`];
      case 'kill':
        // Flaw in the Plan's order (#2696): "killed Invented Officer and Invented Medic".
        return [`killed ${s.cards.length ? cardsText(s.cards) : 'no one'}`];
      case 'killRandom':
        return [`killed ${s.cards.length ? cardsText(s.cards) : 'no one'} at random`];
      case 'fromDiscard':
        if (s.fromDeck)
          return [
            s.cards.length
              ? `exchanged ${cardsText(s.cards)} of the discard pile with ${cardsText(s.fromDeck)} of the draw deck`
              : 'exchanged no card',
          ];
        if (s.fromBotBrig?.length) return [`took ${cardsText(s.fromBotBrig)} from the opponent's brig into hand`];
        // Susan Khouri Humane Caregiver (#3053): a card on an event of the core, returned to its owner's hand.
        if (s.fromEvent !== undefined)
          return [s.cards.length ? `returned ${cardsText(s.cards)} from ${s.fromEvent} to its owner's hand` : 'returned no card to hand'];
        // Warp Speed Transfer (#2674): a personnel from aboard a ship.
        if (s.to === 'attempt' && s.fromShip !== undefined)
          return [
            s.cards.length
              ? `placed ${cardsText(s.cards)} from ${s.fromShip} in the mission attempt`
              : 'placed no personnel in the mission attempt',
          ];
        // Jeremiah Hayes Diligent Major (#2982): the trigger's own personnel from another mission.
        if (s.to === 'attempt' && s.fromMission !== undefined)
          return [
            s.cards.length
              ? `placed ${cardsText(s.cards)} from ${s.fromMission} in the mission attempt`
              : 'placed no personnel in the mission attempt',
          ];
        if (s.to === 'attempt')
          return [
            s.cards.length
              ? `placed ${cardsText(s.cards)} from ${s.fromBeneath ? `beneath ${s.fromBeneath}` : 'the discard pile'} in the mission attempt`
              : `placed no card from ${s.fromBeneath ? `beneath ${s.fromBeneath}` : 'the discard pile'}`,
          ];
        // Benjamin Sisko Man of Two Worlds (#2879): the cards removed from the game, back in the discard pile.
        if (s.to === 'discardPile')
          return [
            s.cards.length
              ? `placed ${cardsText(s.cards)} removed from the game in the discard pile`
              : 'placed no card removed from the game in the discard pile',
          ];
        // Second Breakfast (#2657): drawn dilemmas back to the bottom of the dilemma pile.
        if (s.to === 'dilemmaPileBottom')
          return [
            s.cards.length ? `returned ${cardsText(s.cards)} to the bottom of the dilemma pile` : 'returned no dilemma to the dilemma pile',
          ];
        // Lustful Distraction (#2403): an event in play into the draw deck, which the shuffle after it shuffles.
        // Symbol of Devotion (#2619): a personnel from play on the bottom of the draw deck.
        if (s.fromPlay && s.to === 'deckBottom')
          return [s.cards.length ? `placed ${cardsText(s.cards)} from play on the bottom of the draw deck` : 'placed no card from play'];
        if (s.fromPlay)
          return [s.cards.length ? `placed ${cardsText(s.cards)} from play into the draw deck` : 'placed no event into the draw deck'];
        return [
          `took ${s.cards.length ? cardsText(s.cards) : 'no card'} from the discard pile ${s.to === 'hand' ? 'into hand' : s.to === 'deckTop' ? 'onto the top of the draw deck' : s.to === 'deckBottom' ? 'onto the bottom of the draw deck' : 'into the draw deck'}`,
          // Emanations (#2439): the cards it prevented the take of.
          ...(s.prevented
            ? [
                `${s.prevented.by} prevented the take of ${cardsText(s.prevented.cards)} and placed ${s.prevented.cards.length > 1 ? 'them' : 'it'} on the bottom of the draw deck`,
              ]
            : []),
        ];
      case 'topOnThis':
        return [
          s.cards.length ? `placed ${cardsText(s.cards)} from the top of the draw deck on this card` : 'placed no card from the draw deck',
        ];
      case 'handOnThis':
        // Watch Dog's order (#2516): "placed Invented Interrupt from hand on Watch Dog".
        return [s.cards.length ? `placed ${cardsText(s.cards)} from hand on ${s.on ?? 'this card'}` : 'placed no card from hand'];
      case 'inPlayOnThis':
        // Holding Cell (#2696): "placed Invented Officer from play on Holding Cell".
        return [s.cards.length ? `placed ${cardsText(s.cards)} from play on ${s.on ?? 'this card'}` : 'placed no card from play'];
      case 'inPlayToDiscard':
        // Genesis Planet (#2857): "placed Invented Officer in the discard pile".
        return [s.cards.length ? `placed ${cardsText(s.cards)} in the discard pile` : 'placed no card in the discard pile'];
      case 'inPlayToDeck':
        // Katherine Pulaski Chief Medical Officer (#2880): "placed Invented Officer in the draw deck".
        // Eleven of Eighteen Augmentation Drone (#2950): "placed Invented Insight on the bottom of the draw deck".
        if (s.bottom)
          return [
            s.cards.length
              ? `placed ${cardsText(s.cards)} on the bottom of the draw deck`
              : 'placed no card on the bottom of the draw deck',
          ];
        return [s.cards.length ? `placed ${cardsText(s.cards)} in the draw deck` : 'placed no card in the draw deck'];
      case 'atHeadquarters': {
        // Common Ground (#2547): "placed Invented Officer from hand at Earth". Invasive Transporters (#2623): "placed
        // Invented Officer from play aboard Invented Ship at Invented Planet".
        const from = s.from === 'brig' ? 'the brig' : s.from === 'discardPile' ? 'the discard pile' : (s.from ?? 'hand');
        return [
          s.cards.length
            ? `placed ${cardsText(s.cards)} from ${from} ${s.ship ? `aboard ${s.ship}` : `at ${s.mission}`}${s.ship && s.mission ? ` at ${s.mission}` : ''}`
            : `placed no card from ${from}`,
        ];
      }
      case 'dilemmasBeneath':
        // A British Tar (#2644): "placed Invented Dilemma and Other Dilemma beneath Moab IV".
        return [
          s.mission && s.cards.length ? `placed ${cardsText(s.cards)} beneath ${s.mission}` : 'placed no dilemma beneath that mission',
        ];
      case 'cardsBeneath':
        // Obol, Kol (#2909): "placed Invented Card beneath Ferenginar".
        return [
          s.mission
            ? s.cards.length
              ? `placed ${cardsText(s.cards)} beneath ${s.mission}`
              : `placed no card beneath ${s.mission}`
            : 'placed no card, with no mission of that title to place it beneath',
        ];
      case 'beneath':
        return [
          s.mission
            ? `placed ${s.card} beneath ${s.mission}`
            : `kept ${s.card} where it was, with no mission of that title to place it beneath`,
        ];
      case 'destroy':
        // The event's own destroy (#2543): the entry's end says it, "and At What Cost? went to the discard pile".
        if ('thisEvent' in s) return [];
        return [`destroyed ${s.cards.length ? cardsText(s.cards) : 'no event'}`];
      case 'modify':
        // Preeminent Precision, Face Off (#2557): "made U.S.S. Defiant Range +2", "made Joret Dal attributes +1".
        return [modifiedText(s)];
      case 'return':
        // Rule of Acquisition #76 (#2553): "returned Rule of Acquisition #76 to hand".
        return [s.cards.length ? `returned ${cardsText(s.cards)} to hand` : s.atRandom ? 'returned no personnel' : 'returned no event'];
      case 'remove':
        // The event's own removal (#2545): the entry's end says it, "and Common Purpose was removed from the game".
        if ('thisEvent' in s) return [];
        // Bajoran Gratitude Festival (#2543): "removed Tricorder and Phaser of the discard pile from the game".
        // Frantic Probe (#2657): "removed Invented Wall of the dilemmas drawn from the game".
        if ('fromDiscard' in s && s.drawn)
          return [
            s.fromDiscard.length
              ? `removed ${cardsText(s.fromDiscard)} of the dilemmas drawn from the game`
              : 'removed no dilemma drawn from the game',
          ];
        // Warrior's Resolve (#2689): "removed Kurn at random of the discard pile from the game".
        if ('fromDiscard' in s && s.atRandom)
          return [
            s.fromDiscard.length
              ? `removed ${cardsText(s.fromDiscard)} at random of the discard pile from the game`
              : 'removed no card of the discard pile from the game',
          ];
        if ('fromDiscard' in s)
          return [
            s.fromDiscard.length
              ? `removed ${cardsText(s.fromDiscard)} of the discard pile from the game`
              : 'removed no card of the discard pile from the game',
          ];
        // Annexation Drone (#2457): "removed Annexation Drone from the game".
        if ('ownCard' in s) return [s.ownCard.length ? `removed ${cardsText(s.ownCard)} from the game` : 'removed no card from the game'];
        if ('cards' in s)
          return [
            s.cards.length
              ? `removed ${cardsText(s.cards)}, the top of the dilemma pile, from the game`
              : 'removed no dilemma from the game',
          ];
        return [`removed ${s.removed} from the game`];
      case 'place':
        return s.ship
          ? [
              `placed ${s.ship} at ${s.mission}`,
              ...(s.eventOnShip ? [`placed ${s.eventOnShip} on ${s.ship}`] : []),
              // Joaquin Superhuman Lieutenant (#3056): "(it becomes [NA])".
              ...(s.becomes ? [`${s.ship} becomes ${affiliationLabel(s.becomes)}`] : []),
            ]
          : ['placed no ship'];
      case 'takeDilemmas':
        // My Patience Has Limits (#2620): the count of the copies revealed, then the removed ones and the points lost.
        if (s.revealed !== undefined)
          return [
            `named ${s.named}`,
            `revealed ${s.revealed === 1 ? '1 copy' : `${s.revealed} copies`} in the bot's dilemma pile`,
            s.cards.length ? `removed ${cardsText(s.cards)} from the game` : 'removed no copy',
            ...(s.points !== undefined ? [`lost ${-s.points} ${s.points === -1 ? 'point' : 'points'}`] : []),
            "shuffled the bot's dilemma pile",
          ];
        return [
          `named ${s.named}`,
          s.cards.length
            ? s.removed
              ? `removed ${cardsText(s.cards)} from the game`
              : `placed ${cardsText(s.cards)} beneath ${s.mission}`
            : 'took no copy',
          "shuffled the bot's dilemma pile",
        ];
      case 'revealDilemmas':
        return [
          s.cards.length ? `revealed ${cardsText(s.cards)}` : 'revealed no dilemma',
          ...(s.removed.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
          // Field Studies (#2548): the dilemmas beneath its mission, and the rest left on top of the pile.
          // And Raise You (#2645): the revealed dilemmas stay on top of the pile, in the same order.
          ...(s.beneath !== undefined
            ? [s.beneath.length ? `placed ${cardsText(s.beneath)} beneath ${s.mission}` : 'placed no dilemma beneath a mission']
            : s.inPlace === true
              ? [
                  s.cards.length === 1
                    ? "left it on top of the bot's dilemma pile"
                    : "left them on top of the bot's dilemma pile in the same order",
                ]
              : ["shuffled the bot's dilemma pile"]),
        ];
      case 'option':
        return [
          `chose to ${s.text}`,
          ...(s.stopped?.length ? [`stopped ${cardsText(s.stopped)}`] : []),
          ...(s.revealed?.length ? [`revealed ${cardsText(s.revealed)} from the hand`] : []),
          ...(s.killed?.length ? [`killed ${cardsText(s.killed)}`] : []),
          ...(s.removed?.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
        ];
      case 'exchangeTop':
        if (s.hand)
          return [
            s.hand.length
              ? `shuffled the hand and put ${cardsText(s.hand)} on the bottom of the draw deck for as many cards from its bottom`
              : 'exchanged no card',
          ];
        return [s.card ? `put ${s.card} on top of the draw deck and took the top card into hand` : 'exchanged no card'];
      case 'attemptChange':
        return s.drawChange === undefined && s.spendChange === undefined ? ['changed no attempt'] : [];
      case 'exchangeDilemma':
        // "exchanged Command Decisions with Pinned Down from the top of the dilemma pile; Pinned Down is overcome beneath Bilana System"
        return [
          s.card
            ? `exchanged ${s.card} with ${s.took} from the top of the dilemma pile; ${s.took} is overcome beneath ${s.mission}`
            : 'exchanged no dilemma',
        ];
      case 'overcomeToPile':
        // "placed Command Decisions from beneath Bilana System on the bottom of the dilemma pile, face up"
        return [
          s.card ? `placed ${s.card} from beneath ${s.mission} on the bottom of the dilemma pile, face up` : 'found no overcome dilemma',
        ];
      case 'unchosenOnThis':
        return [
          s.cards.length
            ? `placed ${cardsText(s.cards)} on this event instead of beneath the dilemma pile`
            : 'placed no dilemma on this event',
        ];
      case 'examineUnchosen':
        return [`examined ${s.count === 1 ? 'the unchosen dilemma' : `${s.count} unchosen dilemmas`}`];
      case 'exchangeBeneath':
        // Ishka Moogie (#3042): "exchanged Quark from the top of the draw deck with Rom from beneath Ferenginar; Rom goes on
        // top of the draw deck"
        if (s.from === 'drawDeckTop')
          return [
            s.card
              ? `exchanged ${s.card} from the top of the draw deck with ${s.took} from beneath ${s.mission}; ${s.took} goes on top of the draw deck`
              : 'exchanged no card',
          ];
        // "exchanged Rule B from beneath Ferenginar with Rule A from the core; Rule A goes beneath it"
        return [
          s.card
            ? `exchanged ${s.card} from beneath ${s.mission} with ${s.took} from the core; ${s.took} goes beneath it`
            : 'exchanged no card',
        ];
      case 'exchangeDiscard':
        // Ke Hovath The Sirah (#3043): "exchanged Orb of Time from hand with Kira Nerys from the discard pile; Kira Nerys
        // goes into hand".
        if (s.into === 'hand')
          return [
            s.card ? `exchanged ${s.card} from hand with ${s.took} from the discard pile; ${s.took} goes into hand` : 'exchanged no card',
          ];
        // Borum Selfless Hero (#3043): "exchanged Borum with Kira Nerys from the discard pile; Kira Nerys takes his place
        // at Moab IV".
        if (s.into === 'play')
          return [
            s.card
              ? `exchanged ${s.card} with ${s.took} from the discard pile; ${s.took} takes that place at ${s.mission}`
              : 'exchanged no personnel',
            ...(s.removed?.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
          ];
        // "exchanged Worf with Kurn from the discard pile; Kurn joins the attempt at Moab IV" (#2955)
        return [
          s.card
            ? `exchanged ${s.card} with ${s.took} from the discard pile; ${s.took} joins the attempt at ${s.mission}`
            : 'exchanged no personnel',
        ];
      case 'exchangeFacedDilemma':
        // "exchanged Pinned Down with Wavefront from beneath Bilana System; Pinned Down goes beneath it"
        return [
          s.card ? `exchanged ${s.card} with ${s.took} from beneath ${s.mission}; ${s.card} goes beneath it` : 'exchanged no dilemma',
        ];
      case 'examineStack':
        return [`examined the dilemma stack (${s.count === 1 ? '1 dilemma' : `${s.count} dilemmas`})`];
      case 'unrevealedDilemma':
        // Before the reveal (#2186): "prevented and overcame Pinned Down before it was revealed; it goes under Bilana System".
        return [
          s.to === 'overcome'
            ? `prevented and overcame ${s.card} before it was revealed; it goes under ${s.mission}`
            : s.to === 'stackBottom'
              ? 'placed the dilemma about to be revealed on the bottom of the dilemma stack'
              : s.to === 'shuffleStack'
                ? 'shuffled and replaced the dilemma stack'
                : 'found no dilemma about to be revealed',
        ];
      case 'searchDilemmas':
        return s.card
          ? [
              `chose ${s.card}`,
              'shuffled the dilemma pile',
              s.toStack ? `placed ${s.card} on top of the dilemma stack` : `placed ${s.card} on top`,
            ]
          : ['found no dilemma', 'shuffled the dilemma pile'];
      // A record name of a saved game that the code no longer knows: no clause of its own, the tail still written.
      default:
        unhandledKind(s);
        return [];
    }
  })();
  // "draw −1", "spend +1", as `attemptChangeText` writes a mission's change.
  const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
  return [
    ...own,
    ...(isIndex(s.discardedTop) ? [`discarded ${cardsCountText(s.discardedTop)} from the top of the draw deck`] : []),
    ...(s.step !== 'download' && shuffled ? ['shuffled the draw deck'] : []),
    ...(isNames(s.discardedAtRandom)
      ? [`discarded ${s.discardedAtRandom.length ? cardsText(s.discardedAtRandom) : 'no card'} at random from hand`]
      : []),
    // Cardassian Outskirts (#2822): "placed Invented Rifle in the discard pile; scored 5 points".
    ...(typeof s.scored === 'number' ? [`scored ${s.scored} ${s.scored === 1 ? 'point' : 'points'}`] : []),
    // Warrior's Resolve's modify after its removal (#2689): "made I.K.S. Koraga Range +3, Weapons +3, Shields +3".
    // A Royal Welcome's (#2698): "made Invented Doctor attributes +1".
    ...(s.modified ? [modifiedText(s.modified)] : []),
    ...(s.dilemmaPileShuffled === true ? ['shuffled the dilemma pile'] : []),
    ...(isIndex(s.drew) ? [`drew ${cardsCountText(s.drew)}`] : []),
    ...(isIndex(s.drewDilemmas) ? [`drew ${s.drewDilemmas === 1 ? '1 dilemma' : `${s.drewDilemmas} dilemmas`}`] : []),
    ...(isNames(s.placedOnThis) && s.placedOnThis.length ? [`placed ${cardsText(s.placedOnThis)} on this card`] : []),
    // Zek The Grand Nagus (#3042): "placed Invented Card beneath Ferenginar".
    ...(s.placedBeneath ? [`placed ${cardsText(s.placedBeneath.cards)} beneath ${s.placedBeneath.mission}`] : []),
    // Rescue Captives (#2548): "placed Invented Ensign at Earth".
    ...(s.placedAtHeadquarters
      ? [
          s.placedAtHeadquarters.cards.length
            ? `placed ${cardsText(s.placedAtHeadquarters.cards)} from the opponent's brig ${
                s.placedAtHeadquarters.ship ? `aboard ${s.placedAtHeadquarters.ship}` : `at ${s.placedAtHeadquarters.mission}`
              }`
            : "placed no card from the opponent's brig",
        ]
      : []),
    ...(s.restoredRange?.length ? [`restored the Range ${cardsText(s.restoredRange)} used this turn`] : []),
    ...(s.flippedMission ? [`flipped ${s.flippedMission.mission} to its ${s.flippedMission.flipped ? 'back' : 'front'}`] : []),
    ...(Number.isInteger(s.drawChange) ? [`draw ${signed(s.drawChange!)}`] : []),
    ...(Number.isInteger(s.spendChange) ? [`spend ${signed(s.spendChange!)}`] : []),
  ];
}

// "drew 7 cards, then discarded Tricorder and Phaser", "skipped its play text", "drew 3 cards, then skipped the
// discard", with " (condition not met)" when its condition did not hold (#1800).
export function playEffectText(record: PlayEffectRecord): string {
  const taken = record.steps.filter((s) => !('skipped' in s));
  const skipped = record.steps.filter((s) => 'skipped' in s);
  const parts = record.steps.map((s) => effectStageClauses(s).join(', '));
  const text = !taken.length && skipped.length ? 'skipped its play text' : parts.join(', then ');
  return `${text}${record.condition === 'notMet' ? ' (condition not met)' : record.condition === 'unchecked' ? ' (condition not checked)' : ''}`;
}

// The text of a stage of a resolving event (#1863), in the words of the entries before it: "Discarded Tricorder,
// drew 2 cards, and Days of Atonement went to the discard pile", "Drew 4 cards (These Are The Voyages, Data cost 4)".
function effectStepEntryText(entry: Extract<RecordEntry, { kind: 'effectStep' }>): string {
  const event = typeof entry.event === 'string' && entry.event ? entry.event : 'the event';
  const clauses = isEffectStepRecord(entry.step) ? effectStageClauses(entry.step, event) : [];
  const text =
    entry.ended === true
      ? clauses.length
        ? `${clauses.join(', ')}, and ${event} ${eventWent(entry)}`
        : `${event} ${eventWent(entry)}`
      : clauses.join(', ');
  return capitalize(text);
}

// "; drew 7 cards, then discarded Tricorder and Phaser" after a play whose effect has a record (#1800), each
// card's own for a move of more than one card.
// ", naming Wavefront" after the placement of a card that named a card, in a save from before #2114 (#1789).
const movedNamedText = (move: RecordMove): string => (typeof move.named === 'string' && move.named ? `, naming ${move.named}` : '');

const movedEffectsText = (move: RecordMove): string =>
  moveEffects(move)
    .map((record, i) =>
      record && record.steps.length ? `; ${move.cards.length > 1 ? `${move.cards[i] ?? 'a card'}: ` : ''}${playEffectText(record)}` : '',
    )
    .join('');
// Every use nested in a dilemma's entry, in order: the attempt abilities and the trigger uses (#2076).
const nestedPartsOf = (entry: DilemmaResolvedFields): (NestedAttemptAbilityUse | NestedTriggerUse)[] =>
  Array.isArray(entry.uses) ? entry.uses.filter((u) => isNestedAbilityUse(u) || isNestedTriggerUse(u)) : [];

// The title of the card a `botAttempt` entry's redraw used: its `trigger`, or, for an entry from before #2113, the
// title of the `botDeck` row on `dilemmasDrawn`.
const redrawTitleOf = (entry: { trigger?: unknown }): string =>
  isBotDeckUse(entry.trigger)
    ? entry.trigger.title
    : (triggerRowsFor('dilemmasDrawn').find((r) => r.source === 'botDeck')?.title ?? 'a card');

// "drew 3 dilemmas", or, when a mission let the bot search its pile (#2907), "chose 3 dilemmas from its dilemma pile
// with Argratha (then shuffled it)".
const drewText = (entry: { chose?: unknown }, dilemmas: string): string =>
  typeof entry.chose === 'string' && entry.chose
    ? `chose ${dilemmas} from its dilemma pile with ${entry.chose} (then shuffled it)`
    : `drew ${dilemmas}`;

// "drew 3 cards", "drew 1 card, then discarded Tricorder", "skipped the draw".
function orderStepsText(record: PlayEffectRecord): string {
  return record.steps.map((s) => effectStageClauses(s).join(', ')).join(', then ');
}

// The words of what a cost did, for an order or an attempt ability (#1957): "discarded Hideki Class", "placed Tasha
// Yar on it".
// A cost of several parts (#2012) names each part in the order it was paid, "placed Three of Nine on the bottom of
// the draw deck, discarded A, B, C and D from the top of the draw deck".
function costRecordParts(record: OrderCostRecord | undefined): string[] {
  const cost = record && typeof record === 'object' ? record : {};
  if (Array.isArray(cost.parts)) return cost.parts.flatMap((p) => costPartRecordParts(p));
  return costPartRecordParts(cost);
}

// The option of a part with options (#2016) follows its discard: "discarded Leeta and Modern Galor (two [TN] cards)".
function costPartRecordParts(record: OrderCostRecord | undefined): string[] {
  const cost = record && typeof record === 'object' ? record : {};
  const option = typeof cost.option === 'string' && cost.option ? ` (${cost.option})` : '';
  return [
    ...(isNames(cost.discarded) && cost.discarded.length ? [`discarded ${cardsText(cost.discarded)}${option}`] : []),
    ...(isNames(cost.stopped) && cost.stopped.length ? [`stopped ${cardsText(cost.stopped)}`] : []),
    ...(isNames(cost.placed) && cost.placed.length ? [`placed ${cardsText(cost.placed)} on the bottom of the draw deck`] : []),
    ...(isNames(cost.placedOnTop) && cost.placedOnTop.length ? [`placed ${cardsText(cost.placedOnTop)} on top of the draw deck`] : []),
    ...(isNames(cost.placedOnThis) && cost.placedOnThis.length ? [`placed ${cardsText(cost.placedOnThis)} on it`] : []),
    ...(isNames(cost.destroyed) && cost.destroyed.length ? [`destroyed ${cardsText(cost.destroyed)}`] : []),
    ...(isNames(cost.killed) && cost.killed.length ? [`killed ${cardsText(cost.killed)}`] : []),
    ...(isNames(cost.killedPersonnel) && cost.killedPersonnel.length ? [`killed ${cardsText(cost.killedPersonnel)}`] : []),
    ...(isNames(cost.removed) && cost.removed.length ? [`removed ${cardsText(cost.removed)} from the game`] : []),
    ...(isNames(cost.returned) && cost.returned.length ? [`returned ${cardsText(cost.returned)} to hand`] : []),
    ...(isNames(cost.discardedTop) && cost.discardedTop.length
      ? [`discarded ${cardsText(cost.discardedTop)} from the top of the draw deck`]
      : []),
    ...(isIndex(cost.lostPoints) && cost.lostPoints > 0 ? [`lost ${cost.lostPoints} ${cost.lostPoints === 1 ? 'point' : 'points'}`] : []),
    // "lost 2 Treachery" (#2984, Chang Gorkon's Chief of Staff).
    ...(cost.lostSkill && typeof cost.lostSkill === 'object' && typeof cost.lostSkill.skill === 'string' && isIndex(cost.lostSkill.level)
      ? [`lost ${cost.lostSkill.level === 1 ? '' : `${cost.lostSkill.level} `}${cost.lostSkill.skill}`]
      : []),
    // "revealed Data from the hand" (#2665, Discreet Inquiry).
    ...(isNames(cost.revealed) && cost.revealed.length ? [`revealed ${cardsText(cost.revealed)} from the hand`] : []),
    // "revealed the hand: 2 Androids" (#2555, Signs of Sentience).
    ...(isIndex(cost.revealedCount)
      ? [
          `revealed the hand${typeof cost.revealedOf === 'string' && cost.revealedOf ? `: ${cost.revealedCount} ${cost.revealedOf}${cost.revealedCount === 1 ? '' : 's'}` : ''}`,
        ]
      : []),
  ];
}

// " (played from on Watch Dog)" after an interrupt played from on a card (#2517); '' for a play from the hand, and for an
// older save, which has no `playedFrom`.
const playedFromText = (playedFrom: unknown): string =>
  typeof playedFrom === 'string' && playedFrom ? ` (played from on ${playedFrom})` : '';

// "Used Damar Ambitious Glinn's order: discarded Hideki Class, drew 3 cards" (#1866).
function orderUsedText(entry: Extract<RecordEntry, { kind: 'orderUsed' }>): string {
  const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
  const costParts = costRecordParts(entry.cost);
  const steps = isPlayEffectRecord(entry.effect) ? orderStepsText(entry.effect) : '';
  // An interrupt's order (#2402) played it: "Used Old Feelings's order: stopped Data, …, discarded Old Feelings".
  const played =
    (entry.played === 'removed'
      ? `removed ${card} from the game`
      : entry.played === 'discarded'
        ? `discarded ${card}`
        : entry.played === 'deckBottom'
          ? `placed ${card} on the bottom of the draw deck`
          : '') + (entry.played ? playedFromText(entry.playedFrom) : '');
  const parts = [...costParts, ...(steps ? [steps] : []), ...(played ? [played] : [])];
  const condition = isPlayEffectRecord(entry.effect)
    ? entry.effect.condition === 'notMet'
      ? ' (condition not met)'
      : entry.effect.condition === 'unchecked'
        ? ' (condition not checked)'
        : ''
    : '';
  return `Used ${card}'s order${parts.length ? `: ${parts.join(', ')}` : ''}${condition}`;
}

// "Storil Courageous Captain: made U.S.S. Saratoga Weapons +5 until the end of this mission attempt; it is killed at
// the end of this turn" (#1835); "Security Drills: made Tasha Yar gain Security until the end of Ancient Computer"
// (#1958); a cost first (#1957), "Security Drills: placed Data on it, made …".
function attemptAbilityUsedText(entry: AttemptAbilityUse): string {
  const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
  const target = typeof entry.target === 'string' && entry.target ? entry.target : 'a card';
  const changes = entry.changes && typeof entry.changes === 'object' ? changesText(entry.changes) : '';
  // A gain of several skills or keywords (#2398): "gain 2 Honor, Officer and Pah-wraith", each skill once with its level.
  const skills = typeof entry.skill === 'string' && entry.skill ? [entry.skill] : isNames(entry.skills) ? entry.skills : [];
  const levels = [...new Set(skills)].map((k) => {
    const n = skills.filter((x) => x === k).length;
    return n > 1 ? `${n} ${k}` : k;
  });
  const gained = [...levels, ...(isNames(entry.keywords) ? entry.keywords : [])];
  const gain = gained.length
    ? `gain ${gained.length > 1 ? `${gained.slice(0, -1).join(', ')} and ${gained[gained.length - 1]}` : gained[0]}`
    : '';
  const from = isNames(entry.from) && entry.from.length ? ` (from ${cardsText(entry.from)})` : '';
  const until =
    entry.untilTurnEnd === true
      ? 'the turn'
      : entry.untilAttempt !== true && typeof entry.dilemma === 'string' && entry.dilemma
        ? entry.dilemma
        : 'this mission attempt';
  // "exchanged Kira Nerys with Odo" (#2921), as Glossary › exchange (p. 17) words it.
  const replaced =
    typeof entry.replacement === 'string' && entry.replacement
      ? isNames(entry.fromHand) && entry.fromHand.length
        ? `exchanged ${cardsText(entry.fromHand)} in hand with ${entry.replacement}`
        : `${entry.exchanged === true ? 'exchanged' : 'replaced'} ${target} with ${entry.replacement}`
      : '';
  // "Julian Bashir Displaced Doctor: examined the top card of the dilemma stack" (#2194), never naming it.
  // "Triquadric Algorithms: examined the bottom card of the dilemma stack" (#2618), never naming it either.
  const examined =
    entry.examinedTop === true
      ? 'examined the top card of the dilemma stack'
      : entry.examinedBottom === true
        ? 'examined the bottom card of the dilemma stack'
        : '';
  const who = (name: string) => (name === card ? 'itself' : name);
  // The verb lose (#2399): "made Data lose all skills".
  // A named lose (#2610): "made Seven of Nine lose Navigation".
  const lost = isNames(entry.lost) && entry.lost.length ? `lose ${cardsText(entry.lost)}` : '';
  // "Become a species of your choice" (#2945): "made itself become Romulan".
  const became = typeof entry.species === 'string' && entry.species ? `become ${entry.species}` : '';
  const both = [changes, gain, entry.lostSkills === true ? 'lose all skills' : '', lost, became].filter(Boolean).join(' and ');
  // An `involved` change (#2401) names the personnel it went to, and a gain then names its own target; a gain whose target
  // is the card itself went to each of them too (#2564, Interlink Module's "each of your Borg").
  const gainedBy = isNames(entry.changed) && target === card && entry.changed.length ? cardsText(entry.changed) : who(target);
  const made = isNames(entry.changed)
    ? [
        gain ? `made ${gainedBy} ${gain}${from}` : '',
        changes ? `made ${entry.changed.length ? cardsText(entry.changed) : 'no one'} ${changes}` : '',
        lost ? `made ${entry.changed.length ? cardsText(entry.changed) : 'no one'} ${lost}` : '',
      ]
        .filter(Boolean)
        .join(' and ')
    : both
      ? `made ${who(target)} ${both}${from}`
      : '';
  // "replaced Engineer in the requirements of Bynars' Password with 2 Programming" (#2400).
  const r = entry.requirement;
  // "met the Cunning and Strength requirements of Financial Pitfall with Integrity" (#2609).
  // "reduced each attribute requirement of Financial Pitfall by 2" (#2919, Sinaren).
  const requirement =
    r && typeof r === 'object' && 'reduceAttributes' in r && typeof r.reduceAttributes === 'number'
      ? `${r.reduceAttributes < 0 ? 'reduced' : 'raised'} each attribute requirement of ${typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'the dilemma'} by ${Math.abs(r.reduceAttributes)}`
      : r && typeof r === 'object' && 'attributes' in r && isNames(r.attributes) && typeof r.with === 'string'
        ? `met the ${cardsText(r.attributes)} requirements of ${typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'the dilemma'} with ${r.with}`
        : r &&
            typeof r === 'object' &&
            'skill' in r &&
            typeof r.skill === 'string' &&
            typeof r.with === 'string' &&
            typeof r.level === 'number'
          ? `replaced ${r.skill} in the requirements of ${typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'the dilemma'} with ${r.level > 1 ? `${r.level} ` : ''}${r.with}`
          : // "subtracted one level of Engineer from the requirements of Bynars' Password" (#2977).
            r && typeof r === 'object' && 'subtract' in r && typeof r.subtract === 'string'
            ? `subtracted one level of ${r.subtract} from the requirements of ${typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'the dilemma'}`
            : '';
  // "made each random selection of Alice in Wonderland your choice until the end of this mission attempt" (#2528).
  const dilemma = typeof entry.dilemma === 'string' && entry.dilemma ? entry.dilemma : 'the dilemma';
  const excludedText =
    isNames(entry.changed) && entry.changed.length
      ? cardsText(entry.changed)
      : typeof entry.target === 'string' && entry.target
        ? entry.target
        : 'the personnel';
  const selection =
    entry.selection === 'randomIsPlayerChoice'
      ? `made each random selection of ${dilemma} your choice until the end of this mission attempt`
      : entry.selection === 'botChoiceIsRandom'
        ? `made the opponent's selection of ${dilemma} random`
        : entry.selection === 'excludeChosen'
          ? // "excluded Ikat'ika from the random selections of Becalmed until the end of that dilemma" (#2611).
            // "… from random selections until the end of this turn" (#2919, Dereth Determined Honatta).
            // A group's (#2981) names each personnel it left out: "excluded Chakotay and Kathryn Janeway from …".
            entry.untilTurnEnd === true
            ? `excluded ${excludedText} from random selections until the end of this turn`
            : `excluded ${excludedText} from the random selections of ${dilemma} until the end of that dilemma`
          : entry.selection === 'excludeThenBotChooses'
            ? // "made the next random selection of Becalmed an exclusion, then the opponent's choice" (#2690).
              `made the next random selection of ${dilemma} an exclusion, then the opponent's choice`
            : '';
  // The play alone of an interrupt whose play a response answered (#2675): its change comes after the window.
  const what = made
    ? `${made} until the end of ${until}`
    : replaced ||
      examined ||
      requirement ||
      selection ||
      // "prevented Data from being stopped by dilemmas until the end of this turn", "unstopped Data and Lore" (#3018).
      (isNames(entry.cannotBeStopped) && entry.cannotBeStopped.length
        ? `prevented ${cardsText(entry.cannotBeStopped)} from being stopped by dilemmas until the end of this turn`
        : '') ||
      (isNames(entry.unstopped) && entry.unstopped.length ? `unstopped ${cardsText(entry.unstopped)}` : '') ||
      (entry.awaiting === true ? '' : 'used');
  // An interrupt of the hand (#2398, #2401): "played it" before its cost's words.
  // From on a card (#2517): "played it from on Watch Dog".
  const playedFrom = typeof entry.playedFrom === 'string' && entry.playedFrom ? ` from on ${entry.playedFrom}` : '';
  // "revealed Damar, Noram and Talvin" (#2524): Rousing Reminiscence's cost.
  const revealed = isNames(entry.revealed) && entry.revealed.length ? [`revealed ${cardsText(entry.revealed)}`] : [];
  const paid = [...(entry.played === 'discarded' ? [`played it${playedFrom}`] : []), ...costRecordParts(entry.cost), ...revealed].join(
    ', ',
  );
  // "placed Data on top of the draw deck" (#2665, Discreet Inquiry), after the change.
  const placed =
    isNames(entry.placedOnTop) && entry.placedOnTop.length ? `placed ${cardsText(entry.placedOnTop)} on top of the draw deck` : '';
  // "then lost 10 points" (#2919): the score step after the change.
  const lostScore = isIndex(entry.lostPoints) ? `then lost ${entry.lostPoints} ${entry.lostPoints === 1 ? 'point' : 'points'}` : '';
  const done = [paid, what, placed, lostScore].filter(Boolean).join(', ');
  return `${card}: ${done}${entry.killAtEndOfTurn === true ? '; it is killed at the end of this turn' : ''}`;
}

// "Distant Exploration: scored 5 points", "Hurried Departure: destroyed it, then scored 10 points" (#1904).
function triggerUsedText(entry: TriggerUse): string {
  const card = typeof entry.card === 'string' && entry.card ? entry.card : 'a card';
  const cost = entry.cost ?? {};
  const costParts = [
    ...(cost.destroyed === true ? ['destroyed it'] : []),
    ...(isNames(cost.destroyedCards) && cost.destroyedCards.length ? [`destroyed ${cardsText(cost.destroyedCards)}`] : []),
    ...(cost.killed === true ? ['killed it'] : []),
    ...(cost.removed === true ? ['removed it from the game'] : []),
    ...(cost.stopped === true ? ['stopped it'] : []),
    ...(isNames(cost.removedCards) && cost.removedCards.length ? [`removed ${cardsText(cost.removedCards)} from the game`] : []),
    ...(isNames(cost.discarded) && cost.discarded.length ? [`discarded ${cardsText(cost.discarded)}`] : []),
    ...(isIndex(cost.lostPoints) ? [`lost ${cost.lostPoints} ${cost.lostPoints === 1 ? 'point' : 'points'}`] : []),
    ...(isNames(cost.discardedTop) && cost.discardedTop.length
      ? [`discarded ${cardsText(cost.discardedTop)} from the top of the draw deck`]
      : []),
    ...(isNames(cost.stoppedPersonnel) && cost.stoppedPersonnel.length ? [`stopped ${cardsText(cost.stoppedPersonnel)}`] : []),
    ...(typeof cost.revealed === 'string' && cost.revealed ? [`revealed ${cost.revealed} from the hand`] : []),
    ...(isNames(cost.bottomOfDeck) && cost.bottomOfDeck.length
      ? [`placed ${cardsText(cost.bottomOfDeck)} on the bottom of the draw deck`]
      : []),
    ...(isNames(cost.killedPersonnel) && cost.killedPersonnel.length ? [`killed ${cardsText(cost.killedPersonnel)}`] : []),
    ...(isNames(cost.placedOnThis) && cost.placedOnThis.length ? [`placed ${cardsText(cost.placedOnThis)} on it`] : []),
    ...(typeof cost.placedBeneath === 'string' && cost.placedBeneath ? [`placed it beneath ${cost.placedBeneath}`] : []),
    ...(isNames(cost.placedInDiscard) && cost.placedInDiscard.length
      ? [`placed ${cardsText(cost.placedInDiscard)} in the discard pile`]
      : []),
  ];
  const steps = isPlayEffectRecord(entry.effect) && entry.effect.steps.length ? playEffectText(entry.effect) : '';
  // A prevent of a dilemma's pending action (#2076): "prevented Data from being stopped".
  const prevented =
    entry.prevented && isNames(entry.prevented.cards) && Object.hasOwn(RESOLVE_OP_TEXT, entry.prevented.op)
      ? entry.prevented.instead === 'overcome'
        ? 'prevented and overcame the dilemma'
        : `prevented ${cardsText(entry.prevented.cards)} from being ${RESOLVE_OP_TEXT[entry.prevented.op]}${preventedInstead(entry.prevented)}`
      : '';
  // A prevent of a pending play (#2057): "prevented the play of Data, and it went to the discard pile".
  const playPrevented =
    entry.playPrevented && typeof entry.playPrevented.card === 'string'
      ? `prevented the play of ${entry.playPrevented.card}, and it went to the discard pile`
      : '';
  // A bot dilemma's end-of-turn clause (#2191): "Nanite Attack: killed Data", "Instigate Dissension: revealed …, then
  // removed it from the game".
  const placed = entry.placedDilemma ?? {};
  const placedParts = [
    ...(isNames(placed.killed) && placed.killed.length ? [`killed ${cardsText(placed.killed)}`] : []),
    ...(isNames(placed.revealed) && placed.revealed.length ? [`revealed ${cardsText(placed.revealed)} from the hand`] : []),
    ...(placed.removed === true ? ['removed it from the game'] : []),
  ];
  // An interrupt played by its use (#2083): "then discarded Escape", "then removed The Central Command from the game".
  const played =
    (cost.played === 'removed' ? `removed ${card} from the game` : cost.played === 'discarded' ? `discarded ${card}` : '') +
    (cost.played ? playedFromText(cost.playedFrom) : '');
  const parts = [
    ...costParts,
    ...placedParts,
    ...(steps ? [steps] : []),
    ...(prevented ? [prevented] : []),
    ...(playPrevented ? [playPrevented] : []),
    ...(played ? [played] : []),
  ];
  // The part the player does by hand (#2735): "Ferocity: destroyed it, then by hand, randomly kill …".
  const byHand = typeof entry.byHand === 'string' && entry.byHand ? `by hand, ${entry.byHand}` : '';
  if (byHand) parts.push(byHand);
  return `${card}: ${parts.length ? parts.join(', then ') : 'used'}`;
}
