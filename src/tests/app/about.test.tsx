import React from 'react';
import { render, screen, within } from '@testing-library/react';

import AboutPage from '../../app/about/page';
import ChangelogList from '../../app/about/ChangelogList';
import { groupByWeek, parseChangelogFile } from '../../lib/changelog';

describe('/about (#3163)', () => {
  it('lists the weeks newest first, and links each line to its issue, pull request or commit', () => {
    const weeks = groupByWeek([
      ...parseChangelogFile('2026-W51.md', '# 2026-12-14\n\n- Search: an older line (a1b2c3d)\n'),
      ...parseChangelogFile('3163.md', '# 2026-12-30\n\n- About: a newer line (#3163, #3164)\n'),
    ]);
    render(<ChangelogList weeks={weeks} />);
    const sections = screen.getAllByTestId('about-changelog-week');
    expect(sections.map((s) => within(s).getByRole('heading').textContent)).toEqual(['Week of 2026-12-28', 'Week of 2026-12-14']);
    expect(within(sections[0]).getByRole('link', { name: '#3163' })).toHaveAttribute(
      'href',
      'https://github.com/iftheshoefritz/webula/issues/3163',
    );
    expect(within(sections[0]).getByRole('link', { name: '#3164' })).toBeInTheDocument();
    expect(within(sections[1]).getByRole('link', { name: 'a1b2c3d' })).toHaveAttribute(
      'href',
      'https://github.com/iftheshoefritz/webula/commit/a1b2c3d',
    );
  });

  it('renders the changelog of the changelog/ folder', () => {
    render(<AboutPage />);
    expect(screen.getByRole('heading', { name: 'About Webula' })).toBeInTheDocument();
    expect(screen.getAllByTestId('about-changelog-entry').length).toBeGreaterThan(0);
  });
});
