import { defineCard } from '../model';
import { type TableView, type ViewCard, inPlay } from '../../tableView';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { missionsCounted, type PerMissionTest } from '../../effectSteps';

const HEADQUARTERS_MISSION: PerMissionTest = { headquarters: true };

// A downloaded card where the download put it: the hand, a pile, in play or beneath a mission.
const downloadedCard = (view: TableView, id: string | undefined): ViewCard | undefined =>
  [...view.hand, ...view.drawDeck, ...view.discard, ...inPlay(view), ...view.missions.flatMap((m) => m.underMission)].find(
    (c) => c.id === id,
  );

// (#2863) The player's half; an opponent's download is not reachable on a solo table (#2242). Mandatory, so it runs with
// no "may"; a hand with fewer cards is discarded whole: "you must perform as much as you can" (Glossary › actions ›
// Effects, p. 15). The downloaded card is in the hand by then, so it may be the one discarded. One effect's download of
// several cards to one place is one download here. A search of the draw deck by hand is no download the log records.
export default defineCard('Rhomboid Dronegar Sector Evade Samaritan Snare', [
  triggered(
    { when: 'cards.downloaded' },
    triggerRow(
      'When a player download an event or interrupt, they must discard a card from hand for each [H] mission they command.',
      'mission',
      {
        kind: 'downloaded',
        where: (event, { view }) =>
          missionsCounted(view, HEADQUARTERS_MISSION) > 0 &&
          event.cards.some((c) => ['event', 'interrupt'].includes(downloadedCard(view, c.id)?.type ?? '')),
      },
      [{ kind: 'discard', of: { kind: 'fromHand', count: 0, perMission: { each: 1, test: HEADQUARTERS_MISSION } } }],
    ),
  ),
]);
