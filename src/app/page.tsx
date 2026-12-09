import { Suspense } from 'react';
import type { Metadata } from 'next';
import { loadCards } from '../lib/loadCards';
import { filterCards } from '../lib/filterCards';
import { getCardCounts, cardTitleDisplay } from '../lib/cardCount';
import CardSearchClient from '../components/CardSearchClient';
import { cardImageUrl } from '../lib/cardImageUrl';

// On Vercel preview deployments, NEXT_PUBLIC_BASE_URL (from .env.production) is always
// 'https://webula.app', so OG image URLs would point to production rather than the preview
// host where the images actually live. Use VERCEL_URL (set automatically per-deployment)
// for previews so Discord can fetch the card images from the correct host.
const BASE_URL =
  process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : (process.env.NEXT_PUBLIC_BASE_URL ?? 'https://webula.app');

export async function generateMetadata(
  { searchParams }: { searchParams: Promise<{ q?: string }> }
): Promise<Metadata> {
  const params = await searchParams;
  const query = params.q ?? '';
  const { data, columns } = loadCards();
  const results = query ? filterCards(data, columns, query) : data;
  // Worded by title, like the count label: the number and the preview names both count titles.
  const uniqueTitles = [...new Set(results.map(cardTitleDisplay))];
  const uniqueCount = getCardCounts(results).unique;

  const title = query
    ? `Webula – "${query}" (${uniqueCount} title${uniqueCount !== 1 ? 's' : ''})`
    : 'Webula – Star Trek CCG Card Search';

  let description: string;
  if (!query) {
    description = 'Search the Star Trek CCG card database.';
  } else if (uniqueCount === 1) {
    description = `1 title matches "${query}" in Webula 2e search.`;
  } else {
    const previewNames = uniqueTitles.slice(0, 3);
    const namesStr = previewNames.join(', ');
    const suffix = uniqueCount > 3 ? ` & more — search Webula 2e` : ` — search Webula 2e`;
    description = `${uniqueCount} titles: ${namesStr}${suffix}`;
  }

  const imageUrl =
    uniqueCount === 1
      ? `${BASE_URL}${cardImageUrl(results[0])}`
      : `${BASE_URL}/og-default.png`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [uniqueCount === 1 ? { url: imageUrl, width: 357, height: 497 } : { url: imageUrl, width: 1200, height: 630 }],
      siteName: 'Webula',
    },
    twitter: {
      card: uniqueCount === 1 ? 'summary_large_image' : 'summary',
      title,
      description,
      images: [imageUrl],
    },
  };
}

// The results render on the client, which fetches the card data (#2253): the HTML carries no copy
// of it. The metadata above still reads it on the server, for the link previews.
export default function Home() {
  return (
    <Suspense>
      <CardSearchClient isPreview={process.env.VERCEL_ENV === 'preview'} />
    </Suspense>
  );
}
