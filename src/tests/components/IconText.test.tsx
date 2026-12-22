import React from 'react';
import { render, screen } from '@testing-library/react';
import IconText, { INLINE_ICON_MAP } from '../../components/IconText';

// Issue #2661: the one helper that turns a string with `[Xxx]` tokens into text and icons.
describe('IconText', () => {
  it('draws a known token as its icon, between the text runs', () => {
    const { container } = render(<IconText text="Replace a [Rom] personnel" />);
    const img = screen.getByRole('img', { name: 'Rom' });
    expect(img).toHaveAttribute('src', INLINE_ICON_MAP.rom);
    expect(img).toHaveAttribute('title', 'Rom');
    expect(container).toHaveTextContent('Replace a personnel');
    expect(container).not.toHaveTextContent('[Rom]');
  });

  it('leaves an unknown token as its text', () => {
    const { container } = render(<IconText text="[Zzz] x" />);
    expect(container).toHaveTextContent('[Zzz] x');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('leaves a string with no token unchanged', () => {
    const { container } = render(<IconText text="Draw 2 cards" />);
    expect(container.innerHTML).toBe('Draw 2 cards');
  });

  it('draws adjacent tokens as two icons, and matches a code in any case', () => {
    render(<IconText text="[Fed][ds9] and [VID]" />);
    expect(screen.getByRole('img', { name: 'Fed' })).toHaveAttribute('src', INLINE_ICON_MAP.fed);
    expect(screen.getByRole('img', { name: 'ds9' })).toHaveAttribute('src', INLINE_ICON_MAP.ds9);
    expect(screen.getByRole('img', { name: 'VID' })).toHaveAttribute('src', INLINE_ICON_MAP.vid);
  });

  it('draws the quadrants', () => {
    render(<IconText text="a non-[AQ] mission, a [DQ] or [GQ] one" />);
    expect(screen.getAllByRole('img')).toHaveLength(3);
    expect(screen.getByRole('img', { name: 'AQ' })).toHaveAttribute('src', INLINE_ICON_MAP.aq);
  });

  it('renders nothing for an empty text', () => {
    const { container } = render(<IconText text={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
