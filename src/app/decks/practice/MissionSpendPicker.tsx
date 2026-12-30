'use client';

import React from 'react';
import Dialog from '../../../components/Dialog';

// The picker of a mission spend's download (#1754, #2098): one entry per card title in the draw deck that the
// download's test takes (the offer's `candidates`). A choice hands the card's id to the page, which spends the
// `counters` and runs the spend's steps. The backdrop and Escape close it with no change.
export function MissionSpendPicker({
  title,
  counters,
  choices,
  onChoose,
  onClose,
}: {
  title: string;
  counters: number;
  choices: { id: string; name: string }[];
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      onClose={onClose}
      label={`${title}: spend ${counters} ${counters === 1 ? 'counter' : 'counters'} to download`}
      backdropLabel="Cancel the download"
      title={`${title}: spend ${counters} to download`}
      testId="mission-spend-picker"
      maxWidth="20rem"
      maxHeightVh={90}
      bodyClassName="flex flex-col gap-2"
      footer={
        <div className="flex justify-end border-t border-white/10 pt-2">
          <button type="button" data-testid="mission-spend-cancel" onClick={onClose} className="btn-icon min-h-11 w-auto px-3 text-2xs">
            Cancel
          </button>
        </div>
      }
    >
      {choices.map((c) => (
        <button
          key={c.id}
          type="button"
          data-testid="mission-spend-choice"
          data-card-choice={c.id}
          onClick={() => onChoose(c.id)}
          className="flex min-h-11 items-center rounded border border-white/10 px-2 text-left text-2xs text-text-primary"
        >
          {c.name}
        </button>
      ))}
    </Dialog>
  );
}
