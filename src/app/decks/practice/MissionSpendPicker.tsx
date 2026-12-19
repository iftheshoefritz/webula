'use client';

import React from 'react';
import { LAYER_MODAL, LAYER_MODAL_BACKDROP } from '../../../lib/layers';
import { useEscapeLayer } from './useEscapeLayer';
import { safeModalMaxHeight, safeModalWidth } from './useSafeAreaInsets';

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
  useEscapeLayer(onClose);
  return (
    <>
      <button
        type="button"
        className={`fixed inset-0 ${LAYER_MODAL_BACKDROP} bg-black/40`}
        onClick={onClose}
        aria-label="Cancel the download"
      />
      <div
        role="dialog"
        aria-label={`${title}: spend ${counters} ${counters === 1 ? 'counter' : 'counters'} to download`}
        data-testid="mission-spend-picker"
        className={`fixed left-1/2 top-1/2 ${LAYER_MODAL} flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-y-auto rounded-md border border-white/10 bg-bg-secondary p-3 shadow-lg`}
        style={{ maxHeight: safeModalMaxHeight(90), width: safeModalWidth('20rem') }}
      >
        <h2 className="text-sm font-semibold text-text-primary">
          {title}: spend {counters} to download
        </h2>
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            data-testid="mission-spend-choice"
            data-card-choice={c.id}
            onClick={() => onChoose(c.id)}
            className="flex min-h-11 items-center rounded border border-white/10 px-2 text-left text-sm text-text-primary"
          >
            {c.name}
          </button>
        ))}
        <div className="flex justify-end border-t border-white/10 pt-2">
          <button type="button" data-testid="mission-spend-cancel" onClick={onClose} className="btn-icon min-h-11 w-auto px-3 text-sm">
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}
