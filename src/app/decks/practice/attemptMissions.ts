// The missions whose ability acts as an attempt begins (#1759, #1828): the `onAttemptStart` abilities of the mission
// registry (#1907), each a list of effect steps (#2099) that change the opponent's dilemma draw and spend, draw cards
// or download one. Pure: the popup reads it with the mission card, the cards `attemptCards` finds and the slot, and
// the reducer never does. A mission is named by its whole title, so a mission of another title with the same first
// words gets nothing.
import { downloadTakes, type CardSource } from '../../../lib/effectSteps';
import { attemptBeginsOf, type CoreDilemma } from '../../../lib/dilemmaBot/pile/attemptBegins';
import { abilityOf, missionModelOf, missionModelsWith, type AttemptCondition, type AttemptStartChange } from '../../../lib/missionModels';
import { attemptingHolds } from '../../../lib/tableView';
import type { CardInstance } from './tableReducer';
import { affiliationOf } from './keptAffiliation';

/**
 * What the steps of an ability do as the attempt begins, named by its mission, "Class 9 Nebula": the sums of its
 * `changeDraw` and `changeSpend` steps, the cards its fixed `draw` steps draw into the hand, free, and the card of the
 * draw deck its `download` step takes into the hand.
 */
export interface AttemptMissionChange {
  source: string;
  draw: number;
  spend: number;
  drawCards?: number;
  downloadId?: string;
}

/** A change the player may take, a toggle of the popup: "Spend −1", or "Draw 2 cards". */
export interface AttemptMissionOffer extends AttemptMissionChange {
  key: string;
  label: string;
}

export interface AttemptMissionRules {
  auto?: AttemptMissionChange;
  offers: AttemptMissionOffer[];
  /**
   * In a bot game, the bot's dilemmas in the player's core and the size of its dilemma pile (#3191): the popup reads
   * their `attempt.begins` hooks (`coreDilemmaChanges`) from the draw and the spend as the player edits them.
   */
  botCore?: { dilemmas: CoreDilemma[]; pileSize: number };
}

/**
 * What the bot's dilemmas in the player's core do as the attempt begins (#3191, Inferiority), on top of the draw and the
 * spend `draw` and `spend` with the missions' changes: one change per title, and the ids of the copies the bot removes
 * from the game. None outside a bot game.
 */
export function coreDilemmaChanges(
  botCore: AttemptMissionRules['botCore'],
  draw: number,
  spend: number,
): { changes: AttemptMissionChange[]; removed: string[] } {
  if (!botCore?.dilemmas.length) return { changes: [], removed: [] };
  const { changes, removed } = attemptBeginsOf(botCore.dilemmas, draw, spend, botCore.pileSize);
  return { changes, removed };
}

const NONE: AttemptMissionRules = { offers: [] };

// The fewest involved personnel of the `{ min: 6 }` conditions of the missions here.
export const ATTEMPT_MISSION_MIN_PERSONNEL = 6;

// The card data is lowercased; the keywords read "dabo girl. dissident.".
const keywordsOf = (card: { keywords?: string } | undefined): string[] =>
  typeof card?.keywords === 'string'
    ? card.keywords
        .split('.')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
    : [];

/** The cards of the attempted slot and the draw deck, for the rules that read more than the personnel. */
export interface AttemptMissionPlace {
  underMission: CardInstance[];
  drawDeck: CardInstance[];
  /** The mission cards of the player's slots, for an ability of every attempt (#1908, Alpha 5 Approach). */
  missions?: ({ name?: string; originalName?: string } | undefined)[];
  /** The player's core, for a draw of a card for each card there (#2856, Northwest Passage). */
  core?: CardInstance[];
}

const RULES = missionModelsWith('onAttemptStart');

/** The missions with a rule here, by whole title, lowercased (#1759): the model backlog reads it. */
export const ATTEMPT_MISSION_TITLES: ReadonlySet<string> = new Set(RULES.map(({ model }) => model.title.toLowerCase()));

// Whether the condition of an ability holds for the unstopped personnel `personnel` and the slot `place`.
function conditionHolds(condition: AttemptCondition, personnel: CardInstance[], place: AttemptMissionPlace): boolean {
  if (condition.kind === 'noDilemmasBeneath') return !place.underMission.some((c) => c.card?.type === 'dilemma');
  const attempting = personnel.map((c) => ({ affiliation: affiliationOf(c), keywords: keywordsOf(c.card) }));
  return attemptingHolds(attempting, condition.query);
}

// The cards a draw of one card for each card of `source` counts (#2856): the core of the place; no other source here.
const placeSourceCards = (source: CardSource, place: AttemptMissionPlace): CardInstance[] =>
  source.kind === 'core' ? (place.core ?? []) : [];

