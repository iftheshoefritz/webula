// The parse of the "you may play" texts that say where a personnel, a ship or an equipment may be played
// (#1855): the played card's own text ("You may play this personnel aboard your [Rom] ship."), a ship's
// text for the cards played aboard it ("You may play [Fut][Fed] personnel and equipment aboard this
// ship."), and a mission's text for the cards played there ("you may play Temporal ships here"), or a
// headquarters' rule, the rulebook's form "You may play [Kli] cards, [NA] cards, and equipment at this
// mission." (Playing Specific Kinds of Cards, p. 9; #2106). Pure text:
// no table, no React. `index.ts` reads a table with it.
//
// A clause with a leading condition the parser cannot read is unread: it adds no place, and the coverage lists it as
// `unread`. "While A and B, …" is both conditions (`conditionsOf`).

/** A card as the parse and the model read it: a card data row, its fields in any case. */
export type PlaceCardRow = Record<string, unknown>;

/** A condition of a clause, read from the table. */
export type PlaceCondition =
  | { kind: 'noHeadquarters' }
  | { kind: 'commandsIcons'; icons: string[]; type: 'personnel' | 'ship' }
  | { kind: 'commandsTitle'; title: string }
  | { kind: 'shipAtIcon'; icon: string }
  | { kind: 'shipAtRegion'; region: string }
  | { kind: 'shipAtMissionType'; missionType: 'space' | 'planet' }
  | { kind: 'missionComplete' }
  /** "While you command a completed Region: Delphic Expanse mission" (#3074, Enterprise Damaged Starship). */
  | { kind: 'commandsCompletedRegion'; region: string }
  /**
   * "While you command {Qo'noS} and no other [AQ] missions" (#3074, I.K.S. Voq'leng Ship of Prophecy): exactly one mission
   * of the quadrant `icon`, completed or not, a headquarters too, and it is `title`.
   */
  | { kind: 'commandsOnlyMission'; title: string; icon: string };

/** One kind of card a host's text lets the player play: icons, a qualifier ("treachery", "breen") and a type. */
export interface CardSpec {
  icons: string[];
  qualifier: string | null;
  type: 'personnel' | 'equipment' | 'ship' | 'any';
}

/** A place the played card's own text names. */
export type OwnPlace =
  | { kind: 'aboardIconShip'; any: string[][]; not: boolean; without?: string; missionIcon?: { icon: string; not: boolean } }
  | { kind: 'aboardShip'; title: string }
  | { kind: 'atMission'; title: string | null; icons: string[] }
  | { kind: 'sameMissionAsShip'; title: string };

export type PlaceClause =
  | { kind: 'own'; conditions: PlaceCondition[]; places: OwnPlace[] }
  // `oncePerTurn` (#3091): the next sentence is "You may do this only once each turn." (U.S.S. Enterprise-C).
  | { kind: 'aboardThisShip'; conditions: PlaceCondition[]; cards: CardSpec[]; oncePerTurn?: true }
  | { kind: 'here'; conditions: PlaceCondition[]; cards: CardSpec[] }
  | { kind: 'atThisMission'; conditions: PlaceCondition[]; cards: CardSpec[] };

/** What one "you may play" sentence is to the model. */
export type SentenceClass = { kind: 'place'; clause: PlaceClause } | { kind: 'costOnly' } | { kind: 'notAPlace' } | { kind: 'unread' };

/**
 * The sentences of a game text, lowercased, its `<em>` tags and quotes dropped. A full stop inside a
 * brace reference or a bracketed icon ("{U.S.S. Voyager}") ends no sentence.
 */
