import React from 'react';

/**
 * The app's one loading screen: shown while a page's code downloads (Suspense) and
 * while a newly opened page waits for its first data (RouteTransitionLoader).
 * `overlay` covers the page area (the navbar and sidebar stay usable).
 */
export default function PageLoader({ overlay = false, label = 'Loading page…' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="page-loader"
      className={
        overlay
          ? 'absolute inset-0 z-10 flex justify-center bg-gray-50'
          : 'flex justify-center w-full'
      }
      style={overlay ? undefined : { minHeight: '50vh' }}
    >
      <div className="flex flex-col items-center gap-3 pt-40">
        <span
          aria-hidden="true"
          className="h-10 w-10 rounded-full border-4 border-gray-200 animate-spin"
          style={{ borderTopColor: '#2563eb' }}
        />
        <span className="text-sm text-gray-500">{label}</span>
      </div>
    </div>
  );
}
