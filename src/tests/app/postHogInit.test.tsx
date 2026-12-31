import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import posthog from 'posthog-js';

import { PostHogInit } from '../../app/providers';
import SettingsPage from '../../app/settings/SettingsPage';
import ConsentBanner from '../../components/ConsentBanner';

jest.mock('posthog-js', () => ({
  __esModule: true,
  default: { init: jest.fn(), set_config: jest.fn(), reset: jest.fn(), captureException: jest.fn() },
}));
jest.mock('posthog-js/react', () => ({
  PostHogProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('../../components/PostHogPageView', () => () => null);
jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

const mocked = posthog as unknown as { init: jest.Mock; set_config: jest.Mock; reset: jest.Mock };

describe('PostHogInit follows analytics consent (#3188)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    process.env = { ...originalEnv, NEXT_PUBLIC_POSTHOG_KEY: 'key', NEXT_PUBLIC_POSTHOG_HOST: 'https://ph' };
    delete process.env.NEXT_PUBLIC_VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_AGENT_BROWSER;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  const mount = async (children: React.ReactNode = null) => {
    await act(async () => {
      render(<PostHogInit>{children}</PostHogInit>);
    });
  };

  it('starts in the consented mode for a stored consent, with no switch', async () => {
    localStorage.setItem('analytics_consent', 'true');
    await mount();
    expect(mocked.init).toHaveBeenCalledTimes(1);
    expect(mocked.init.mock.calls[0][1]).not.toHaveProperty('persistence');
    expect(mocked.set_config).not.toHaveBeenCalled();
  });

  it('switches both ways at once when the page writes the setting', async () => {
    await mount(<SettingsPage />);
    expect(mocked.init.mock.calls[0][1]).toMatchObject({ persistence: 'memory', person_profiles: 'never' });

    fireEvent.click(screen.getByTestId('settings-analyticsConsent-true'));
    expect(mocked.set_config).toHaveBeenLastCalledWith(expect.objectContaining({ persistence: 'localStorage+cookie' }));
    expect(mocked.reset).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('settings-analyticsConsent-false'));
    expect(mocked.set_config).toHaveBeenLastCalledWith(expect.objectContaining({ persistence: 'memory', person_profiles: 'never' }));
    expect(mocked.reset).toHaveBeenCalledWith(true);
    expect(mocked.init).toHaveBeenCalledTimes(1);
  });

  it('a Privacy reset of a consent goes back to the anonymous mode', async () => {
    localStorage.setItem('analytics_consent', 'true');
    await mount(<SettingsPage />);
    fireEvent.click(screen.getByTestId('settings-reset-privacy'));
    expect(mocked.set_config).toHaveBeenCalledTimes(1);
    expect(mocked.set_config).toHaveBeenCalledWith(expect.objectContaining({ persistence: 'memory' }));
    expect(mocked.reset).toHaveBeenCalledWith(true);
  });

  it('switches when the banner accepts', async () => {
    await mount(<ConsentBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(mocked.set_config).toHaveBeenCalledWith(expect.objectContaining({ persistence: 'localStorage+cookie' }));
  });

  it('switches on a write of another tab', async () => {
    await mount();
    localStorage.setItem('analytics_consent', 'true');
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'analytics_consent' }));
    });
    expect(mocked.set_config).toHaveBeenCalledWith(expect.objectContaining({ persistence: 'localStorage+cookie' }));
  });
});
