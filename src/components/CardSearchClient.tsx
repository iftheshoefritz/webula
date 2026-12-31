'use client';

import { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import SearchBar, { extractTextPortion } from './SearchBar';
import SearchPills, { parseFilters } from './SearchPills';
import SearchResults from './SearchResults';
import useFilterData from '../hooks/useFilterData';
import useSearchViewMode from '../hooks/useSearchViewMode';
import useScrollVisibility from '../hooks/useScrollVisibility';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useFinePointer } from '../hooks/useFinePointer';
import type { CardData } from '../lib/loadCards';
import { getCardCounts, formatCardCountLabel } from '../lib/cardCount';
import { PreviewBanner } from './PreviewBanner';
import HomeSplash from './HomeSplash';
import { HOME_SPLASH_HREF } from '../lib/startPage';
import { useWithPlaytestCards } from '../hooks/usePlaytestCards';
import { cardDataNotice, NO_CARDS, NO_COLUMNS, useCardData } from '../hooks/useCardData';
import { useServiceWorker } from '../app/decks/practice/useServiceWorker';
import UpdatePrompt from './UpdatePrompt';

interface CardSearchClientProps {
  // The page passes none, and the client fetches the card data (#2253); a test may hand it over.
  data?: CardData[];
  columns?: string[];
  isPreview?: boolean;
}

