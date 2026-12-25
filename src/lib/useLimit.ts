// The use limit of an ability (#1834): "You may do this only once each turn" and "(limit two per turn)" limit how
// often a card's ability is used. One field, shared by the order rows, the trigger rows, the mission spends and
// reveals, and the table uses of a play cost, and one reader of the log (`abilityUsesThisTurn` in `game/record/facts.ts`)
// that counts the uses of an ability this turn, so an undo gives a use back and the next turn starts again.
//
// Since #2075 a limit may count the uses on one dilemma instead (`per: 'dilemma'`), by the id of the faced dilemma
// that the use entries record: "Response actions triggered "when" personnel are "facing a dilemma" can only be used
// once per dilemma" (Rulebook v4, Glossary › actions › Response actions, p. 15). The rule sets that limit, not the card
// text, so no clause reads as one: the trigger layer (`pendingTriggersOf`) adds it to every "When … facing a dilemma"
// row. A "While" action keeps only its own text's limit.
//
// A limit may also count the uses of the whole game (`per: 'game'`, #2113): "once a game", the bot's use of a
// `botDeck` row. Its count runs over the whole effective log, so an undo of the use gives it back.
//
// And the uses of one mission attempt (`per: 'attempt'`, #2563): "You may do this only once each mission attempt.", the
// uses since the last start of an attempt in the effective log, so the next attempt starts again.
//
// It imports no React and no reducer.

/** At most `times` uses each turn, on each dilemma faced, in each mission attempt, or in the whole game. */
export interface UseLimit {
  per: 'turn' | 'dilemma' | 'attempt' | 'game';
  times: number;
  /**
   * The uses of every copy of the card count together (#2402), not those of one card in play: "You may only play one
   * copy of this interrupt each turn." (Homeward Bound, For Cardassia!, Torture). The uses are counted by card title.
   */
  allCopies?: true;
}

/** At most `times` uses each turn, "(limit two per turn)". */
export const limitPerTurn = (times: number): UseLimit => ({ per: 'turn', times });

/** "You may do this only once each turn." */
export const ONCE_EACH_TURN: UseLimit = limitPerTurn(1);

/** At most `times` uses on each dilemma faced (#2075). */
export const limitPerDilemma = (times: number): UseLimit => ({ per: 'dilemma', times });

/** "Once per dilemma": the rule's limit of a "When … facing a dilemma" response (Glossary › actions, p. 15). */
export const ONCE_PER_DILEMMA: UseLimit = limitPerDilemma(1);

/** "You may only play one copy of this interrupt each turn." (#2402): one use each turn of all the copies together. */
export const ONE_COPY_EACH_TURN: UseLimit = { per: 'turn', times: 1, allCopies: true };

/** "You may do this only once each mission attempt." (#2563): at most one use in each mission attempt. */
export const ONCE_EACH_ATTEMPT: UseLimit = { per: 'attempt', times: 1 };

/** "Once a game" (#2113): at most one use in the whole game. */
export const ONCE_PER_GAME: UseLimit = { per: 'game', times: 1 };

/** Whether `limit` is a well-formed use limit, so a malformed save reads as no limit. */
export const isUseLimit = (limit: unknown): limit is UseLimit => {
  const l = limit as UseLimit | null | undefined;
  return (
    !!l &&
    (l.per === 'turn' || l.per === 'dilemma' || l.per === 'attempt' || l.per === 'game') &&
    typeof l.times === 'number' &&
    Number.isInteger(l.times) &&
    l.times >= 1
  );
};

/** Whether an ability used `uses` times this turn, on this dilemma, in this attempt or in the game, may be used again: always with no limit. */
export const withinUseLimit = (limit: UseLimit | undefined, uses: number): boolean => !limit || uses < limit.times;

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/**
 * The use limit a clause of card text states, or null: "only once each turn", "only do this once each turn" and
 * "only once per turn" are
 * `times: 1`, and so is "the first dilemma … each turn"; "(limit three per turn)" is `times: 3`.
 * "(limit two cards per turn)" limits cards, not uses, and is none.
 */
export function clauseUseLimit(text: string): UseLimit | null {
  const t = text.toLowerCase();
  // "You may only play one copy of this interrupt each turn." and "You may play only one copy of …" (#2402).
  if (/\b(?:only play|play only) one copy of this \w+ each turn\b/.test(t)) return ONE_COPY_EACH_TURN;
  if (/\bonly (?:do this )?once (each|per) turn\b/.test(t) || /\bthe first\b[^.]*\beach turn\b/.test(t)) return ONCE_EACH_TURN;
  // "You may do this only once each dilemma" (#2085, Borg Queen Guardian of the Hive).
  if (/\bonly (?:do this )?once (each|per) dilemma\b/.test(t)) return ONCE_PER_DILEMMA;
  // "You may do this only once each mission attempt." (#2563, Vulcan Mindmeld).
  if (/\bonly (?:do this )?once (each|per) (?:mission )?attempt\b/.test(t)) return ONCE_EACH_ATTEMPT;
  // "make this ship attributes +1 (limit +2) until the end of the turn" (#3051, I.S.S. Avenger Admiral's Ship): each use
  // adds +1 to a total of at most +2, so two uses each turn. A counted change ("For each …") has no uses to limit.
  const total = /\+(\d+) \(limit \+(\d+)\) until the end of (?:this|the) turn\b/.exec(t);
  if (total && !/\bfor each\b/.test(t)) {
    const [by, most] = [Number(total[1]), Number(total[2])];
    return by >= 1 && most % by === 0 && most >= by ? limitPerTurn(most / by) : null;
  }
  const m = /\(limit (\w+) (?:times )?per turn\)/.exec(t);
  if (!m) return null;
  const times = NUMBERS[m[1]] ?? (m[1] === 'once' ? 1 : m[1] === 'twice' ? 2 : Number(m[1]));
  return Number.isInteger(times) && times >= 1 ? limitPerTurn(times) : null;
}
