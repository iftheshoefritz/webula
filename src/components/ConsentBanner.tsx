'use client';

import Link from 'next/link';
import useSetting from '../hooks/useSetting';
import { useHydrated } from '../hooks/useLocalStorage';

// Preview deployments and the dev server of an agent browser check (NEXT_PUBLIC_AGENT_BROWSER=1) have
// no real visitor to ask. There the banner only covers the bottom of the page and blocks clicks and drags.
function bannerIsDisabled() {
  return process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview' || process.env.NEXT_PUBLIC_AGENT_BROWSER === '1';
}

// The banner shares the setting with the page `/settings` (#3188): an answer there hides it, and a
// reset of Privacy there shows it again. It only writes the answer; `PostHogInit` of
// `src/app/providers.tsx` switches the analytics mode.
export default function ConsentBanner() {
  const [consent, setConsent] = useSetting('analyticsConsent');
  // Hidden on the server and through hydration, so the pre-rendered page has no banner.
  const hydrated = useHydrated();

  if (!hydrated || bannerIsDisabled() || consent !== null) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-gray-900 border-t border-gray-700 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-2xs text-gray-300">
      <p>
        All your decks stay in your browser or Google Drive — no one else can access them. We collect anonymous, cookieless page-view counts
        (no IP, no persistent ID) to understand site usage. Accepting enables additional analytics to help us improve the site.{' '}
        <Link href="/privacy" className="underline text-blue-400">
          Privacy Policy
        </Link>
      </p>
      <div className="flex gap-2 shrink-0">
        <button onClick={() => setConsent(true)} className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded">
          Accept
        </button>
        <button onClick={() => setConsent(false)} className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 text-white rounded">
          Decline
        </button>
      </div>
    </div>
  );
}
