import React, { useEffect, useRef, useState } from 'react';
import Dialog from '../../../components/Dialog';
import ControlClip from './ControlClip';
import { CONTROL_ROWS, clipFiles, controlsBySection, type ControlColumn, type ControlRow } from './controls';
import { useFinePointer } from '../../../hooks/useFinePointer';

const COLUMNS: { column: ControlColumn; label: string }[] = [
  { column: 'touch', label: 'Touch' },
  { column: 'mouse', label: 'Mouse' },
];

// The Controls panel (#1088), opened from the game menu or by `?controls=1`: every action of the
// table, grouped by section, for touch or for a mouse. It opens on the column of the device
// (`useFinePointer`), and the Touch / Mouse switch shows the other one. The switch is not
// remembered, so every opening follows the device again. A tap on the backdrop or Escape closes
// it, the same as the Game log panel. A test passes its own `rows`.
export default function ControlsPanel({ onClose, rows = CONTROL_ROWS }: { onClose: () => void; rows?: ControlRow[] }) {
  const finePointer = useFinePointer();
  // Null until the player picks a column, so the panel follows the device, which
  // `useFinePointer` reports only after the first render.
  const [picked, setPicked] = useState<ControlColumn | null>(null);
  const column: ControlColumn = picked ?? (finePointer ? 'mouse' : 'touch');

  return (
    <Dialog
      onClose={onClose}
      label="Controls"
      backdropLabel="Close controls"
      title="Controls"
      testId="controls-panel"
      data={{ column }}
      maxWidth="32rem"
      headerExtra={
        <div role="group" aria-label="Show the controls for" className="flex overflow-hidden rounded-sm border border-white/10">
          {COLUMNS.map(({ column: value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={column === value}
              onClick={() => setPicked(value)}
              className={`px-3 py-1 text-2xs ${
                column === value ? 'bg-white/[0.15] text-text-primary' : 'text-text-muted hover:bg-white/[0.08] hover:text-text-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      {controlsBySection(rows).map(({ section, rows: sectionRows }) => (
        <section key={section} className="mb-3 last:mb-0">
          <h3 className="text-3xs uppercase tracking-[0.08em] text-text-muted">{section}</h3>
          <dl className="divide-y divide-solid divide-white/[0.06]">
            {sectionRows.map((row) => {
              const files = clipFiles(row, column);
              return (
                <div key={row.id} data-testid={`control-${row.id}`} className="py-1 text-2xs">
                  <dt className="font-medium text-text-primary">{row.action}</dt>
                  <dd className="text-text-secondary">{row[column]}</dd>
                  {/* Keyed by the file, so a switch of the column loads the other clip. */}
                  {files && (
                    <dd>
                      <ControlClip key={files.webm} files={files} label={`${row.action}, ${column}`} />
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </Dialog>
  );
}
