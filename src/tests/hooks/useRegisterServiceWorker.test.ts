import { act, renderHook } from '@testing-library/react';
import { useRegisterServiceWorker } from '../../hooks/useRegisterServiceWorker';

// #2254: the search, the deck builder and the practice table register the worker through one hook,
// and it does nothing when the build set up none (`yarn dev`, or a browser with no service workers).
describe('useRegisterServiceWorker', () => {
  const nav = navigator as { serviceWorker?: unknown };
  const hadServiceWorker = 'serviceWorker' in nav;

  const setup = () => {
    const register = jest.fn().mockResolvedValue(undefined);
    const update = jest.fn().mockResolvedValue(undefined);
    window.serwist = { register } as unknown as Window['serwist'];
    Object.defineProperty(nav, 'serviceWorker', {
      value: { controller: null, getRegistration: jest.fn().mockResolvedValue({ update }) },
      configurable: true,
    });
    return { register, update };
  };

  const setVisibility = (state: DocumentVisibilityState) => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  afterEach(() => {
    delete (window as Partial<Window>).serwist;
    if (!hadServiceWorker) delete nav.serviceWorker;
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  });

  it('registers the worker once when the build set one up', () => {
    const { register } = setup();

    const { rerender } = renderHook(() => useRegisterServiceWorker());
    rerender();

    expect(register).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the build set up no worker', () => {
    Object.defineProperty(nav, 'serviceWorker', { value: {}, configurable: true });
    expect(() => renderHook(() => useRegisterServiceWorker())).not.toThrow();
  });

  it('checks for an update when the page comes back while online', async () => {
    const { update } = setup();
    renderHook(() => useRegisterServiceWorker());

    await act(async () => setVisibility('visible'));

    expect(update).toHaveBeenCalledTimes(1);
  });

  it('stops checking once the page unmounts', async () => {
    const { update } = setup();
    const { unmount } = renderHook(() => useRegisterServiceWorker());
    unmount();

    await act(async () => setVisibility('visible'));

    expect(update).not.toHaveBeenCalled();
  });
});
