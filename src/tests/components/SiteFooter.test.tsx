import React from 'react';
import { render, screen } from '@testing-library/react';

import SiteFooter from '../../components/SiteFooter';

describe('SiteFooter (#3163)', () => {
  it('links About beside the Privacy Policy', () => {
    render(<SiteFooter />);
    const links = screen.getAllByRole('link');
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['About', '/about'],
      ['Privacy Policy', '/privacy'],
    ]);
    expect(screen.getByTestId('footer-about')).toBe(links[0]);
  });
});