export function sentencesOf(gametext: string): string[] {
  const text = gametext
    .replace(/&lt;\/?em&gt;|<\/?em>/gi, '')
    .replace(/"/g, '')
    .toLowerCase();
  const sentences: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if ((ch === '}' || ch === ']' || ch === ')') && depth > 0) depth--;
    else if (depth === 0 && /[.!?]/.test(ch) && (i + 1 === text.length || /\s/.test(text[i + 1]))) {
      sentences.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  sentences.push(text.slice(start).trim());
  return sentences.map((s) => s.replace(/^[-–—\s]+/, '').trim()).filter(Boolean);
}

const ICONS = /^((?:\[[a-z0-9]+\])+)/;
const iconsOf = (s: string): string[] => s.match(/\[[a-z0-9]+\]/g) ?? [];

const COST = /\s*\bat cost [+\-−]?\d+\b\s*/g;
const NOT_A_PLACE = /\bas if\b|\bfrom your discard pile\b|\bfrom your holoprogram\b|\b(aboard|on) an opponent'?s\b/;

/** The leading "while …" condition of a clause, or null for one the parser does not read. */
export function conditionOf(text: string): PlaceCondition | null {
  let m: RegExpMatchArray | null;
  if (/^while you do not command an? (headquarters|\[hq\]|\[h\]) mission$/.test(text)) return { kind: 'noHeadquarters' };
  if ((m = text.match(/^while you command an? ((?:\[[a-z0-9]+\])+) (personnel|ship)$/)))
    return { kind: 'commandsIcons', icons: iconsOf(m[1]), type: m[2] as 'personnel' | 'ship' };
  if ((m = text.match(/^while you command \{([^}]+)\}$/))) return { kind: 'commandsTitle', title: m[1].trim() };
  if ((m = text.match(/^while this ship is at an? (\[[a-z0-9]+\]) mission$/))) return { kind: 'shipAtIcon', icon: m[1] };
  if ((m = text.match(/^while this ship is at a region: ((?:(?! mission\b).)+) mission$/)))
    return { kind: 'shipAtRegion', region: m[1].trim() };
  if ((m = text.match(/^while this ship is at a (space|planet) mission$/)))
    return { kind: 'shipAtMissionType', missionType: m[1] as 'space' | 'planet' };
  if (/^while this mission is complete$/.test(text)) return { kind: 'missionComplete' };
  if ((m = text.match(/^while you command a completed region: ((?:(?! mission\b).)+) mission$/)))
    return { kind: 'commandsCompletedRegion', region: m[1].trim() };
  if ((m = text.match(/^while you command \{([^}]+)\} and no other (\[[adgm]q\]) missions$/)))
    return { kind: 'commandsOnlyMission', title: m[1].trim(), icon: m[2] };
  return null;
}

/**
 * The conditions of a clause's opening, "while A" or "while A and B" (#3074), all of which must hold, or null when the
 * parser cannot read one. The whole is tried first, as the "and" may be inside one condition ("and no other … missions").
 */
export function conditionsOf(text: string): PlaceCondition[] | null {
  const whole = conditionOf(text);
  if (whole) return [whole];
  const parts = text.split(' and ').map((part, i) => conditionOf(i ? `while ${part}` : part));
  return parts.length > 1 && parts.every((c) => c !== null) ? parts : null;
}

/** One place of the played card's own text, or null for one the parser does not read. */
function ownPlaceOf(text: string): OwnPlace | null {
  let m: RegExpMatchArray | null;
  if (
    (m = text.match(/^aboard your (non-)?((?:\[[a-z0-9]+\])+(?: or (?:\[[a-z0-9]+\])+)*) ship(?: at an? (non-)?(\[[a-z0-9]+\]) mission)?$/))
  ) {
    const any = m[2].split(' or ').map(iconsOf);
    // "non-" negates the one token it is attached to: "non-[Bor][Voy]" is a [Voy] ship that is not [Bor] (Telek R'Mor
    // Anachronistic Visitor), and a lone "non-[Fed]" is a ship that is not [Fed].
    const place: OwnPlace =
      m[1] && any[0].length > 1
        ? { kind: 'aboardIconShip', any: [any[0].slice(1), ...any.slice(1)], not: false, without: any[0][0] }
        : { kind: 'aboardIconShip', any, not: !!m[1] };
    if (m[4]) place.missionIcon = { icon: m[4], not: !!m[3] };
    return place;
  }
  if ((m = text.match(/^aboard your \{([^}]+)\}$/))) return { kind: 'aboardShip', title: m[1].trim() };
  if ((m = text.match(/^(?:at|to) the same mission as your \{([^}]+)\}$/))) return { kind: 'sameMissionAsShip', title: m[1].trim() };
  if ((m = text.match(/^(?:at|to) (?:your )?((?:\[[a-z0-9]+\] ?)*)\{([^}]+)\}$/)))
    return { kind: 'atMission', title: m[2].trim(), icons: iconsOf(m[1]) };
  if ((m = text.match(/^(?:at|to) (?:your )?((?:\[[a-z0-9]+\])+) mission$/)))
    return { kind: 'atMission', title: null, icons: iconsOf(m[1]) };
  return null;
}

