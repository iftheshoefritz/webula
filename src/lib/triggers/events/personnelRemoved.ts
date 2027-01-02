// The data half of the family `personnelRemoved` (#3297, batch 4 of #3184): the shapes and the specs of `stopped`,
// `killed`, `brigged`, `commandLost` and `unstopped`, and the filters of the "When your <personnel> is killed" rows
// (#2637). The game half, the readers of the log, is `src/app/decks/practice/game/events/personnelRemoved.ts`. A new
// filter changes this file and the card definition that uses it; a new fact on an event changes this file's shape and
// the game half's reader.
//
// - `stopped`, `killed`, `brigged`: the personnel, and whether a dilemma did it. Only a dilemma Resolve's `kill` is a
//   kill: a drag to the discard pile is not. One of a bot's Resolve names the dilemma (#2166), by the instance id its
//   entry records; an entry of a save from before #2166 records none for a dilemma resolved at one press;
// - `commandLost`: the player's personnel an opponent took command of (#2452), from a dilemma Resolve's `takeCommand`
//   op alone: "It is possible for an opponent to take command of one of your cards during a game. … You remain the
//   owner of a card for the entire game" (Play and Draw Cards › Important Game Terms, p. 9). The cards, the dilemma
//   that did it, and `owner`, the side of the cause: `'bot'`, because a bot's Resolve plays the bot's pile. A stop is
//   not a loss of command: "When your card is stopped, you do not "lose command" of that card." (Glossary › stopped,
//   p. 19);
// - `unstopped`: a use of the verb `unstop` (#2347, Glossary › stopped, p. 19), read back from its record
//   (`stoppedEventsOf` of the game half): the personnel unstopped, each with its instance id where the table still
//   holds it. Not the unstop of every stopped card at the end of the turn. No row listens yet.
//
// Other families give this family's events too: the attempt's fail its 5.c stop, combat's end its stop, a dilemma's
// Resolve its stops, kills, brigs and takes of command (`partEvents` of `gameEvents.ts`). The rows are in the card
// definitions (`src/lib/cards/`); the filters name no card.

import { cardTitleOf } from '../../cardTitle';
import { isCommanderOf } from '../../commander';
import { downloadTakes, type DownloadTest } from '../../effectSteps';
import type { GameEventCard, GameEventOf, TriggerContext } from '../model';
import type { EventSpec } from './contract';

// One member for each kind, so `GameEventOf<'stopped'>` finds it (#2166).
type PersonnelRemovedEvent<K extends 'stopped' | 'killed' | 'brigged' | 'commandLost'> = {
  kind: K;
  cards: GameEventCard[];
  byDilemma: boolean;
  dilemma?: GameEventCard;
};

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface PersonnelRemovedEventBodyOf {
  // `attempt` (#2643): the attempt in progress at the stop, its slot and its ship, so a row hears a stop "while
  // attempting a mission". Absent outside an attempt, and on the stop of a fail (5.c), which comes after it ended.
  stopped: PersonnelRemovedEvent<'stopped'> & { attempt?: { missionIndex: number; shipId?: string } };
  // `attempt` (#2882, #2866): as a stop's, the attempt the dilemma's kill came from, so a row reads "present" there (William T.
  // Riker Skilled Commander, Laavros Kreetassan Civil Servant), the killed personnel being in the discard pile by then.
  killed: PersonnelRemovedEvent<'killed'> & { attempt?: { missionIndex: number; shipId?: string } };
  brigged: PersonnelRemovedEvent<'brigged'>;
  commandLost: PersonnelRemovedEvent<'commandLost'> & { owner: 'player' | 'bot' };
  unstopped: { kind: 'unstopped'; cards: GameEventCard[] };
}

type PersonnelRemovedKind = keyof PersonnelRemovedEventBodyOf;

const cards = (e: { cards: GameEventCard[] }): GameEventCard[] => e.cards;

/** Their specs: the step of each, and the cards it is about; none has a mission. */
export const personnelRemovedSpecs: { [K in PersonnelRemovedKind]: EventSpec<GameEventOf<K>> } = {
  stopped: { step: 'stopped', subjects: cards },
  unstopped: { step: 'unstopped', subjects: cards },
  killed: { step: 'killed', subjects: cards },
  brigged: { step: 'brigged', subjects: cards },
  commandLost: { step: 'command.lost', subjects: cards },
};

/**
 * Whether a personnel of the `killed` event passes `test`, read from its printed card in the discard pile: We're
 * Everywhere's "your Shape-shifter", Shri-tal's "your [Car] personnel". A killed card no longer in the discard pile
 * passes nothing. Only a dilemma Resolve's `kill` gives that event, so the personnel is in the discard pile by the time
 * the row is offered; a personnel discarded by hand is no kill and offers nothing.
 */
export const killedPersonnelPasses =
  (test: DownloadTest[]) =>
  (event: GameEventOf<'killed'>, { view }: TriggerContext): boolean =>
    event.cards.some((c) => {
      const card = view.discard.find((d) => d.id === c.id);
      return !!card && card.type === 'personnel' && downloadTakes({ test }, card.row);
    });

/**
 * Whether a personnel of the `killed` event was the Commander of the ship of the attempt under way (#2799), read from its
 * printed card in the discard pile with `isCommanderOf`: Richard Castillo Assuming Command's "your corresponding
 * Commander present aboard his or her ship". "This keyword used on personnel is always followed by a colon and the name
 * of a ship, establishing a corresponding relationship between the personnel and ship." (Glossary › Commander, p. 16) A
 * dilemma kills a personnel of the attempting group, so of a space attempt one aboard the attempting ship; a planet
 * attempt has no ship, and passes nothing.
 */
export const killedCommanderOfAttemptingShip = (event: GameEventOf<'killed'>, { view }: TriggerContext): boolean => {
  const at = view.attempt;
  const ship = at?.shipId === undefined ? undefined : view.missions[at.missionIndex]?.ships.find((s) => s.id === at.shipId);
  if (!ship) return false;
  const title = ship.cardTitle ?? cardTitleOf(ship.title).toLowerCase();
  return event.cards.some((c) => {
    const card = view.discard.find((d) => d.id === c.id);
    return !!card && card.type === 'personnel' && isCommanderOf(String(card.row?.keywords ?? ''), title);
  });
};
