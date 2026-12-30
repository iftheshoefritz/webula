import Link from 'next/link';

// The footer of every page, from the root layout. About (#3163) sits beside the Privacy Policy, so
// every page reaches the changelog.
export default function SiteFooter() {
  return (
    <footer className="text-center text-3xs text-gray-500 py-4">
      <Link href="/about" data-testid="footer-about" className="underline hover:text-gray-300">
        About
      </Link>
      <span aria-hidden="true" className="mx-2">
        ·
      </span>
      <Link href="/privacy" className="underline hover:text-gray-300">
        Privacy Policy
      </Link>
    </footer>
  );
}
