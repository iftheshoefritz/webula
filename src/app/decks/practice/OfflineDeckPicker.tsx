// The offline decks to play instead (#1053, part 4 of #1047). Offline, the practice table shows
// this list in two places: in place of a table whose deck is not available offline, and in place
// of the Drive picker of Load deck. Both build on the shared Drive picker pieces (#1110), so the
// offline picker looks and closes like the online `PracticeDeckPicker`.
//
// Each deck offers the same choice as the online picker's last step (#2120): Play, a plain game
// with the deck's own dilemmas, and Play against the bot, which lists the bot piles downloaded with
// any offline deck. A bot-only record (`OfflineDeck.botOnly`) has no plain game, so no Play.
// A record with a pending edit (#2277) also offers to play the edit with text cards (#2299), since
// the edit's new cards have no image offline until it completes online.

import { useState } from 'react';
import { FaArrowLeft, FaPlay, FaRobot } from 'react-icons/fa';
import { DriveModalShell } from '../../../components/drivePicker/DriveModalShell';
import { DriveListRow } from '../../../components/drivePicker/DriveListRow';
import { OfflineBotPile, OfflineDeck } from './offlineDecks';
import { formatBytes } from './OfflineMenuView';

// A pick: the record, and the bot pile of a bot game, absent for a plain game.
export type OfflineChoice = (deck: OfflineDeck, pile?: OfflineBotPile) => void;

const TEXT_BUTTON_CLASS =
  'h-6 px-2 text-xs bg-white/[0.05] border border-white/10 rounded-md text-text-secondary ' +
  'hover:text-text-primary hover:bg-white/[0.1] transition-colors duration-150 cursor-pointer';

export function OfflineDeckList({
  decks,
  botPiles = [],
  onChoose,
  onPlayEdit,
}: {
  decks: OfflineDeck[];
  botPiles?: OfflineBotPile[];
  onChoose: OfflineChoice;
  // Plays a record's pending edit with text cards; absent, the row offers no edit.
  onPlayEdit?: (deck: OfflineDeck) => void;
}) {
  // The deck whose bot game the player is choosing a pile for; null shows the decks.
  const [botDeck, setBotDeck] = useState<OfflineDeck | null>(null);

  if (decks.length === 0) {
    return <p className="text-center text-sm text-text-muted">No decks are available offline.</p>;
  }
  if (botDeck) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 px-1 pb-1">
          <button type="button" aria-label="Back" className={TEXT_BUTTON_CLASS} onClick={() => setBotDeck(null)}>
            <FaArrowLeft className="inline mr-1" />Back
          </button>
          <span className="min-w-0 truncate text-sm text-text-muted">The bot&apos;s dilemma pile for {botDeck.name}</span>
        </div>
        <div className="max-h-64 overflow-y-auto overflow-x-hidden" data-testid="offline-deck-bot-pile">
          <ul className="w-full divide-y divide-white/[0.06]">
            {botPiles.map((pile) => (
              <DriveListRow key={pile.id} name={pile.name}>
                <button
                  type="button"
                  aria-label={`Play against the bot with the dilemmas of ${pile.name}`}
                  data-testid={`bot-pile-${pile.id}`}
                  className={TEXT_BUTTON_CLASS}
                  onClick={() => onChoose(botDeck, pile)}
                >
                  Play
                </button>
              </DriveListRow>
            ))}
          </ul>
        </div>
      </div>
    );
  }
  return (
    <div className="max-h-64 overflow-y-auto overflow-x-hidden">
      <ul data-testid="offline-deck-choices" className="w-full divide-y divide-white/[0.06]">
        {decks.map((d) => (
          <DriveListRow key={d.fingerprint} name={d.name}>
            <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
              <span className="text-xs text-text-muted">{formatBytes(d.bytes)}</span>
              {botPiles.length > 0 && (
                <button
                  type="button"
                  aria-label={`Play ${d.name} against the bot`}
                  data-testid="offline-deck-play-bot"
                  className="btn-icon btn-icon-sm"
                  onClick={() => setBotDeck(d)}
                >
                  <FaRobot/>
                </button>
              )}
              {onPlayEdit && d.pendingEdit && !d.botOnly && (
                <button
                  type="button"
                  aria-label={`Play the edit of ${d.name} with text cards`}
                  data-testid="offline-deck-play-edit"
                  className={TEXT_BUTTON_CLASS}
                  onClick={() => onPlayEdit(d)}
                >
                  Play edit
                </button>
              )}
              {!d.botOnly && (
                <button
                  type="button"
                  aria-label={`Play ${d.name}`}
                  className="btn-icon btn-icon-sm"
                  onClick={() => onChoose(d)}
                >
                  <FaPlay/>
                </button>
              )}
            </div>
          </DriveListRow>
        ))}
      </ul>
    </div>
  );
}

// Load deck while offline: Google Drive is out of reach, so the picker offers the offline decks.
export function OfflineDeckPicker({
  decks,
  botPiles,
  onChoose,
  onPlayEdit,
  onClose,
}: {
  decks: OfflineDeck[];
  botPiles?: OfflineBotPile[];
  onChoose: OfflineChoice;
  onPlayEdit?: (deck: OfflineDeck) => void;
  onClose: () => void;
}) {
  return (
    <DriveModalShell title="Load deck" onClose={onClose} dialogLabel="Load deck" testId="offline-deck-picker">
      <p className="px-1 text-text-primary">You are offline — Google Drive is not available.</p>
      <p className="px-1 mb-2 text-sm text-text-muted">Decks available offline:</p>
      <OfflineDeckList decks={decks} botPiles={botPiles} onChoose={onChoose} onPlayEdit={onPlayEdit} />
    </DriveModalShell>
  );
}
