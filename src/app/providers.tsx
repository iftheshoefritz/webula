'use client';
import { SessionProvider } from 'next-auth/react';
import posthog from 'posthog-js';
import { PostHogProvider } from 'posthog-js/react';
import { Suspense, useEffect, useRef } from 'react';
import PostHogPageView from '../components/PostHogPageView';
import { PlaytestCardsProvider } from '../hooks/usePlaytestCards';
import useSetting from '../hooks/useSetting';
import { readSetting } from '../lib/settings';

// The analytics mode follows the setting `analyticsConsent`, whoever writes it: the consent banner,
// the page `/settings` (#3188), or another tab. Without consent, or before an answer, PostHog runs
// in its anonymous, cookieless mode. A change switches the mode at once with `set_config`, since a
// second `posthog.init` on a loaded instance is a no-op. `set_config` moves what PostHog stores to
// the new persistence and clears the old one; a withdrawal then `reset`s the identity, so the
// anonymous mode starts from a fresh id held only in memory.
const ANONYMOUS_CONFIG = {
  persistence: 'memory',
  ip: false,
  person_profiles: 'never',
  autocapture: false,
  disable_session_recording: true,
} as const;

// The defaults of posthog-js that the anonymous mode overrides.
const CONSENTED_CONFIG = {
  persistence: 'localStorage+cookie',
  person_profiles: 'identified_only',
  autocapture: true,
  disable_session_recording: false,
} as const;

export function PostHogInit({ children }: { children: React.ReactNode }) {
  const [consent] = useSetting('analyticsConsent');
  // The mode PostHog runs in, or null before the first init.
  const consentedMode = useRef<boolean | null>(null);

  useEffect(() => {
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      posthog.captureException(event.reason);
    };
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => window.removeEventListener('unhandledrejection', handleUnhandledRejection);
  }, []);

  // `consent` is only the trigger: the hydrating render reads the default, so the mode comes from
  // the stored value, and a consenting visitor never starts anonymous.
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
    if (!key) return;
    const consented = readSetting('analyticsConsent') === true;

    if (consentedMode.current === null) {
      posthog.init(key, { api_host: host, capture_pageview: false, ...(consented ? {} : ANONYMOUS_CONFIG) });
    } else if (consented && !consentedMode.current) {
      posthog.set_config(CONSENTED_CONFIG);
    } else if (!consented && consentedMode.current) {
      posthog.set_config(ANONYMOUS_CONFIG);
      posthog.reset(true);
    }
    consentedMode.current = consented;
  }, [consent]);

  return (
    <PostHogProvider client={posthog}>
      <Suspense fallback={null}>
        <PostHogPageView />
      </Suspense>
      {children}
    </PostHogProvider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <PlaytestCardsProvider>
        <PostHogInit>{children}</PostHogInit>
      </PlaytestCardsProvider>
    </SessionProvider>
  );
}
