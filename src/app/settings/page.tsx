import type { Metadata } from 'next';
import SettingsPage from './SettingsPage';

export const metadata: Metadata = {
  title: 'Settings – Webula',
  description: 'Every setting of Webula: the search results, the start page, the practice table and analytics.',
};

// `/settings` (#3188) is a static page like `/about`; the client component reads every setting
// after hydration. `SettingsPage.tsx` holds its rules.
export default function Page() {
  return <SettingsPage />;
}
