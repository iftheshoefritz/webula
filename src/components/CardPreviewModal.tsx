import React, { useEffect } from 'react';
import ReactDOM from 'react-dom';
import CardImage, { type CardImageRow } from './CardImage';

type CardPreviewModalProps = {
  // The image URL, from `cardImageUrl` (#1614).
  imageSrc: string;
  name: string;
  // The card, so an image that does not load shows its text (#2298); a caller with no row keeps
  // `CardMissing.jpg`.
  row?: CardImageRow | null;
  // A z-index class; the default `z-50` sits below a modal of the practice table (#899).
  layer?: string;
  onClose: () => void;
};

const CardPreviewModal: React.FC<CardPreviewModalProps> = ({ imageSrc, name, row, layer = 'z-50', onClose }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const modal = (
    <div className={`fixed inset-0 ${layer} flex items-end justify-center`} onClick={onClose}>
      <div className="absolute inset-0 bg-black/60" />
      <div className="relative pb-6 px-4 flex justify-center" onClick={(e) => e.stopPropagation()}>
        <div className="relative">
          <CardImage
            large
            row={row}
            src={imageSrc}
            alt={name}
            width={288}
            height={400}
            loading="lazy"
            className="rounded-xl block"
            // On a short screen, such as a phone in landscape, the width shrinks so the whole card
            // fits above the bottom padding (#493).
            style={{ width: 'min(288px, calc((100dvh - 3rem) * 288 / 403))' }}
          />
          <div className="absolute inset-0 rounded-xl shadow-[inset_0_0_0_6px_black] pointer-events-none" />
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(modal, document.body);
};

export default CardPreviewModal;
