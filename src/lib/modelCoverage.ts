import type { Ability, CardDefinition, ResponseKind, Span } from './cards/model';
import { cardTitleOf } from './cardTitle';
import { changesCost } from './costModels/coverage';
import { hasPlayEffect } from './playModels/coverage';

// The unified model backlog (#1861): every card text of the shipped decks, split into clauses, each clause filed
// under the gameplay concern that would model it, and checked against the registry of that concern. The
// per-registry backlogs (`costModelBacklog`, `playModelBacklog`) each see one concern; this one shows a
// card's every clause, so "fully modelled" means every clause and "within reach" means every missing
// clause has a registry to go in. Pure: the caller passes the cards, the decks and the registries.
//
// Since #2003 a clause is modelled when an ability of its card's definition quotes it (`abilityOfClause`), not when
// a registry holds the card's title, so a card with two trigger clauses and one modelled reports one of two. The
// clauses that start with "When", "Whenever", "While" or "At the start/end" are filed by the tags of #1997: a
// modelled one by its ability's `is` and `opens`, any other by the pattern of `triggerTagsOf`.

/**
 * The gameplay concerns a clause of card text falls under. The first eight have a registry today; the
 * rest have none, so a clause of theirs needs a new home before any card of theirs can be modelled.
 */
export type Concern =
  | 'dilemma' // the dilemma registry of the pile bot (`dilemmaBot/pile`)
  | 'cost' // the cost registry: a cost change, a counter grant (`costModels`)
  | 'whenPlayed' // "When you play this personnel/ship" (`playModels`)
  | 'eventResolve' // an event that resolves when played (`resolveModels`)
  | 'attributes' // a change to Integrity, Cunning, Strength, Weapons, Shields, Range or span
  | 'mission' // a mission's own text: completion, attempt, spend, dilemma cost, prevention
  | 'place' // "you may play … here" or "aboard": where a card may be played (`playPlaces`)
  | 'order' // "Order - …": an action the player takes (`orderModels`)
  | 'response' // "When …", "Whenever …", "Response - …": a response, of the special types cost modifier and prevent or not
  | 'whileAction' // "While …, you may <do a thing>": an activated ability, usable while its condition holds
  | 'whileContinuous' // any other "While …": a modifier, a gain, a restriction, a permission to play
  | 'turnAction' // "At the start/end of each of your turns, …"
  | 'ongoing' // a standing rule with no trigger
  | 'interrupt'; // an interrupt card's text

export const CONCERNS: Concern[] = [
  'dilemma',
  'cost',
  'whenPlayed',
  'eventResolve',
  'attributes',
  'mission',
  'place',
  'order',
  'response',
  'whileAction',
  'whileContinuous',
  'turnAction',
  'ongoing',
  'interrupt',
];

/** The concerns of the clauses that start a trigger or a "While", which replaced `trigger` (#2003). */
export const TRIGGER_CONCERNS: ReadonlySet<Concern> = new Set<Concern>(['response', 'whileAction', 'whileContinuous', 'turnAction']);

/** The concerns with a registry today. A clause of any other concern has no place to be modelled yet. */
export const CONCERNS_WITH_REGISTRY: ReadonlySet<Concern> = new Set<Concern>([
  'dilemma',
  'cost',
  'whenPlayed',
  'eventResolve',
  'attributes',
  'mission',
  'place',
  'order',
  'response',
  'whileAction',
  'whileContinuous',
  'turnAction',
  'interrupt',
]);

export interface CoverageCard {
  name: string;
  type: string;
  gametext: string;
}

