import React, { useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import PageLoader from './PageLoader';
import { installRequestTracker, pendingSince, requestMark, subscribeToRequests } from '../services/requestTracker';

// Installed when this module loads, before any page mounts and fires its first request.
installRequestTracker();

// A page fires its first requests as it mounts; give it this long to start them.
export const SETTLE_MS = 100;
// Pages that are ready sooner than this never show the loader (no flash).
export const SHOW_DELAY_MS = 200;
// Never keep anyone behind the loader longer than this, even if a request hangs.
export const MAX_MS = 10000;

/**
 * Shows the central loading screen over the page area each time the user opens a
 * different page, until the requests that page started have all answered.
 * Only the path counts: changing a ?tab= or filter on the same page doesn't trigger it.
 */
export default function RouteTransitionLoader() {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);

  // Layout effect: runs before the new page's own effects, so its requests count.
  useLayoutEffect(() => {
    const mark = requestMark();
    let settled = false;
    let done = false;
    const timers = [];

    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      unsubscribe();
      setVisible(false);
    };
    const check = () => {
      if (done || !settled) return;
      if (pendingSince(mark) === 0) finish();
    };
    const unsubscribe = subscribeToRequests(check);

    timers.push(setTimeout(() => { settled = true; check(); }, SETTLE_MS));
    timers.push(setTimeout(() => { if (!done) setVisible(true); }, SHOW_DELAY_MS));
    timers.push(setTimeout(finish, MAX_MS));

    return () => {
      done = true;
      timers.forEach(clearTimeout);
      unsubscribe();
    };
  }, [pathname]);

  return visible ? <PageLoader overlay /> : null;
}
