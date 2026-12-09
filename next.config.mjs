import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import withSerwistInit from '@serwist/next';

// The revision of the HTML of the offline pages in the precache (#1051, #2254). A new build gets a new one, so
// a deploy installs a new shell. Vercel gives the commit; elsewhere git does, or a random id.
const buildRevision =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf-8' }).stdout?.trim() ||
  randomUUID();

// The pages the worker serves offline (`SHELL_PATHS` of `offlineCache.ts`, #2254), and the one
// card image in the precache, the fallback of a card image that fails offline.
const shellPaths = ['/', '/decks', '/decks/practice'];
const cardMissingUrl = '/cardimages/CardMissing.jpg';
const precachedUrls = [...shellPaths, cardMissingUrl];
// The image's revision is its content, so a deploy downloads it again only when it changed.
const cardMissingRevision = createHash('sha256').update(readFileSync(`public${cardMissingUrl}`)).digest('hex');

// The service worker of the app (#1051, part 2 of #1047). `src/app/sw.ts` is built into
// `public/sw.js`. `src/hooks/useRegisterServiceWorker.ts` registers it, from `/`, `/decks` and
// `/decks/practice` only. `yarn dev` builds no worker.
const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  register: false,
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === 'development',
  // A list here replaces the default glob of `public/`, which would precache all of
  // `public/cardimages` (~206 MB) and the clips of the Controls panel in `public/controls` (#1089).
  // The offline pages and `CardMissing.jpg` are the only entries outside `_next/static`.
  additionalPrecacheEntries: [
    ...shellPaths.map((url) => ({ url, revision: buildRevision })),
    { url: cardMissingUrl, revision: cardMissingRevision },
  ],
  exclude: [/cardimages\//, /controls\//, /cards_with_processed_columns\.txt$/],
  // This transform runs before Serwist's own, which turns the `/_next//static/media` of an imported
  // image (the event icon of `MissionRow.tsx`, #1069) into `/_next/static/media`, so keep both forms.
  manifestTransforms: [
    async (entries) => ({
      manifest: entries.filter(
        (entry) => /^\/_next\/\/?static\//.test(entry.url) || precachedUrls.includes(entry.url),
      ),
      warnings: [],
    }),
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // An agent that checks the dev server in a browser sets NEXT_PUBLIC_AGENT_BROWSER=1. The dev tools
  // button sits in the bottom-left corner and covers page elements there, such as the practice
  // draw pile. Build errors still show.
  devIndicators: process.env.NEXT_PUBLIC_AGENT_BROWSER === '1' ? false : undefined,
  // The routes of the Championship decks read the top-level `championship-decks/` folder with a
  // computed path, which the trace does not follow, so the folder is named here (#1327).
  outputFileTracingIncludes: {
    '/api/championship-decks': ['./championship-decks/**/*'],
    '/api/championship-decks/*': ['./championship-decks/**/*'],
    // The stats route reads the top-level `stats/` folder the same way (#1417).
    '/api/stats': ['./stats/**/*'],
    // The playtest upload checks the names against the real cards (#1613).
    '/api/playtest/admin/cards': ['./public/cards_with_processed_columns.txt'],
  },
  env: {
    // Vercel sets VERCEL_ENV on the server only. Expose it so client components can tell a
    // preview deployment from production.
    NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV || '',
  },
}

export default withSerwist(nextConfig)
