import React from 'react';
import { LEAVE_TYPES, categoryLabel } from '../../constants/leave';

const LEAVE_COLORS = {
  Annual:        { bg: 'bg-blue-50',   border: 'border-blue-200',   text: 'text-blue-700',   badge: 'bg-blue-100' },
  Casual:        { bg: 'bg-amber-50',  border: 'border-amber-200',  text: 'text-amber-700',  badge: 'bg-amber-100' },
  Maternity:     { bg: 'bg-pink-50',   border: 'border-pink-200',   text: 'text-pink-700',   badge: 'bg-pink-100' },
  Exam:          { bg: 'bg-violet-50', border: 'border-violet-200', text: 'text-violet-700', badge: 'bg-violet-100' },
  Compassionate: { bg: 'bg-teal-50',   border: 'border-teal-200',   text: 'text-teal-700',   badge: 'bg-teal-100' },
  Unpaid:        { bg: 'bg-gray-50',   border: 'border-gray-200',   text: 'text-gray-700',   badge: 'bg-gray-100' },
};

const GRID = 'grid grid-cols-2 md:grid-cols-4 gap-4';

function CategoryLine({ balance }) {
  // Older API responses don't include the category; show nothing rather than a wrong warning.
  if (!('leaveCategory' in balance)) return null;

  const annual = balance.summary?.Annual;
  if (!balance.leaveCategory && !annual?.override) {
    return (
      <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Your leave category hasn't been set yet, so you can't request annual leave. Please contact HR.
      </div>
    );
  }
  return (
    <p className="text-sm text-gray-600">
      Leave category: <span className="font-semibold text-gray-800">{categoryLabel(balance.leaveCategory)}</span>
      {annual && <> · {annual.entitlement} working days of annual leave this year</>}
    </p>
  );
}

export default function BalanceSummary({ balance, loading }) {
  if (loading) {
    return (
      <div className={GRID}>
        {LEAVE_TYPES.map((t) => (
          <div key={t} className="h-28 rounded-xl bg-gray-100 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!balance) return null;

  const summary = balance.summary || {};

  return (
    <div className="space-y-3">
      <CategoryLine balance={balance} />
      <div className={GRID}>
        {LEAVE_TYPES.map((type) => {
          const data = summary[type] || { entitlement: 0, taken: 0, balance: 0 };
          const c = LEAVE_COLORS[type];
          const pct = data.entitlement > 0 ? Math.round((data.taken / data.entitlement) * 100) : 0;

          return (
            <div key={type} className={`rounded-xl border ${c.border} ${c.bg} p-4 flex flex-col gap-2`}>
              <span className={`text-xs font-semibold uppercase tracking-wide ${c.text}`}>{type}</span>
              <div className="flex items-end justify-between">
                <span className={`text-3xl font-bold ${c.text}`}>{data.balance}</span>
                <span className="text-xs text-gray-500">left</span>
              </div>
              <div className="w-full bg-white rounded-full h-1.5">
                <div
                  className={`h-1.5 rounded-full ${c.badge}`}
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              <span className="text-xs text-gray-500">{data.taken} / {data.entitlement} days used</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
