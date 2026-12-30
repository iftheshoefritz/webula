import React from 'react';
import { EyeOffIcon } from './practiceIcons';
import { useFinePointer } from '../../../hooks/useFinePointer';

// The one control that hides a panel, a carousel or a layout so the player can look at the table (#3109):
// the big struck-out eye. Each place names what its tap does with `label`. It is not the open eye of a
// pile or of the dilemma stack (`RevealIcon`), which reveals a card.
export default function ViewTableButton({ onClick, label, testId }: { onClick: () => void; label: string; testId: string }) {
  const finePointer = useFinePointer();
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`shrink-0 flex items-center justify-center ${finePointer ? 'btn-icon w-10 h-10' : 'btn-system w-11 h-11'}`}
    >
      <EyeOffIcon className="w-6 h-6" />
    </button>
  );
}
