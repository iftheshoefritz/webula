'use client';

import React, { useMemo, useState } from 'react';
import Dialog from '../../../components/Dialog';

// The picker of a dilemma title for a `nameDilemma` cost choice, "+2: name a dilemma" (#1761): a search box over the
// titles (`nameableDilemmaTitles`: the bot's pile in a bot game, every dilemma title otherwise), at most
// `SHOWN` at a time. A choice hands the title to the page, which charges +2 and keeps the title in one log
// entry. The backdrop, Cancel and Escape close it with no change.

const SHOWN = 50;

export function DilemmaNamePicker({
  title,
  heading,
  closeLabel = 'Cancel',
  titles,
  onChoose,
  onClose,
}: {
  title: string;
  // The heading, "<card title>: name a dilemma or an event" for a placed card named again from its badge (#1789);
  // the cost choice's by default.
  heading?: string;
  // The words of the close button.
  closeLabel?: string;
  titles: string[];
  onChoose: (title: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? titles.filter((t) => t.toLowerCase().includes(q)) : titles;
  }, [query, titles]);
  return (
    <Dialog
      onClose={onClose}
      label={`${title}: name a dilemma`}
      backdropLabel="Cancel naming a dilemma"
      title={heading ?? `${title}: name a dilemma (+2)`}
      testId="dilemma-name-picker"
      maxWidth="22rem"
      maxHeightVh={90}
      bodyClassName="flex flex-col gap-1"
      top={
        <input
          type="search"
          data-testid="dilemma-name-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search dilemmas"
          aria-label="Search dilemmas"
          className="w-full min-h-11 rounded border border-white/10 bg-bg-primary px-2 text-2xs text-text-primary"
        />
      }
      footer={
        <div className="flex justify-end border-t border-white/10 pt-2">
          <button type="button" data-testid="dilemma-name-cancel" onClick={onClose} className="btn-icon min-h-11 w-auto px-3 text-2xs">
            {closeLabel}
          </button>
        </div>
      }
    >
      {matches.slice(0, SHOWN).map((t) => (
        <button
          key={t}
          type="button"
          data-testid="dilemma-name-choice"
          data-dilemma-title={t}
          onClick={() => onChoose(t)}
          className="flex min-h-11 shrink-0 items-center rounded border border-white/10 px-2 text-left text-2xs text-text-primary"
        >
          {t}
        </button>
      ))}
      {matches.length === 0 && <p className="text-2xs text-text-secondary">No dilemma matches.</p>}
      {matches.length > SHOWN && <p className="text-3xs text-text-secondary">{matches.length - SHOWN} more: narrow the search.</p>}
    </Dialog>
  );
}