const TYPE_NOUNS: Record<string, CardSpec['type']> = {
  personnel: 'personnel',
  equipment: 'equipment',
  ship: 'ship',
  ships: 'ship',
  card: 'any',
  cards: 'any',
};

/**
 * The cards of a host's list, "[Voy] personnel, [NA] personnel, and equipment" or "[Pa][TNG] or [AU][TNG]
 * personnel", or null for a list the parser does not read. An item of icons alone takes the type of the
 * next item that has one; an item that names a kind of card and no type ("Holograms", "[Car] Dissidents")
 * is any card of that kind. A cost in the list ("[NA] Dissidents at cost +1") is the cost registry's.
 */
export function cardSpecsOf(text: string): CardSpec[] | null {
  const items = text
    .replace(COST, ' ')
    .split(/,? (?:and|or) |, /)
    .map((s) => s.trim())
    .filter(Boolean);
  const specs: (Omit<CardSpec, 'type'> & { type: CardSpec['type'] | null })[] = [];
  for (const item of items) {
    const icons = item.match(ICONS);
    const rest = item.slice(icons?.[1].length ?? 0).trim();
    const words = rest ? rest.split(/\s+/) : [];
    const type = words.length ? (TYPE_NOUNS[words[words.length - 1]] ?? null) : null;
    const qualifier = (type ? words.slice(0, -1) : words).join(' ');
    if (/[{}]/.test(qualifier) || (!icons && !qualifier && !type)) return null;
    specs.push({ icons: icons ? iconsOf(icons[1]) : [], qualifier: qualifier || null, type: type ?? (qualifier ? 'any' : null) });
  }
  let next: CardSpec['type'] | null = null;
  for (let i = specs.length - 1; i >= 0; i--) {
    if (specs[i].type) next = specs[i].type;
    else if (next) specs[i].type = next;
    else return null;
  }
  return specs.length ? (specs as CardSpec[]) : null;
}

const HOST_KINDS: Record<string, HostClause['kind']> = {
  'aboard this ship': 'aboardThisShip',
  here: 'here',
  'at this mission': 'atThisMission',
};

type HostClause = Exclude<PlaceClause, { kind: 'own' }>;

