import React, { useState } from 'react';
import { fmtDate, fmtNaira } from '../../../constants/leave';

// HR: "Leave Allowance Due" on an approved Annual leave (Finance section of form LF 01).
// Paid once a year per employee; the server refuses a second one in the same year and
// any change after Finance has paid it.
export default function AllowanceDueModal({ request, onSave, onClose, busy, error }) {
  const current = request.allowance?.amount ?? null;
  const [amount, setAmount] = useState(current === null ? '' : String(current));
  const [localError, setLocalError] = useState(null);

  const submit = (e) => {
    e.preventDefault();
    const value = Number(amount);
    if (amount.trim() === '' || !Number.isFinite(value) || value <= 0) {
      setLocalError('Enter an amount greater than 0');
      return;
    }
    if (Math.round(value * 100) !== value * 100) {
      setLocalError('Use at most 2 decimal places');
      return;
    }
    setLocalError(null);
    onSave(value);
  };

  const shown = localError || error;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
      <form
        role="dialog"
        aria-label="Leave allowance due"
        onSubmit={submit}
        className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4"
      >
        <div>
          <h3 className="text-lg font-semibold text-gray-800">Leave allowance due</h3>
          <p className="text-sm text-gray-600 mt-1">
            {request.user?.name} · Annual leave {fmtDate(request.startDate)} – {fmtDate(request.endDate)}
          </p>
        </div>

        <div>
          <label htmlFor="allowance-amount" className="block text-sm font-medium text-gray-700 mb-1">
            Amount (₦)
          </label>
          <input
            id="allowance-amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            autoFocus
          />
          {current !== null && (
            <p className="text-xs text-gray-500 mt-1">
              Currently {fmtNaira(current)}, entered by {request.allowance?.setByName || '—'} on {fmtDate(request.allowance?.setAt)}
            </p>
          )}
        </div>

        <p className="text-xs text-gray-500">
          Leave allowance is paid once a year. Finance sees it under "Leave Allowances" and records the payment.
          You can change or clear it until it is paid.
        </p>

        {shown && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
            {shown}
          </p>
        )}

        <div className="flex justify-between gap-2">
          <div>
            {current !== null && (
              <button
                type="button"
                onClick={() => onSave(null)}
                disabled={busy}
                className="px-3 py-2 text-sm rounded-lg text-red-600 hover:bg-red-50"
              >
                Clear amount
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60">
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
