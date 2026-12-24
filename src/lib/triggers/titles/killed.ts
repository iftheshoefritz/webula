// The filter of a "When your <personnel> is killed" row (#2637): the printed card of a killed personnel, which the
// `killed` event names only by its instance id and name. Only a dilemma Resolve's `kill` gives that event, so the
// personnel is in the discard pile by the time the row is offered; a personnel discarded by hand is no kill and offers
// nothing. The rows are in the card definitions (`src/lib/cards/`).

import { cardTitleOf } from '../../cardTitle';
import { isCommanderOf } from '../../commander';
import { downloadTakes, type DownloadTest } from '../../effectSteps';
import type { GameEventOf, TriggerContext } from '../model';

/**
 * Whether a personnel of the `killed` event passes `test`, read from its printed card in the discard pile: We're
 * Everywhere's "your Shape-shifter", Shri-tal's "your [Car] personnel". A killed card no longer in the discard pile
 * passes nothing.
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