/** What one sentence with "you may play" is to the model. */
export function classifySentence(sentence: string): SentenceClass {
  const at = sentence.indexOf('you may play');
  if (at < 0) return { kind: 'unread' };
  const prefix = sentence.slice(0, at).replace(/,\s*$/, '').trim();
  let rest = sentence.slice(at + 'you may play'.length).trim();
  const hasCost = /\bat cost [+\-−]?\d+\b/.test(rest);

  const conditions: PlaceCondition[] = [];
  const readConditions = (): boolean => {
    if (!prefix) return true;
    if (!prefix.startsWith('while ')) return false;
    const read = conditionsOf(prefix);
    if (!read) return false;
    conditions.push(...read);
    return true;
  };

  const own = rest.match(/^this (personnel|ship)\b\s*(.*)$/);
  if (own) {
    // The cost and what the cost buys ("at cost +2 … to reveal an opponent's hand") are the cost
    // registry's; a parenthesis ("(it becomes [Kli])") changes no place.
    let place = own[2]
      .replace(/\([^)]*\)/g, ' ')
      .replace(COST, ' ')
      .trim();
    if (hasCost) place = place.replace(/\s*\bto (?!the same mission\b)(?![[{]).*$/, '').trim();
    if (NOT_A_PLACE.test(place)) return { kind: 'notAPlace' };
    if (!place) return hasCost ? { kind: 'costOnly' } : { kind: 'unread' };
    if (!readConditions()) return { kind: 'unread' };
    // "at [HQ]{Bajor} or [HQ]{Cardassia Prime}": a place with no preposition takes the one before it.
    const parts = place.split(/ or (?=at |to |aboard |(?:\[[a-z0-9]+\] ?)*\{)/);
    const places = parts.map((p, i) =>
      ownPlaceOf(i && /^[[{]/.test(p) ? `${parts[i - 1].match(/^(?:at|to) (?:your )?/)?.[0] ?? ''}${p}` : p),
    );
    if (places.some((p) => !p)) return { kind: 'unread' };
    return { kind: 'place', clause: { kind: 'own', conditions, places: places as OwnPlace[] } };
  }

  if (NOT_A_PLACE.test(rest)) return { kind: 'notAPlace' };
  const host = rest.match(/^(.+?) (aboard this ship|here|at this mission)$/);
  if (host) {
    const cards = cardSpecsOf(host[1]);
    if (!cards || !readConditions()) return { kind: 'unread' };
    return { kind: 'place', clause: { kind: HOST_KINDS[host[2]], conditions, cards } };
  }

  // "You may play it at cost +2 …", "you may play them at cost −1": a cost, no place.
  rest = rest.replace(COST, ' ').trim();
  if (hasCost && /^(it|him|her|him or her|them|that event)\b/.test(rest)) return { kind: 'costOnly' };
  return { kind: 'unread' };
}

/** The "you may play" sentences of a game text, each with its class. */
export function placeSentencesOf(gametext: string): { sentence: string; class: SentenceClass }[] {
  return sentencesOf(gametext)
    .filter((s) => s.includes('you may play'))
    .map((sentence) => ({ sentence, class: classifySentence(sentence) }));
}

const ONCE_EACH_TURN_SENTENCE = 'you may do this only once each turn';

const clauseCache = new Map<string, PlaceClause[]>();

/**
 * The clauses of a game text the model reads. Kept by text: `playable:currentDeck` reads each ship's and mission's
 * clauses of the deck once for every card of the search (#2108).
 */
export function placeClausesOf(gametext: string): PlaceClause[] {
  let clauses = clauseCache.get(gametext);
  if (!clauses) {
    const sentences = sentencesOf(gametext);
    clauses = sentences.flatMap((s, i) => {
      const read = s.includes('you may play') ? classifySentence(s) : null;
      if (read?.kind !== 'place') return [];
      const once = read.clause.kind === 'aboardThisShip' && sentences[i + 1] === ONCE_EACH_TURN_SENTENCE;
      return [once ? { ...read.clause, oncePerTurn: true as const } : read.clause] as PlaceClause[];
    });
    clauseCache.set(gametext, clauses);
  }
  return clauses;
}

/**
 * The cards a headquarters' rule admits, "You may play [Kli] cards, [NA] cards, and equipment at this mission.",
 * read with no condition; it throws on a rule the parser does not read, so a definition cannot quote one.
 */
export function atThisMissionCardsOf(rule: string): CardSpec[] {
  const [sentence, ...more] = sentencesOf(rule);
  const read = classifySentence(sentence ?? '');
  if (more.length || read.kind !== 'place' || read.clause.kind !== 'atThisMission' || read.clause.conditions.length)
    throw new Error(`not a headquarters rule: "${rule}"`);
  return read.clause.cards;
}

/**
 * The cards of the host clauses of `text`, "you may play [Voy] personnel, [NA] personnel, and equipment aboard this
 * ship", "… here", "… at this mission", read with no condition; it throws on a text with none, so a definition cannot
 * quote one the parser does not read.
 */
export function hostCardsOf(text: string): CardSpec[] {
  const cards = placeClausesOf(text).flatMap((c) => (c.kind === 'own' ? [] : c.cards));
  if (!cards.length) throw new Error(`no host clause: "${text}"`);
  return cards;
}

/**
 * The places of the played card's own clause in `text`, "you may play this ship at your [DQ] mission" (#3074); it throws on
 * a text with none, so a definition cannot quote one the parser does not read.
 */
export function ownPlacesOf(text: string): OwnPlace[] {
  const places = placeClausesOf(text).flatMap((c) => (c.kind === 'own' ? c.places : []));
  if (!places.length) throw new Error(`no own place clause: "${text}"`);
  return places;
}
