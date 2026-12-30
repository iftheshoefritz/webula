import type { Metadata } from 'next';
import Link from 'next/link';
import { readChangelog } from '../../lib/changelog';
import ChangelogList from './ChangelogList';

export const metadata: Metadata = {
  title: 'About – Webula',
  description: 'About Webula, the Star Trek CCG deck builder, and what changed in it.',
};

// `/about` (#3163) is a static page like `/privacy`: it reads `changelog/` while `yarn build`
// pre-renders it, and nothing reads the folder at run time. The site footer and Settings & help of
// the practice table's game menu link to it.
export default function AboutPage() {
  const weeks = readChangelog();
  return (
    <div className="min-h-screen bg-gradient-page font-body text-text-primary">
      <div className="max-w-3xl mx-auto px-4 py-12 text-2xs">
        <h1 className="text-2xl font-bold mb-6 text-white">About Webula</h1>
        <p className="mb-4">Webula is a card search, deck builder and practice table for the Star Trek CCG Second Edition.</p>
        <p className="mb-8 text-text-secondary">
          The card data comes from the LackeyCCG plugin{' '}
          <a href="https://github.com/eberlems/startrek2e" className="text-accent-light underline hover:text-text-primary">
            eberlems/startrek2e
          </a>
          , and the Beginner Decks from trekcc.org. See the{' '}
          <Link href="/privacy" className="text-accent-light underline hover:text-text-primary">
            Privacy Policy
          </Link>
          .
        </p>

        <h2 className="text-sm font-semibold mb-3 text-white">Changelog</h2>
        <ChangelogList weeks={weeks} />
      </div>
    </div>
  );
}