// What the steps of an ability do, read against the draw deck: null when a download finds no card, or a draw for each
// card of a source counts none, so the ability is not offered. A download takes the top-most card that passes its test.
function changeOf(source: string, change: AttemptStartChange, place: AttemptMissionPlace): AttemptMissionChange | null {
  const { drawDeck } = place;
  let draw = 0;
  let spend = 0;
  let drawCards = 0;
  let downloadId: string | undefined;
  for (const step of change.steps) {
    if (step.kind === 'changeDraw') draw += step.n;
    else if (step.kind === 'changeSpend') spend += step.n;
    else if (step.kind === 'draw' && step.count.kind === 'perSourceCard') {
      // Northwest Passage: "draw a card for each dilemma in your core (limit 3)", counted as the attempt begins.
      const count = step.count;
      const n = Math.min(placeSourceCards(count.source, place).filter((c) => downloadTakes(count, c.card)).length, count.limit ?? Infinity);
      if (!n) return null;
      drawCards += n;
    } else if (step.kind === 'draw') drawCards += step.count.kind === 'fixed' ? step.count.count : 0;
    else if (step.kind === 'download') {
      const of = step.of;
      const copy = of.kind === 'test' ? drawDeck.find((c) => downloadTakes(of, c.card)) : undefined;
      if (!copy) return null;
      downloadId = copy.id;
    }
  }
  return { source, draw, spend, ...(drawCards ? { drawCards } : {}), ...(downloadId ? { downloadId } : {}) };
}

// Two automatic changes are one: their sources joined, their numbers summed, the first download kept.
const mergeChanges = (changes: AttemptMissionChange[]): AttemptMissionChange | undefined => {
  if (!changes.length) return undefined;
  const drawCards = changes.reduce((n, c) => n + (c.drawCards ?? 0), 0);
  const downloadId = changes.find((c) => c.downloadId)?.downloadId;
  return {
    source: changes.map((c) => c.source).join(', '),
    draw: changes.reduce((n, c) => n + c.draw, 0),
    spend: changes.reduce((n, c) => n + c.spend, 0),
    ...(drawCards ? { drawCards } : {}),
    ...(downloadId ? { downloadId } : {}),
  };
};

// The changes of the attempted mission's own ability, `mission` its card.
function ownRules(
  mission: { name?: string; originalName?: string } | undefined,
  personnel: CardInstance[],
  place: AttemptMissionPlace,
): AttemptMissionRules {
  const name = mission?.originalName ?? mission?.name;
  if (typeof name !== 'string') return NONE;
  const model = missionModelOf(name);
  const ability = abilityOf(model, 'onAttemptStart');
  if (!model || !ability || ability.anywhere) return NONE;
  if (!conditionHolds(ability.condition, personnel, place)) return NONE;
  const change = changeOf(model.label, ability.change, place);
  if (!change) return NONE;
  const { offer } = ability.change;
  return offer ? { offers: [{ key: offer.key, label: offer.label, ...change }] } : { auto: change, offers: [] };
}

// The automatic changes of the abilities of every attempt, of the missions of the player's slots, each title once.
function anywhereChanges(personnel: CardInstance[], place: AttemptMissionPlace): AttemptMissionChange[] {
  const seen = new Set<string>();
  return (place.missions ?? []).flatMap((card) => {
    const model = missionModelOf(card?.originalName ?? card?.name);
    const ability = abilityOf(model, 'onAttemptStart');
    if (!model || !ability?.anywhere || seen.has(model.title) || !conditionHolds(ability.condition, personnel, place)) return [];
    seen.add(model.title);
    const change = changeOf(model.label, ability.change, place);
    return change ? [change] : [];
  });
}

/**
 * The changes of the attempted mission: `mission` the mission card, `involved` the away team or the
 * crew, and those of the missions of `place.missions` whose ability changes every attempt. Only the
 * unstopped personnel count, the ones the popup counts.
 */
export function attemptMissionRules(
  mission: { name?: string; originalName?: string } | undefined,
  involved: CardInstance[],
  place: AttemptMissionPlace = { underMission: [], drawDeck: [] },
): AttemptMissionRules {
  const personnel = involved.filter((c) => c.card?.type === 'personnel' && !c.stopped);
  const own = ownRules(mission, personnel, place);
  const anywhere = anywhereChanges(personnel, place);
  if (!anywhere.length) return own;
  const auto = mergeChanges([...(own.auto ? [own.auto] : []), ...anywhere]);
  return { ...(auto ? { auto } : {}), offers: own.offers };
}

/** Whether a change changes the draw or the spend; a draw or a download alone changes neither. */
export const changesNumbers = (change: AttemptMissionChange): boolean => change.draw !== 0 || change.spend !== 0;

/** The text of a change, "Class 9 Nebula: draw −1, spend −1", for the popup and the log. */
export function attemptChangeText(change: AttemptMissionChange): string {
  const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
  const parts = [...(change.draw ? [`draw ${signed(change.draw)}`] : []), ...(change.spend ? [`spend ${signed(change.spend)}`] : [])];
  return `${change.source}: ${parts.join(', ')}`;
}