export interface Clause {
  concern: Concern;
  text: string;
  /** The stretch of a `whileAction` or a `whileContinuous`, when the clause names one. */
  span?: Span;
  /** The type of a `response`: a cost modifier, a prevent, or neither. */
  response?: ResponseKind;
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * The ability of `definition` that models `clause` (#2003), white space folded; only an ability with a row
 * counts, never an order the table does not model. A clause that opens with a trigger, an order or "When you play"
 * is modelled by the ability that quotes its first sentence, or a part of it: the sentences after it ("Then …", "You
 * may do this only once each turn.") belong to that ability; one that only prices the play by any of its sentences,
 * which its cost model quotes. Any other clause, a run of standing sentences, needs each
 * of its sentences quoted, and the ability returned is the first one's.
 */
export function abilityOfClause(definition: CardDefinition | undefined, clause: string): Ability | undefined {
  const abilities = (definition?.abilities ?? []).filter((a) => a.model);
  const quoting = (sentence: string) => {
    const t = squash(sentence);
    return abilities.find((a) => {
      const q = squash(a.clause);
      return q.includes(t) || t.includes(q);
    });
  };
  const sentences = sentencesOf(clause);
  if (!sentences.length) return undefined;
  // A "when you play" clause that only prices the play is one cost model, which may quote its cost sentence.
  if (WHEN_PLAYED.test(sentences[0]) && !hasPlayEffect(clause)) return sentences.map(quoting).find(Boolean);
  if (CLAUSE_START.test(sentences[0]) || WHEN_PLAYED.test(sentences[0])) return quoting(sentences[0]);
  const each = sentences.map(quoting);
  return each.every(Boolean) ? each[0] : undefined;
}

/** The span a "While" names: facing a dilemma, attempting a mission, checking mission requirements, in combat, in an engagement. */
export function spanOf(clause: string): Span | undefined {
  if (/\bfacing an? (\S+ )?dilemma\b/i.test(clause)) return 'facingDilemma';
  if (/\battempting (an? |this |that )?missions?\b/i.test(clause)) return 'attemptingMission';
  // "checking if your personnel can meet a mission's requirements" (#2672, Outlining the Stakes) is the same span.
  if (/\bchecking (the )?(mission )?requirements\b|\bchecking if .* can meet an? mission's requirements\b/i.test(clause))
    return 'checkingRequirements';
  if (/\b(in|involved in) combat\b/i.test(clause)) return 'inCombat';
  if (/\bengagement\b/i.test(clause)) return 'inEngagement';
  return undefined;
}

/**
 * The tags of a clause that starts a trigger or a "While", by its text, as #1997 sampled the shipped cards:
 * - "At the start/end of …" is a turn action.
 * - A "While …" whose first sentence goes on "you may" and a thing the player does (not "you may play", a
 *   permission), with or without a cost before "to", is an action (Rulebook v4, Glossary › attributes, ship, p. 16,
 *   calls it an activated ability). Any other "While …" is continuous. Each gets the span it names.
 * - Any other ("When", "Whenever", "Response", "Interrupt") is a response: a prevent when it says "prevent", a cost
 *   modifier when it changes a cost.
 * It is a pattern, so a clause can be misfiled.
 */
export function triggerTagsOf(clause: string): Pick<Clause, 'concern' | 'span' | 'response'> {
  if (/^At the (start|end) of\b/i.test(clause)) return { concern: 'turnAction' };
  if (/^While\b/i.test(clause)) {
    const first = sentencesOf(clause)[0] ?? clause;
    const span = spanOf(first);
    const concern = /,\s+you may (?!play\b)/i.test(first) ? 'whileAction' : 'whileContinuous';
    return span ? { concern, span } : { concern };
  }
  const response: ResponseKind = /\bprevent/i.test(clause) ? 'prevent' : changesCost(clause) ? 'costModifier' : 'other';
  return { concern: 'response', response };
}

/** The tags of a clause that its ability models: its `is` and `opens`, or the text's when the opener is another kind. */
export function abilityTagsOf(ability: Ability, clause: string): Pick<Clause, 'concern' | 'span' | 'response'> {
  const o = ability.opens;
  if ('when' in o) return { concern: 'response', response: ability.response ?? 'other' };
  if ('turn' in o) return { concern: 'turnAction' };
  if ('while' in o) {
    const span = o.during ?? spanOf(clause);
    const concern = ability.is === 'action' ? 'whileAction' : 'whileContinuous';
    return span ? { concern, span } : { concern };
  }
  return triggerTagsOf(clause);
}

// A sentence ends at a stop, or at a stop inside a closing parenthesis: "(… each of your turns.) Order - …". A stop
// inside a brace reference ends none: "{U.S.S. Voyager}" is one name (#3091).
const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[.!?]\)?)\s+(?![^{]*\})/)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * A sentence that starts a trigger or an action of its own, and so starts a new clause. "Damage - " (#2559) starts the
 * clause of a Damage card, which applies once the card is placed on a ship (Exceed Engine Output's after its order).
 */
const CLAUSE_START = /^(Order|Interrupt|Response|Damage|When|Whenever|While|At the (start|end))\b/i;
/** Where an event or an equipment plays: placement, not an effect. Trellium-D "Plays aboard your ship" (#1915). */
const PLAYS_WHERE = /^Plays? (in|on|aboard)\b/i;
const WHEN_PLAYED = /^When you play this (personnel|ship)\b/i;
/** A place a card may be played, as `playPlaces` reads it. */
const PLAY_PLACE = /\byou may play\b/i;
const ATTRIBUTE_NAMES = '(integrity|cunning|strength|weapons|shields|range|span|attributes?)';
/** "Strength +2", "all attributes +1", "is Range +2", "+2 Cunning". */
const ATTRIBUTE_CHANGE = new RegExp(`\\b${ATTRIBUTE_NAMES}\\s+(is\\s+|are\\s+)?[+\\-−]\\s?\\d|[+\\-−]\\d\\s+${ATTRIBUTE_NAMES}\\b`, 'i');

/**
 * A trigger sentence of the effect of the clause before, which names "this combat" that clause began (#2736, Bar Brawl's
 * "When you are about to win, your opponent may prevent this combat …"): it joins that clause.
 */
const OF_THIS_COMBAT = /^When\b.*\bthis (combat|engagement)\b/i;

/** The clauses of a text: a sentence that starts a trigger or an action begins one, the sentences after it join it. */
export function clauseTextsOf(gametext: string): string[] {
  const clauses: string[][] = [];
  for (const s of sentencesOf(gametext)) {
    if (PLAYS_WHERE.test(s)) continue;
    if (!clauses.length || (CLAUSE_START.test(s) && !OF_THIS_COMBAT.test(s))) clauses.push([s]);
    else clauses[clauses.length - 1].push(s);
  }
  return clauses.map((c) => c.join(' '));
}

/** Whether an event resolves when played: no "Plays in …" or "Plays on …" sentence, as `resolvesOnPlay` reads it. */
const eventResolves = (gametext: string): boolean => !sentencesOf(gametext).some((s) => PLAYS_WHERE.test(s));

/** The concern of one clause of a personnel, ship, equipment, placed event or core event. */
function concernOf(clause: string): Concern {
  if (WHEN_PLAYED.test(clause)) return hasPlayEffect(clause) ? 'whenPlayed' : 'cost';
  if (changesCost(clause)) return 'cost';
  if (PLAY_PLACE.test(clause)) return 'place';
  if (/^Order\b/i.test(clause)) return 'order';
  if (ATTRIBUTE_CHANGE.test(clause)) return 'attributes';
  if (CLAUSE_START.test(clause)) return 'response';
  return 'ongoing';
}

/**
 * The clauses of a card, each with its concern. A card with no text has none. With its `definition`, a clause of a
 * trigger or a "While" that an ability models takes its concern from the ability's tags (#2003).
 */
export function clausesOf(card: CoverageCard, definition?: CardDefinition): Clause[] {
  const tagged = (c: Clause): Clause => {
    if (c.concern !== 'response') return c;
    const ability = abilityOfClause(definition, c.text);
    return { text: c.text, ...(ability ? abilityTagsOf(ability, c.text) : triggerTagsOf(c.text)) };
  };
  return untaggedClausesOf(card).map(tagged);
}

function untaggedClausesOf(card: CoverageCard): Clause[] {
  const text = String(card.gametext ?? '').trim();
  if (!text) return [];
  const type = String(card.type).toLowerCase();
  if (type === 'dilemma') return [{ concern: 'dilemma', text }];
  // A cost sentence and a "you may play" sentence are clauses of their own in every type, so the cost
  // registry's part and the play-place model's part of a card show apart from the rest of its clause.
  const own = (s: string): Concern | null => (WHEN_PLAYED.test(s) ? null : changesCost(s) ? 'cost' : PLAY_PLACE.test(s) ? 'place' : null);
  const rest = (t: string): Concern =>
    type === 'mission'
      ? 'mission'
      : type === 'interrupt'
        ? 'interrupt'
        : type === 'event' && eventResolves(text)
          ? 'eventResolve'
          : concernOf(t);
  // Each sentence kept apart sits where it was; the rest of the clause sits at its first sentence.
  return clauseTextsOf(text).flatMap((t) => {
    // A "when you play" clause that only prices the play is the cost registry's whole, as `hasPlayEffect` reads it.
    if (WHEN_PLAYED.test(t) && !hasPlayEffect(t)) return [{ concern: 'cost' as Concern, text: t }];
    const sentences = sentencesOf(t);
    const left = sentences.filter((s) => !own(s));
    const firstLeft = sentences.findIndex((s) => !own(s));
    return sentences.flatMap((s, i) => {
      const concern = own(s);
      if (concern) return [{ concern, text: s }];
      return i === firstLeft ? [{ concern: rest(left.join(' ')), text: left.join(' ') }] : [];
    });
  });
}

/**
 * The groups of the sentences of an `ongoing` clause (#1915), each with the primitive that would model it. A clause
 * often mixes groups (Coordinated Counterattack: a play requirement, then "Personnel an opponent commands cannot gain
 * skills"), so the classifier names each sentence.
 */
export type OngoingGroup =
  | 'playRequirement' // "To play this event, you must command three [Bor] personnel"
  | 'playPlace' // "This personnel may (and must) play to {Ba'ku Planet}"
  | 'attempt' // "Personnel aboard this ship cannot attempt missions"
  | 'counterSpend' // "You cannot spend counters to draw cards"; Code of the Ushaan's cap
  | 'reminder' // "(You do not need to spend all your counters …)": the table never asks for unspent counters
  | 'attributes' // Morik: an attribute change the attribute pattern misses
  | 'gain' // a gain of skills, icons, keywords or a Region
  | 'opponent' // a text that reads or acts on an opponent (#1758)
  | 'command' // "To command this ship, …", "cannot make you lose command"
  | 'stopImmunity' // "cannot be stopped … until the end of this turn"
  | 'engagement' // Queen's Borg Cube
  | 'playCost' // Tuvix: a cost of the play other than counters
  | 'fragment' // a piece `sentencesOf` cut off its clause
  | 'unclassified';

export const ONGOING_GROUPS: OngoingGroup[] = [
  'playRequirement',
  'playPlace',
  'attempt',
  'counterSpend',
  'reminder',
  'attributes',
  'gain',
  'opponent',
  'command',
  'stopImmunity',
  'engagement',
  'playCost',
  'fragment',
  'unclassified',
];

/** What would model a sentence of each group: a permission of the modifier kind, a row, or what the table lacks. */
export const ONGOING_PRIMITIVES: Record<OngoingGroup, string> = {
  playRequirement: 'a permission: play',
  playPlace: 'a permission: playPlace',
  attempt: 'a permission: attempt',
  counterSpend: 'a permission: spendToDraw, or a counter-limit cap',
  reminder: 'nothing: a reminder',
  attributes: 'an attribute row',
  gain: 'a gain',
  opponent: 'an opponent',
  command: 'command',
  stopImmunity: 'stop immunity',
  engagement: 'an engagement',
  playCost: 'a play cost',
  fragment: 'the clause before',
  unclassified: 'a group',
};

/** The permission quantity of the modifier kind that models a sentence of `group`, when one does. */
export function ongoingPermissionOf(group: OngoingGroup, sentence: string): 'play' | 'playPlace' | 'attempt' | 'spendToDraw' | null {
  if (group === 'playRequirement') return 'play';
  if (group === 'playPlace') return 'playPlace';
  if (group === 'attempt') return 'attempt';
  if (group === 'counterSpend' && /\bspend counters to draw\b/i.test(sentence)) return 'spendToDraw';
  return null;
}

// The patterns, in order: the first that matches names the group. A counter sentence of "each player" is a counter
// spend before it is an opponent's; an opponent's "To play this …" before a play requirement; a gain before an attempt.
const ONGOING_PATTERNS: [OngoingGroup, RegExp][] = [
  ['reminder', /^\(?You do not need to spend all your counters\b/i],
  ['counterSpend', /\bcannot spend (counters|more than \w+ counters)\b/i],
  ['command', /^To command this\b|\blose command\b/i],
  ['opponent', /\b(opponents?|each player|that player|owners?|owns)\b/i],
  ['playRequirement', /^To play this \w+, you (must|must not|cannot) command\b/i],
  ['playCost', /^To play this \w+,|\bcannot play \w+ with the same title\b/i],
  ['playPlace', /\bmay \(and must\) play to\b|^Plays? aboard\b/i],
  ['gain', /\b(gains?|loses|becomes)\b|\bcorresponding Commander\b/i],
  ['attempt', /\bcannot (be )?attempt|\bcannot begin a mission attempt\b/i],
  ['stopImmunity', /\bcannot be stopped\b/i],
  ['engagement', /\bengagement\b/i],
  ['attributes', /\battributes\b/i],
  ['fragment', /^[^{]*\}|^(Those cards|Take one of those|Then\b|Replace the remaining|Name an? |You may do this only once)/i],
];

/** The group of one sentence of an `ongoing` clause, "unclassified" when no pattern matches. */
export function ongoingGroupOf(sentence: string): OngoingGroup {
  return ONGOING_PATTERNS.find(([, re]) => re.test(sentence))?.[0] ?? 'unclassified';
}

/** The sentences of an `ongoing` clause, each with its group. */
export function ongoingSentencesOf(clause: string): { text: string; group: OngoingGroup }[] {
  return sentencesOf(clause).map((text) => ({ text, group: ongoingGroupOf(text) }));
}

/** The lines of a deck under the sections that hold cards: `Deck:`, `Dilemmas:` and `Missions:`. */
export function shippedDeckTitles(deckText: string): Set<string> {
  const titles = new Set<string>();
  let inCards = false;
  for (const line of deckText.split(/\r?\n/)) {
    if (/^\S.*:\s*$/.test(line)) {
      inCards = /^(Deck|Dilemmas|Missions):$/.test(line.trim());
      continue;
    }
    const m = inCards && line.match(/^\d+\t(.+)$/);
    if (m) titles.add(cardTitleOf(m[1]));
  }
  return titles;
}

/**
 * Whether the registry of `concern` models the clause `clause` of `card`, whose title is `title`. The clause
 * tells apart the clauses of one concern on one card: Optimism's three orders.
 */
export type ModelledBy = (concern: Concern, title: string, card: CoverageCard, clause: string) => boolean;

/**
 * Whether the registries model one sentence of an `ongoing` clause (#1915). A caller that passes it to
 * `coverageReport` gets each `ongoing` clause's uncovered sentences, and their primitives in the report.
 */
export type SentenceModelledBy = (title: string, card: CoverageCard, sentence: { text: string; group: OngoingGroup }) => boolean;

/** A sentence of an `ongoing` clause, its group, and whether it is modelled. */
export interface OngoingSentence {
  text: string;
  group: OngoingGroup;
  modelled: boolean;
}

export interface CoverageRow {
  title: string;
  type: string;
  decks: number;
  /** Each clause; an `ongoing` one with its sentences when the report was given a `SentenceModelledBy`. */
  clauses: (Clause & { modelled: boolean; sentences?: OngoingSentence[] })[];
  /** The concerns of the clauses with no model, each once, in `CONCERNS` order. */
  missing: Concern[];
  /**
   * Every missing clause has a registry to go in; a missing `ongoing` clause when each of its uncovered sentences
   * has a permission primitive (#1915).
   */
  withinReach: boolean;
}

export interface CoverageReport {
  decks: number;
  rows: CoverageRow[];
}

/**
 * The coverage of every title the decks play (every section), most played first, then by title. A title
 * with no row in `cards` is left out; a title with several rows (reprints) reads its first row with text.
 */
export function coverageReport(
  cards: CoverageCard[],
  decks: string[],
  modelled: ModelledBy,
  sentenceModelled?: SentenceModelledBy,
  definitionOf?: (title: string) => CardDefinition | undefined,
): CoverageReport {
  const byTitle = new Map<string, CoverageCard>();
  for (const c of cards) {
    const title = cardTitleOf(c.name);
    const seen = byTitle.get(title);
    if (!seen || (!String(seen.gametext ?? '').trim() && String(c.gametext ?? '').trim())) byTitle.set(title, c);
  }
  const deckSets = decks.map(shippedDeckTitles);
  const titles = new Set(deckSets.flatMap((s) => [...s]));
  const rows: CoverageRow[] = [];
  for (const title of titles) {
    const card = byTitle.get(title);
    if (!card) continue;
    const clauses = clausesOf(card, definitionOf?.(title)).map((c): CoverageRow['clauses'][number] => {
      const clause = { ...c, modelled: modelled(c.concern, title, card, c.text) };
      if (c.concern !== 'ongoing' || !sentenceModelled) return clause;
      const sentences = ongoingSentencesOf(c.text).map((x) => ({ ...x, modelled: clause.modelled || sentenceModelled(title, card, x) }));
      return { ...clause, modelled: clause.modelled || sentences.every((x) => x.modelled), sentences };
    });
    const missing = CONCERNS.filter((k) => clauses.some((c) => c.concern === k && !c.modelled));
    const reachable = (c: CoverageRow['clauses'][number]) =>
      c.modelled ||
      CONCERNS_WITH_REGISTRY.has(c.concern) ||
      (c.sentences?.every((x) => x.modelled || ongoingPermissionOf(x.group, x.text) !== null) ?? false);
    rows.push({
      title,
      type: card.type,
      decks: deckSets.filter((s) => s.has(title)).length,
      clauses,
      missing,
      withinReach: clauses.every(reachable),
    });
  }
  rows.sort((a, b) => b.decks - a.decks || a.title.localeCompare(b.title));
  return { decks: decks.length, rows };
}

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '–');

/** The report as Markdown: totals by type and by concern, then the backlog of every title with a missing clause. */
export function coverageMarkdown(report: CoverageReport): string {
  const { rows } = report;
  const withText = rows.filter((r) => r.clauses.length);
  const full = withText.filter((r) => !r.missing.length);
  const partial = withText.filter((r) => r.missing.length && r.clauses.some((c) => c.modelled));
  const reach = withText.filter((r) => r.missing.length && r.withinReach);
  const out: string[] = [];
  out.push('# Model backlog', '');
  out.push(
    `${report.decks} shipped decks play ${rows.length} titles; ${withText.length} have game text. ` +
      `${full.length} are fully modelled (${pct(full.length, withText.length)}), ${partial.length} partly. ` +
      `Of the ${withText.length - full.length} left, ${reach.length} are within reach: every missing clause has a registry to go in.`,
    '',
  );
  out.push(
    'Generated by `MODEL_BACKLOG=docs/model-backlog.md yarn test modelBacklog`. Clause detection reads the game text with patterns, so a row can be filed under the wrong concern: read the card before you model it.',
    '',
  );
  out.push(
    "Since #2003 a clause is modelled when an ability of its card's definition quotes it, not when a registry holds the card's title, so these totals are by clause. A modelled trigger or \"While\" clause takes its concern from its ability's tags; any other is filed by a pattern of its text.",
    '',
  );

  out.push(
    '## By type',
    '',
    '| Type | Titles with text | Fully modelled | Partly | None | Within reach |',
    '|---|---:|---:|---:|---:|---:|',
  );
  const types = [...new Set(withText.map((r) => r.type))].sort(
    (a, b) => withText.filter((r) => r.type === b).length - withText.filter((r) => r.type === a).length,
  );
  for (const t of types) {
    const of = withText.filter((r) => r.type === t);
    const f = of.filter((r) => !r.missing.length).length;
    const p = of.filter((r) => r.missing.length && r.clauses.some((c) => c.modelled)).length;
    const w = of.filter((r) => r.missing.length && r.withinReach).length;
    out.push(`| ${t} | ${of.length} | ${f} | ${p} | ${of.length - f - p} | ${w} |`);
  }
  out.push('');

  out.push('## By concern', '', '| Concern | Registry | Clauses | Modelled | Missing |', '|---|---|---:|---:|---:|');
  for (const k of CONCERNS) {
    const cs = withText.flatMap((r) => r.clauses.filter((c) => c.concern === k));
    if (!cs.length) continue;
    const m = cs.filter((c) => c.modelled).length;
    out.push(
      `| ${k} | ${CONCERNS_WITH_REGISTRY.has(k) ? 'yes' : '**none**'} | ${cs.length} | ${m} (${pct(m, cs.length)}) | ${cs.length - m} |`,
    );
    // A response by its special type, a "While" by its span (#2003).
    const parts = new Map<string, typeof cs>();
    for (const c of cs) {
      const part =
        k === 'response'
          ? c.response !== 'other'
            ? c.response
            : undefined
          : k === 'whileAction' || k === 'whileContinuous'
            ? (c.span ?? 'no span')
            : undefined;
      if (part) parts.set(part, [...(parts.get(part) ?? []), c]);
    }
    for (const [part, of] of parts) {
      const pm = of.filter((c) => c.modelled).length;
      out.push(`| ${k} › ${part} | | ${of.length} | ${pm} (${pct(pm, of.length)}) | ${of.length - pm} |`);
    }
  }
  out.push('');

  const ongoing = withText.flatMap((r) => r.clauses.flatMap((c) => c.sentences ?? []));
  if (ongoing.length) {
    out.push(
      '## Ongoing by primitive',
      '',
      'Each sentence of an `ongoing` clause, by its group, with what would model it. A clause is modelled when every sentence is.',
      '',
      '| Group | Primitive | Sentences | Modelled |',
      '|---|---|---:|---:|',
    );
    for (const g of ONGOING_GROUPS) {
      const of = ongoing.filter((x) => x.group === g);
      if (!of.length) continue;
      const m = of.filter((x) => x.modelled).length;
      out.push(`| ${g} | ${ONGOING_PRIMITIVES[g]} | ${of.length} | ${m} |`);
    }
    out.push('');
  }

  // A missing `ongoing` clause names what its uncovered sentences need: "ongoing (needs: an opponent)"; a missing
  // response its special type, "response (prevent)", and a "While" its span, "whileAction (facingDilemma)".
  const missingText = (r: CoverageRow) =>
    r.missing
      .map((k) => {
        const parts = [
          ...new Set(
            r.clauses
              .filter((c) => c.concern === k && !c.modelled)
              .flatMap((c) => (k === 'response' ? (c.response && c.response !== 'other' ? [c.response] : []) : c.span ? [c.span] : [])),
          ),
        ];
        if (parts.length) return `${k} (${parts.join(', ')})`;
        const needs = [
          ...new Set(
            r.clauses
              .filter((c) => c.concern === k && !c.modelled)
              .flatMap((c) => c.sentences ?? [])
              .filter((x) => !x.modelled)
              .map((x) => ONGOING_PRIMITIVES[x.group]),
          ),
        ];
        return needs.length ? `${k} (needs: ${needs.join('; ')})` : k;
      })
      .join(', ');
  out.push(
    '## Backlog',
    '',
    'Every title with a missing clause, most played first.',
    '',
    '| Decks | Title | Type | Missing | Reach |',
    '|---:|---|---|---|---|',
  );
  for (const r of withText.filter((x) => x.missing.length)) {
    out.push(`| ${r.decks} | ${r.title.replace(/\|/g, '\\|')} | ${r.type} | ${missingText(r)} | ${r.withinReach ? 'yes' : 'no'} |`);
  }
  out.push('');
  return out.join('\n');
}