export default function CardSearchClient({ data: givenData, columns: givenColumns, isPreview = false }: CardSearchClientProps) {
  // The worker that serves this page offline (#2254), and the offer to reload when a new build is there.
  const update = useServiceWorker();
  const cardData = useCardData(givenData && { data: givenData, columns: givenColumns ?? NO_COLUMNS });
  const publicData = cardData.status === 'loaded' ? cardData.data : NO_CARDS;
  const columns = cardData.status === 'loaded' ? cardData.columns : NO_COLUMNS;
  const notice = cardDataNotice(cardData);
  // A playtester's playtest cards join after the public cards (#1614).
  const data = useWithPlaytestCards(publicData);
  const searchParams = useSearchParams();
  const [searchQuery, setSearchQueryState] = useState(() => searchParams.get('q') ?? '');
  // The URL the page loaded with decides the splash once (#1406), so a cleared search box never brings it back.
  const [initialQuery] = useState(() => searchParams.get('q') ?? '');
  const [initialHome] = useState(() => searchParams.get('home') === '1');
  const [initialSearch] = useState(() => searchParams.get('search') === '1');
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  // The header stays visible while the search input has focus, as it does for an open popover (#1470).
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  // The hover image only with a fine pointer (#1466): a tap fires an emulated mouseenter with no
  // mouseleave after it, so on a touch device a preview would open and stay open.
  const finePointer = useFinePointer();
  const searchParamsRef = useRef(searchParams);
  useEffect(() => {
    searchParamsRef.current = searchParams;
  });

  const setSearchQuery = useCallback((query: string) => {
    setSearchQueryState(query);
    const params = new URLSearchParams(searchParamsRef.current.toString());
    if (query) {
      params.set('q', query);
    } else {
      params.delete('q');
    }
    // Not `router.replace`: the results are filtered here, so the server has nothing to add, and Next
    // loads the whole page again when its request fails or a newer deployment answers it. That closed
    // the search and brought the splash back. Next keeps `useSearchParams` in step with this call.
    const search = params.toString();
    window.history.replaceState(null, '', search ? `?${search}` : window.location.pathname);
  }, []);
  const filteredData = useFilterData(false, data, columns, searchQuery);
  const cardCountLabel = useMemo(() => formatCardCountLabel(getCardCounts(filteredData)), [filteredData]);
  const isVisible = useScrollVisibility({ suspended: isPopoverOpen || isSearchFocused });
  const overlayRef = useRef<HTMLDivElement>(null);
  const compactBarRef = useRef<HTMLDivElement>(null);
  const mobileOverlayRef = useRef<HTMLDivElement>(null);
  const [overlayHeight, setOverlayHeight] = useState(112); // 7rem fallback
  const [compactBarHeight, setCompactBarHeight] = useState(52); // fallback
  const [mobileOverlayHeight, setMobileOverlayHeight] = useState(160); // fallback
  const isMobile = useMediaQuery('(max-width: 639px)', false);
  // The same setting as the deck builder's toggle (#1453); this page has no toggle of its own.
  const [viewMode] = useSearchViewMode();

  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const size = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      setOverlayHeight(size);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = compactBarRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const size = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      if (size > 0) setCompactBarHeight(size);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = mobileOverlayRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const size = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      if (size > 0) setMobileOverlayHeight(size);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMobileSearchOpen]);

  const overlayStyle = useMemo(
    () => ({
      position: 'fixed' as const,
      top: 0,
      left: 0,
      right: 0,
      zIndex: 50,
      opacity: isVisible ? 1 : 0,
      transform: isVisible ? 'translateY(0)' : 'translateY(-8px)',
      transition: 'opacity 300ms ease, transform 300ms ease',
      pointerEvents: (isVisible ? 'auto' : 'none') as React.CSSProperties['pointerEvents'],
    }),
    [isVisible],
  );

  // Compact bar summary text
  const compactBarSummary = useMemo(() => {
    const textPortion = extractTextPortion(searchQuery);
    const fieldFilters = parseFilters(searchQuery).filter((f) => f.key !== '');
    const parts: string[] = [];
    if (textPortion) parts.push(`"${textPortion}"`);
    if (fieldFilters.length > 0) parts.push(`${fieldFilters.length} filter${fieldFilters.length !== 1 ? 's' : ''}`);
    return parts.join(' · ');
  }, [searchQuery]);

  // On the splash too, while it is open. Rendered in one of the three search headers at a time.
  const updatePrompt = update.updateReady && <UpdatePrompt update={update} onDismiss={update.dismiss} className="mt-2" />;

  const paddingTop = isMobile ? (isMobileSearchOpen ? mobileOverlayHeight : compactBarHeight) : overlayHeight;

  return (
    // Use inline utilities rather than 'page-container' because that class applies
    // overflow-hidden which would prevent window-level scroll (needed for VirtuosoGrid
    // useWindowScroll=true and scroll detection in useScrollVisibility).
    <div className="min-h-screen bg-gradient-page font-body text-text-primary">
      {/* Desktop overlay - hidden on mobile */}
      <div ref={overlayRef} style={overlayStyle} className="bg-gradient-page hidden sm:block">
        <PreviewBanner isPreview={isPreview} />
        <div className="px-4 py-4">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-start gap-2">
              <div className="flex-1" onFocus={() => setIsSearchFocused(true)} onBlur={() => setIsSearchFocused(false)}>
                <SearchBar searchQuery={searchQuery} setSearchQuery={setSearchQuery} variant="styled" countLabel={cardCountLabel} />
              </div>
              {/* A plain link: the splash decides on a fresh load of `/?home=1`, which a soft navigation from `/` is not. */}
              <a
                href={HOME_SPLASH_HREF}
                data-testid="home-splash-link"
                className="shrink-0 self-center text-3xs text-text-muted hover:text-accent"
              >
                Build a deck · Practice
              </a>
              <Link
                href="/settings"
                data-testid="settings-link-search"
                className="shrink-0 self-center text-3xs text-text-muted hover:text-accent"
              >
                Settings
              </Link>
            </div>
            <SearchPills searchQuery={searchQuery} setSearchQuery={setSearchQuery} onPopoverOpenChange={setIsPopoverOpen} />
            {!isMobile && updatePrompt}
          </div>
        </div>
      </div>

      {/* Mobile compact bar - always visible on mobile, hidden on desktop */}
      <div ref={compactBarRef} className="fixed top-0 left-0 right-0 z-50 bg-gradient-page sm:hidden px-4 py-2">
        <PreviewBanner isPreview={isPreview} />
        <button
          onClick={() => setIsMobileSearchOpen(true)}
          className="w-full flex items-center gap-2 px-3 py-2.5 bg-white/[0.05] border border-white/15 rounded-md text-left"
          aria-label="Open search"
        >
          <span className="text-text-muted">⌕</span>
          <span className={`flex-1 text-2xs truncate ${compactBarSummary ? 'text-text-primary' : 'text-text-muted'}`}>
            {compactBarSummary || 'Search cards...'}
          </span>
          <span className="text-text-muted text-3xs whitespace-nowrap">{cardCountLabel}</span>
          <span className="text-text-muted text-3xs">▾</span>
        </button>
        {isMobile && !isMobileSearchOpen && updatePrompt}
      </div>

      {/* Mobile search overlay - positioned at top, results visible underneath */}
      {isMobileSearchOpen && (
        <div ref={mobileOverlayRef} className="fixed top-0 left-0 right-0 z-[60] bg-gradient-page sm:hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <span className="text-2xs font-medium text-text-primary">Search</span>
            <a
              href={HOME_SPLASH_HREF}
              data-testid="home-splash-link-mobile"
              className="ml-auto text-3xs text-text-muted hover:text-accent px-2 py-1"
            >
              Decks · Practice
            </a>
            <Link
              href="/settings"
              data-testid="settings-link-search-mobile"
              className="text-3xs text-text-muted hover:text-accent px-2 py-1"
            >
              Settings
            </Link>
            <button
              onClick={() => setIsMobileSearchOpen(false)}
              className="text-2xs text-accent hover:text-accent/80 transition-colors px-2 py-1"
            >
              Close
            </button>
          </div>
          <div className="px-4 py-4">
            <SearchBar searchQuery={searchQuery} setSearchQuery={setSearchQuery} variant="styled" autoFocus countLabel={cardCountLabel} />
            <SearchPills searchQuery={searchQuery} setSearchQuery={setSearchQuery} onPopoverOpenChange={setIsPopoverOpen} />
            {isMobile && updatePrompt}
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto" style={{ paddingTop }}>
        {notice && (
          <p data-testid="card-data-notice" role="status" className="px-4 py-8 text-center text-text-muted">
            {notice}
          </p>
        )}
        <SearchResults filteredData={filteredData} variant="styled" useWindowScroll={true} viewMode={viewMode} withHover={finePointer} />
      </div>

      <HomeSplash initialQuery={initialQuery} initialHome={initialHome} initialSearch={initialSearch} update={update} />
    </div>
  );
}
