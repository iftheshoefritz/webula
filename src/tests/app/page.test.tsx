// Mock next/navigation hooks (required for App Router hooks in Jest/jsdom)
const mockReplace = jest.fn();
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useSearchParams: () => mockSearchParamsValue,
}));

const mockUpdate = { updateReady: false, reloading: false, reload: jest.fn(), dismiss: jest.fn() };
jest.mock('../../app/decks/practice/useServiceWorker', () => ({ useServiceWorker: () => mockUpdate }));

// Mock useFilterData hook
jest.mock('../../hooks/useFilterData', () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock useScrollVisibility hook
jest.mock('../../hooks/useScrollVisibility', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockSearchResultsProps = jest.fn();
jest.mock('../../components/SearchResults', () => {
  return function MockSearchResults(props: { filteredData: any[]; useWindowScroll?: boolean; variant?: string }) {
    mockSearchResultsProps(props);
    return <div data-testid="search-results">Search Results - {props.filteredData?.length || 0} items</div>;
  };
});

let capturedSetSearchQuery: ((q: string) => void) | null = null;
jest.mock('../../components/SearchPills', () => {
  const MockSearchPills = function ({ setSearchQuery }: { setSearchQuery: (q: string) => void }) {
    capturedSetSearchQuery = setSearchQuery;
    return <div data-testid="search-pills" />;
  };
  return {
    __esModule: true,
    default: MockSearchPills,
    parseFilters: () => [],
  };
});

import { render, screen, fireEvent, act, within } from '@testing-library/react';
import CardSearchClient from '../../components/CardSearchClient';
import useFilterData from '../../hooks/useFilterData';
import useScrollVisibility from '../../hooks/useScrollVisibility';
import { makeCardData } from '../fixtures/makeCardData';
import { resetCardDataForTests } from '../../hooks/useCardData';
import { CARD_DATA_URL } from '../../app/decks/practice/offlineCache';

const mockCardData = [makeCardData({ collectorsinfo: '1R000', originalName: 'Test Card', type: 'mission', name: 'test card' })];

const mockColumns = ['collectorsinfo', 'originalName', 'type', 'name'];

describe('CardSearchClient', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchResultsProps.mockClear();
    capturedSetSearchQuery = null;
    mockSearchParamsValue = new URLSearchParams();
    (useScrollVisibility as jest.Mock).mockReturnValue(true);
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders the search bar immediately (no loading state)', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    // No loading state - data is passed directly as props
    expect(screen.queryByText('Loading data...')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search cards...')).toBeInTheDocument();
  });

  it('passes data to useFilterData hook', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    // useFilterData is called with loading=false and the provided data
    expect(useFilterData).toHaveBeenCalledWith(false, mockCardData, mockColumns, '');
  });

  it('renders SearchResults with filtered data', () => {
    const filteredCards = [mockCardData[0]];
    (useFilterData as jest.Mock).mockReturnValue(filteredCards);

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    expect(screen.getByTestId('search-results')).toHaveTextContent('1 items');
  });

  it('renders SearchResults with empty data', () => {
    (useFilterData as jest.Mock).mockReturnValue([]);

    render(<CardSearchClient data={[]} columns={mockColumns} />);

    expect(screen.getByTestId('search-results')).toHaveTextContent('0 items');
  });

  it('renders a count of matched cards for the current search', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    expect(screen.getAllByText('1 title, 1 card').length).toBeGreaterThan(0);
  });

  it('renders a zero-result count when the search matches nothing', () => {
    (useFilterData as jest.Mock).mockReturnValue([]);

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    expect(screen.getAllByText('0 titles, 0 cards').length).toBeGreaterThan(0);
  });

  it('passes useWindowScroll=true to SearchResults for window-based scrolling', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    // SearchResults uses window scroll so VirtuosoGrid scroll events reach window
    // and useScrollVisibility (which listens on window) can detect them.
    expect(mockSearchResultsProps).toHaveBeenCalledWith(
      expect.objectContaining({
        useWindowScroll: true,
      }),
    );
  });

  it('shows the results as the text list by default (#1453)', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);
    localStorage.clear();
    localStorage.setItem('search-view-mode', JSON.stringify('image'));

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    expect(mockSearchResultsProps).toHaveBeenLastCalledWith(expect.objectContaining({ viewMode: 'list' }));
  });

  describe('the hover preview (#1466)', () => {
    const originalMatchMedia = window.matchMedia;
    afterEach(() => {
      window.matchMedia = originalMatchMedia;
    });

    function setFinePointer(fine: boolean) {
      window.matchMedia = jest.fn((query: string) => ({
        matches: fine && query === '(pointer: fine)',
        media: query,
        onchange: null,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })) as unknown as typeof window.matchMedia;
    }

    it('passes withHover with a fine pointer', () => {
      (useFilterData as jest.Mock).mockReturnValue(mockCardData);
      setFinePointer(true);

      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

      expect(mockSearchResultsProps).toHaveBeenLastCalledWith(expect.objectContaining({ withHover: true }));
    });

    it('does not pass withHover without a fine pointer', () => {
      (useFilterData as jest.Mock).mockReturnValue(mockCardData);
      setFinePointer(false);

      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

      expect(mockSearchResultsProps).toHaveBeenLastCalledWith(expect.objectContaining({ withHover: false }));
    });
  });

  it('shows the images when the deck builder toggle chose them (#1453)', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);
    localStorage.clear();
    localStorage.setItem('search-view-mode-v2', JSON.stringify('image'));

    render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

    expect(mockSearchResultsProps).toHaveBeenLastCalledWith(expect.objectContaining({ viewMode: 'image' }));
    localStorage.clear();
  });

  it('renders the floating overlay with hidden styles when not scrolling', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);
    (useScrollVisibility as jest.Mock).mockReturnValue(false);

    render(<CardSearchClient data={mockCardData as any} columns={mockColumns} />);

    const input = screen.getByPlaceholderText('Search cards...');
    const overlay = input.closest('[style]') as HTMLElement;

    // Overlay should be hidden (opacity 0) when not scrolling
    expect(overlay.style.opacity).toBe('0');
    expect(overlay.style.position).toBe('fixed');
    expect(overlay.style.zIndex).toBe('50');
    expect(overlay.style.pointerEvents).toBe('none');
  });

  it('renders the floating overlay with visible styles when scrolling', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);
    (useScrollVisibility as jest.Mock).mockReturnValue(true);

    render(<CardSearchClient data={mockCardData as any} columns={mockColumns} />);

    const input = screen.getByPlaceholderText('Search cards...');
    const overlay = input.closest('[style]') as HTMLElement;

    // Overlay should be visible (opacity 1) during scrolling
    expect(overlay.style.opacity).toBe('1');
    expect(overlay.style.pointerEvents).toBe('auto');
  });

  it('suspends the scroll hide while the search input has focus (#1470)', () => {
    (useFilterData as jest.Mock).mockReturnValue(mockCardData);

    render(<CardSearchClient data={mockCardData as any} columns={mockColumns} />);
    const suspendedArg = () => (useScrollVisibility as jest.Mock).mock.calls.at(-1)[0].suspended;
    expect(suspendedArg()).toBe(false);

    const input = screen.getByPlaceholderText('Search cards...');
    act(() => {
      input.focus();
    });
    expect(suspendedArg()).toBe(true);

    act(() => {
      input.blur();
    });
    expect(suspendedArg()).toBe(false);
  });

  describe('URL synchronisation', () => {
    beforeEach(() => {
      window.history.replaceState(null, '', '/');
    });

    it('updates the URL when the search query changes', () => {
      (useFilterData as jest.Mock).mockReturnValue([]);

      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

      fireEvent.change(screen.getByPlaceholderText('Search cards...'), {
        target: { value: 'affiliation:federation' },
      });

      act(() => {
        jest.advanceTimersByTime(500);
      });

      expect(window.location.search).toBe('?q=affiliation%3Afederation');
      // A router navigation can reload the page, which closes the search.
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('removes the q param from the URL when the search query is cleared to an empty string', () => {
      (useFilterData as jest.Mock).mockReturnValue([]);
      // Use a free-text query so it appears in the input (field-filter queries
      // appear as chips in SearchPills and don't populate the text input).
      mockSearchParamsValue = new URLSearchParams('q=picard');
      window.history.replaceState(null, '', '/?q=picard');

      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

      // The input is pre-populated with the free-text portion so the clear button is visible
      fireEvent.click(screen.getByRole('button', { name: /clear search/i }));

      expect(window.location.search).toBe('');
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('initialises search state from the ?q= URL parameter on load', () => {
      (useFilterData as jest.Mock).mockReturnValue([]);
      mockSearchParamsValue = new URLSearchParams('q=affiliation%3Afederation');

      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

      // useFilterData should receive the query from the URL, not an empty string
      expect(useFilterData).toHaveBeenCalledWith(false, mockCardData, mockColumns, 'affiliation:federation');
    });

    it('does not update the URL on initial render when there is no query', () => {
      (useFilterData as jest.Mock).mockReturnValue([]);

      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);

      // Do not advance timers: the SearchBar debounce must not have fired yet.
      expect(window.location.search).toBe('');
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });

  describe('home splash (#1406)', () => {
    beforeEach(() => {
      localStorage.clear();
      (useFilterData as jest.Mock).mockReturnValue([]);
    });

    it('shows the splash on a bare /', () => {
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      expect(screen.getByTestId('home-splash')).toBeInTheDocument();
    });

    it('shows no splash on a load with q', () => {
      mockSearchParamsValue = new URLSearchParams('q=n%3APicard');
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      expect(screen.queryByTestId('home-splash')).not.toBeInTheDocument();
    });

    it('does not show the splash when the search is cleared mid-session', () => {
      mockSearchParamsValue = new URLSearchParams('q=n%3APicard');
      const { rerender } = render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      act(() => capturedSetSearchQuery!(''));
      mockSearchParamsValue = new URLSearchParams();
      rerender(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      expect(screen.queryByTestId('home-splash')).not.toBeInTheDocument();
    });

    it('shows the splash on /?home=1 despite a remembered choice', () => {
      localStorage.setItem('startPage', 'decks');
      mockSearchParamsValue = new URLSearchParams('home=1');
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      expect(screen.getByTestId('home-splash')).toBeInTheDocument();
      expect(mockReplace).not.toHaveBeenCalledWith('/decks');
    });

    it('opens the search on /?search=1, with no splash and no redirect (#1438)', () => {
      localStorage.setItem('startPage', 'decks');
      mockSearchParamsValue = new URLSearchParams('search=1');
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      expect(screen.queryByTestId('home-splash')).not.toBeInTheDocument();
      expect(mockReplace).not.toHaveBeenCalled();
      expect(screen.getByPlaceholderText('Search cards...')).toBeInTheDocument();
    });

    it('links the search bar to the splash, with no Change start page (#1438)', () => {
      mockSearchParamsValue = new URLSearchParams('search=1');
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      const link = screen.getByTestId('home-splash-link');
      expect(link).toHaveAttribute('href', '/?home=1');
      expect(link).toHaveTextContent('Build a deck · Practice');
      fireEvent.click(screen.getByLabelText('Open search'));
      const mobile = screen.getByTestId('home-splash-link-mobile');
      expect(mobile).toHaveAttribute('href', '/?home=1');
      expect(mobile).toHaveTextContent('Decks · Practice');
      expect(screen.queryByText(/change start page/i)).not.toBeInTheDocument();
    });
  });

  describe('the offer to reload for a new version', () => {
    beforeEach(() => {
      localStorage.clear();
      (useFilterData as jest.Mock).mockReturnValue([]);
      mockUpdate.updateReady = true;
    });
    afterEach(() => {
      mockUpdate.updateReady = false;
    });

    it('offers nothing when there is no new version', () => {
      mockUpdate.updateReady = false;
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      expect(screen.queryByTestId('update-prompt')).not.toBeInTheDocument();
    });

    it('offers a reload and a dismiss on the search', () => {
      mockSearchParamsValue = new URLSearchParams('search=1');
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      const prompt = within(screen.getByTestId('update-prompt'));
      fireEvent.click(prompt.getByRole('button', { name: 'Reload' }));
      expect(mockUpdate.reload).toHaveBeenCalledTimes(1);
      fireEvent.click(prompt.getByRole('button', { name: /dismiss/i }));
      expect(mockUpdate.dismiss).toHaveBeenCalledTimes(1);
    });

    it('offers a reload with no dismiss on the splash, and still offers it on the search after', () => {
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      const prompt = within(within(screen.getByTestId('home-splash')).getByTestId('update-prompt'));
      expect(prompt.queryByRole('button', { name: /dismiss/i })).not.toBeInTheDocument();
      fireEvent.click(prompt.getByRole('button', { name: 'Reload' }));
      expect(mockUpdate.reload).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByTestId('home-choice-search'));
      expect(screen.queryByTestId('home-splash')).not.toBeInTheDocument();
      expect(screen.getByTestId('update-prompt')).toBeInTheDocument();
    });
  });

  describe('the card data from the client (#2253)', () => {
    beforeEach(() => {
      resetCardDataForTests();
      (useFilterData as jest.Mock).mockReturnValue([]);
    });

    it('fetches the card data when the page passes none, and says it is loading', async () => {
      global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
      render(<CardSearchClient />);
      expect(global.fetch).toHaveBeenCalledWith(CARD_DATA_URL);
      expect(screen.getByTestId('card-data-notice')).toHaveTextContent('Loading the cards');
    });

    it('says the card data is not available when the fetch fails', async () => {
      global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch')) as unknown as typeof fetch;
      render(<CardSearchClient />);
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId('card-data-notice')).toHaveTextContent('not available');
    });

    it('shows no note when the rows are handed over', () => {
      render(<CardSearchClient data={mockCardData} columns={mockColumns} />);
      expect(screen.queryByTestId('card-data-notice')).not.toBeInTheDocument();
    });
  });
});
