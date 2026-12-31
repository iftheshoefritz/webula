import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';

import SettingsPage from '../../app/settings/SettingsPage';
import PrivacyPage from '../../app/privacy/page';
import ConsentBanner from '../../components/ConsentBanner';
import useSetting from '../../hooks/useSetting';
import useSearchViewMode from '../../hooks/useSearchViewMode';
import { SETTING_GROUPS, SETTING_IDS, SETTINGS, settingsInGroup, type SettingId } from '../../lib/settings';

jest.mock('next/link', () => {
  return function MockLink({ children, href, ...props }: { children: React.ReactNode; href: string }) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  };
});

function Probe({ id }: { id: SettingId }) {
  const [value] = useSetting(id);
  return <span data-testid={`probe-${id}`}>{JSON.stringify(value)}</span>;
}

function ViewProbe() {
  const [view] = useSearchViewMode();
  return <span data-testid="probe-view">{view}</span>;
}

describe('/settings (#3188)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    localStorage.clear();
    process.env = { ...originalEnv };
    delete process.env.NEXT_PUBLIC_VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_AGENT_BROWSER;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('renders one control per setting, in the group of its entry', () => {
    render(<SettingsPage />);
    for (const group of SETTING_GROUPS) {
      const section = screen.getByTestId(`settings-group-${group.id}`);
      expect(section).toHaveAttribute('id', group.id);
      for (const entry of settingsInGroup(group.id)) {
        expect(within(section).getByTestId(`settings-${entry.id}`)).toBeInTheDocument();
      }
    }
    for (const id of SETTING_IDS) expect(screen.getByTestId(`settings-${id}`)).toBeInTheDocument();
  });

  it('writes a choice in its stored form, and a mounted reader follows', () => {
    render(
      <>
        <SettingsPage />
        <ViewProbe />
        <Probe id="startPage" />
      </>,
    );
    fireEvent.click(screen.getByTestId('settings-searchView-image'));
    expect(localStorage.getItem('search-view-mode-v2')).toBe('"image"');
    expect(screen.getByTestId('probe-view')).toHaveTextContent('image');
    expect(screen.getByTestId('settings-searchView-image')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('settings-startPage-decks'));
    expect(localStorage.getItem('startPage')).toBe('decks');
    expect(screen.getByTestId('probe-startPage')).toHaveTextContent('"decks"');

    fireEvent.click(screen.getByTestId('settings-analyticsConsent-false'));
    expect(localStorage.getItem('analytics_consent')).toBe('false');
  });

  it('disables Lean in with its reason while the carousel is off, and keeps its stored value', () => {
    render(<SettingsPage />);
    fireEvent.click(screen.getByTestId('settings-leanIn'));
    expect(localStorage.getItem('practice-lean-in')).toBe('true');

    fireEvent.click(screen.getByTestId('settings-pileCarousel'));
    expect(localStorage.getItem('practice-pile-carousel')).toBe('false');
    expect(screen.getByTestId('settings-leanIn')).toBeDisabled();
    expect(screen.getByTestId('settings-leanIn-note')).toHaveTextContent(`Needs ${SETTINGS.pileCarousel.label}`);
    expect(screen.getByTestId('settings-leanIn')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('settings-pileCarousel'));
    expect(screen.getByTestId('settings-leanIn')).toBeEnabled();
    expect(screen.getByTestId('settings-leanIn')).toHaveAttribute('aria-pressed', 'true');
  });

  it('resets a group to its defaults, and Reset all resets every group', () => {
    localStorage.setItem('startPage', 'decks');
    localStorage.setItem('practice-pile-carousel', 'false');
    localStorage.setItem('practice-check-rules', 'true');
    localStorage.setItem('search-view-mode-v2', '"image"');
    render(
      <>
        <SettingsPage />
        <Probe id="pileCarousel" />
      </>,
    );

    fireEvent.click(screen.getByTestId('settings-reset-start'));
    expect(localStorage.getItem('startPage')).toBeNull();
    expect(localStorage.getItem('practice-check-rules')).toBe('true');

    fireEvent.click(screen.getByTestId('settings-reset-practice'));
    expect(screen.getByTestId('probe-pileCarousel')).toHaveTextContent('true');
    expect(screen.getByTestId('settings-checkRules')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByTestId('settings-reset-all'));
    expect(screen.getByTestId('settings-searchView-list')).toHaveAttribute('aria-pressed', 'true');
  });

  it('hides the consent banner on an answer, and a Privacy reset shows it again as not answered', async () => {
    await act(async () => {
      render(
        <>
          <SettingsPage />
          <ConsentBanner />
        </>,
      );
    });
    expect(screen.getByText(/We collect anonymous/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('settings-analyticsConsent-true'));
    expect(screen.queryByText(/We collect anonymous/)).not.toBeInTheDocument();
    expect(localStorage.getItem('analytics_consent')).toBe('true');

    fireEvent.click(screen.getByTestId('settings-reset-privacy'));
    expect(localStorage.getItem('analytics_consent')).toBeNull();
    expect(screen.getByText(/We collect anonymous/)).toBeInTheDocument();
    expect(screen.getByTestId('settings-analyticsConsent-true')).toHaveAttribute('aria-pressed', 'false');
  });

  it('hydrates with stored values and no hydration error', async () => {
    localStorage.setItem('search-view-mode-v2', '"image"');
    localStorage.setItem('practice-pile-carousel', 'false');
    const consoleError = jest.spyOn(console, 'error');
    const html = renderToString(<SettingsPage />);
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const onRecoverableError = jest.fn();
    await act(async () => {
      hydrateRoot(container, <SettingsPage />, { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalledWith(expect.stringContaining('Hydration'), expect.anything());
    expect(container.querySelector('[data-testid="settings-searchView-image"]')).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-testid="settings-leanIn"]')).toBeDisabled();
    consoleError.mockRestore();
    container.remove();
  });
});

describe('/privacy and the settings (#3188)', () => {
  it('lists the key of every setting and links to the consent setting', () => {
    render(<PrivacyPage />);
    const keys = screen.getByTestId('privacy-setting-keys');
    for (const id of SETTING_IDS) expect(keys).toHaveTextContent(SETTINGS[id].key);
    expect(screen.getByTestId('privacy-consent-setting')).toHaveAttribute('href', '/settings#privacy');
  });
});
