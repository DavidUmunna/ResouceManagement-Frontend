import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useLocation } from 'react-router-dom';
import { render, screen, act, cleanup } from '@testing-library/react';
import RouteTransitionLoader, { SHOW_DELAY_MS, MAX_MS } from '../src/components/RouteTransitionLoader';

// axios and react-router-dom are mocked for the whole test suite (see package.json),
// so navigation is a change of the mocked location, and a "request" goes through the
// interceptors the tracker registered on axios when RouteTransitionLoader was imported.
jest.mock('react-router-dom', () => ({ useLocation: jest.fn() }));

const [[onRequest]] = axios.interceptors.request.use.mock.calls;
const [[onResponse, onError]] = axios.interceptors.response.use.mock.calls;

let pending = [];
function request(url) {
  const config = onRequest({ url });
  return new Promise((resolve, reject) => {
    pending.push({
      url,
      answer: () => { onResponse({ config }); resolve(); },
      fail: () => { onError({ config }).catch(() => {}); reject(new Error('Network Error')); },
    });
  }).catch(() => {});
}
const answerNow = (url) => {
  const hit = pending.filter((p) => !url || p.url === url);
  pending = pending.filter((p) => !hit.includes(p));
  hit.forEach((p) => p.answer());
};
const failNow = () => { const all = pending; pending = []; all.forEach((p) => p.fail()); };
// Replies inside act(), as a real response would be processed by React
const answer = (url) => act(async () => { answerNow(url); });
const failAll = () => act(async () => { failNow(); });

// A page that loads its data on mount, like most pages in the app
function DataPage({ name }) {
  useEffect(() => { request(`/api/${name}`); }, [name]);
  return <p>{name} page</p>;
}
const StaticPage = () => <p>static page</p>;

// A page with its own skeleton (the app's skeletons use Tailwind's animate-pulse)
function SkeletonPage({ name, skeletonAfterMs = 0 }) {
  const [loading, setLoading] = useState(true);
  const [drawn, setDrawn] = useState(skeletonAfterMs === 0);
  useEffect(() => {
    request(`/api/${name}`).then(() => setLoading(false));
    if (skeletonAfterMs) setTimeout(() => setDrawn(true), skeletonAfterMs);
  }, [name, skeletonAfterMs]);
  if (!loading) return <p>{name} page</p>;
  return drawn ? <div data-testid="skeleton" className="h-14 bg-gray-100 animate-pulse" /> : null;
}

const PAGES = {
  '/orders': <DataPage name="orders" />,
  '/static': <StaticPage />,
  '/leave': <SkeletonPage name="leave" />,
  '/skips': <SkeletonPage name="skips" skeletonAfterMs={500} />,
};

function App({ path, navbarSkeleton = false }) {
  return (
    <>
      {navbarSkeleton && <div className="animate-pulse">navbar skeleton</div>}
      <main style={{ position: 'relative' }}>
        <RouteTransitionLoader />
        {PAGES[path]}
      </main>
    </>
  );
}

let ui;
const open = (path, search = '', props = {}) => {
  useLocation.mockReturnValue({ pathname: path, search });
  if (!ui) ui = render(<App path={path} {...props} />);
  else ui.rerender(<App path={path} {...props} />);
};

const advance = async (ms) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const loader = () => screen.queryByTestId('page-loader');

beforeEach(() => {
  jest.useFakeTimers();
  pending = [];
  ui = null;
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('RouteTransitionLoader (central loading screen)', () => {
  it('covers a newly opened page until its data arrives', async () => {
    open('/static');
    await advance(MAX_MS);
    open('/orders');

    await advance(SHOW_DELAY_MS);
    expect(loader()).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/loading page/i);
    expect(screen.getByText('orders page')).toBeInTheDocument(); // rendered underneath, so it can load

    await answer();
    await flush();
    expect(loader()).not.toBeInTheDocument();
  });

  it('never shows for pages that are ready quickly', async () => {
    open('/orders');
    await advance(50);
    await answer();
    await flush();
    await advance(SHOW_DELAY_MS * 2);
    expect(loader()).not.toBeInTheDocument();

    open('/static'); // no requests at all
    await advance(SHOW_DELAY_MS * 2);
    expect(loader()).not.toBeInTheDocument();
  });

  it('also goes away when the request fails, so the page can show its own error', async () => {
    open('/orders');
    await advance(SHOW_DELAY_MS);
    expect(loader()).toBeInTheDocument();

    await failAll();
    await flush();
    expect(loader()).not.toBeInTheDocument();
  });

  it('gives up after the time limit if a request hangs', async () => {
    open('/orders');
    await advance(SHOW_DELAY_MS);
    expect(loader()).toBeInTheDocument();

    await advance(MAX_MS);
    expect(loader()).not.toBeInTheDocument();
    await answer();
  });

  it('ignores requests that were already running before the page changed', async () => {
    open('/static');
    request('/api/background-poll'); // e.g. the periodic session check
    await advance(MAX_MS);

    open('/orders');
    await advance(SHOW_DELAY_MS);
    expect(loader()).toBeInTheDocument();

    await answer('/api/orders'); // the old poll is still open
    await flush();
    expect(loader()).not.toBeInTheDocument();
    await answer();
  });

  it('does not show for a change of ?tab= on the same page', async () => {
    open('/orders');
    await answer();
    await flush();
    await advance(MAX_MS);

    open('/orders', '?tab=2');
    request('/api/orders?tab=2');
    await advance(SHOW_DELAY_MS * 2);
    expect(loader()).not.toBeInTheDocument();
    await answer();
  });

  describe('pages with their own skeleton', () => {
    it('shows the skeleton, not the spinner, while the data loads', async () => {
      open('/static');
      await advance(MAX_MS);
      open('/leave');

      await advance(SHOW_DELAY_MS * 3);
      expect(screen.getByTestId('skeleton')).toBeVisible();
      expect(loader()).not.toBeInTheDocument();

      await answer();
      await flush();
      expect(screen.getByText('leave page')).toBeInTheDocument();
      expect(loader()).not.toBeInTheDocument();
    });

    it('falls back to the spinner until a late skeleton appears, then steps aside', async () => {
      open('/static');
      await advance(MAX_MS);
      open('/skips'); // draws its skeleton only after 500 ms

      await advance(SHOW_DELAY_MS);
      expect(loader()).toBeInTheDocument();

      await advance(500);
      await flush();
      expect(screen.getByTestId('skeleton')).toBeInTheDocument();
      expect(loader()).not.toBeInTheDocument();
      await answer();
    });

    it('only counts skeletons in the page area (not e.g. the navbar)', async () => {
      open('/static', '', { navbarSkeleton: true });
      await advance(MAX_MS);
      open('/orders', '', { navbarSkeleton: true });

      await advance(SHOW_DELAY_MS);
      expect(loader()).toBeInTheDocument();
      await answer();
    });
  });
});
