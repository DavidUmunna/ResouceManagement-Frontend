import React, { useLayoutEffect, useRef, useState } from 'react';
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

// A page's own loading skeleton. Every skeleton in the app uses Tailwind's animate-pulse;
// data-skeleton marks one that doesn't.
export const SKELETON_SELECTOR = '.animate-pulse, [data-skeleton]';

/**
 * Shows the central loading screen over the page area each time the user opens a
 * different page, until the requests that page started have all answered.
 * Only the path counts: changing a ?tab= or filter on the same page doesn't trigger it.
 *
 * Pages with their own skeleton show that instead: the spinner is only the fallback for
 * pages without one, and steps aside as soon as a skeleton appears in the page area
 * (the element this is rendered in; skeletons elsewhere, e.g. the navbar's, don't count).
 */
export default function RouteTransitionLoader() {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const anchorRef = useRef(null);

  // Layout effect: runs before the new page's own effects, so its requests count.
  useLayoutEffect(() => {
    const area = anchorRef.current?.parentElement;
    const hasSkeleton = () => Boolean(area?.querySelector(SKELETON_SELECTOR));
    const mark = requestMark();
    let settled = false;
    let done = false;
    const timers = [];
    let observer = null;

    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      unsubscribe();
      observer?.disconnect();
      setVisible(false);
    };
    const check = () => {
      if (done || !settled) return;
      if (pendingSince(mark) === 0) finish();
    };
    const unsubscribe = subscribeToRequests(check);

    // The page's skeleton is its loading screen: stand down as soon as one is drawn
    if (hasSkeleton()) {
      finish();
      return undefined;
    }
    if (area && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => { if (hasSkeleton()) finish(); });
      observer.observe(area, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-skeleton'] });
    }

    timers.push(setTimeout(() => { settled = true; check(); }, SETTLE_MS));
    timers.push(setTimeout(() => { if (!done) setVisible(true); }, SHOW_DELAY_MS));
    timers.push(setTimeout(finish, MAX_MS));

    return () => {
      done = true;
      timers.forEach(clearTimeout);
      unsubscribe();
      observer?.disconnect();
    };
  }, [pathname]);

  return (
    <>
      {/* Locates the page area (this component's parent) for the skeleton check */}
      <span ref={anchorRef} hidden />
      {visible && <PageLoader overlay />}
    </>
  );
}
