interface PreviewBannerProps {
  isPreview: boolean;
}

export function PreviewBanner({ isPreview }: PreviewBannerProps) {
  if (!isPreview) return null;

  return (
    <div className="bg-yellow-100 border-b border-yellow-300 px-4 py-2 text-2xs flex gap-4 flex-wrap">
      <span className="font-semibold text-yellow-800">Preview links:</span>
      <a href="/decks" className="text-blue-700 underline hover:text-blue-900">
        /decks
      </a>
      <a href="/decks?fixture=1" className="text-blue-700 underline hover:text-blue-900">
        /decks?fixture=1
      </a>
      <a href="/decks/practice?fixture=1" className="text-blue-700 underline hover:text-blue-900">
        /decks/practice?fixture=1
      </a>
      <a href="/decks/practice?fixture=1&reset=1" className="text-blue-700 underline hover:text-blue-900">
        /decks/practice?fixture=1&amp;reset=1
      </a>
      <a href="/decks/reports?fixture=1" className="text-blue-700 underline hover:text-blue-900">
        /decks/reports?fixture=1
      </a>
      {/* NextAuth route handlers, not pages: they need a full page load, not <Link>. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/api/auth/signin" className="text-blue-700 underline hover:text-blue-900">
        /api/auth/signin
      </a>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/api/auth/signout" className="text-blue-700 underline hover:text-blue-900">
        /api/auth/signout
      </a>
      <a href="/test-error" className="text-blue-700 underline hover:text-blue-900">
        /test-error
      </a>
      <a href="/test-error?trigger=client" className="text-blue-700 underline hover:text-blue-900">
        /test-error?trigger=client
      </a>
    </div>
  );
}
