import React from 'react';

// A row action shown as an icon in a rounded, padded box (tables' "Actions" columns).
// `label` is the tooltip and what screen readers say; `children` can add a short value
// next to the icon (e.g. an amount).
export const ACTION_TONES = {
  neutral: 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900',
  approve: 'border-green-200 bg-green-50 text-green-700 hover:bg-green-100',
  reject:  'border-red-200 bg-red-50 text-red-600 hover:bg-red-100',
  money:   'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
  muted:   'border-gray-200 bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700',
  danger:  'border-red-200 bg-white text-red-500 hover:bg-red-50 hover:text-red-700',
  done:    'border-emerald-200 bg-emerald-50 text-emerald-700',
};

const BOX = 'inline-flex items-center justify-center gap-1.5 h-8 min-w-[2rem] px-2 rounded-lg border text-xs font-medium';

export default function IconAction({ label, icon: Icon, tone = 'neutral', onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`${BOX} transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 disabled:opacity-50 ${ACTION_TONES[tone]}`}
    >
      <Icon className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
      {children}
    </button>
  );
}

// The same box for a status that isn't clickable (e.g. "Allowance paid")
export function IconStatus({ label, icon: Icon, tone = 'done' }) {
  return (
    <span title={label} className={`${BOX} ${ACTION_TONES[tone]}`}>
      <Icon className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
