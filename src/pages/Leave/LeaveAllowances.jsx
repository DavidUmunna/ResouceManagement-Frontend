import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { getAllowances, markAllowancePaid, setAllowanceDue } from '../../services/leaveService';
import { fmtDate, fmtNaira } from '../../constants/leave';
import AllowanceDueModal from './AdminLeavePanel/AllowanceDueModal';

// "Leave Allowances" tab: the Finance section of form LF 01.
// HR enters the amount due ("Needs amount"); Finance records the payment ("To pay").
// Finance, HR and admins can see the list; only Finance (or an admin on their behalf)
// records payment, only HR or an admin enters amounts, and nobody handles their own.

const ENTER = { key: 'unset', label: 'Needs amount' };
const VIEWS = [
  { key: 'due', label: 'To pay' },
  { key: 'paid', label: 'Paid' },
];

function PayDialog({ request, onConfirm, onClose, busy }) {
  const [reference, setReference] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-40 p-4">
      <div role="dialog" aria-label="Record leave allowance payment" className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">Record payment</h3>
          <p className="text-sm text-gray-600 mt-1">
            {request.user?.name} · {fmtNaira(request.allowance?.amount)}
          </p>
        </div>
        <div>
          <label htmlFor="allowance-reference" className="block text-sm font-medium text-gray-700 mb-1">
            Payment reference <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <input
            id="allowance-reference"
            value={reference}
            maxLength={100}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. payment voucher or transfer number"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <p className="text-xs text-gray-500">This can't be undone. The payment is recorded with your name and today's date.</p>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} disabled={busy} className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50">
            Cancel
          </button>
          <button
            onClick={() => onConfirm(reference.trim())}
            disabled={busy}
            className="px-4 py-2 text-sm rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Mark as paid'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LeaveAllowances({ canPay, canEnter = false, myId, onView }) {
  const views = canEnter ? [ENTER, ...VIEWS] : VIEWS;
  const [view, setView] = useState(canEnter && !canPay ? 'unset' : 'due');
  const [entering, setEntering] = useState(null);
  const [enterError, setEnterError] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAllowances({ status: view, limit: 100 });
      setRows(res?.data || []);
    } catch {
      toast.error('Failed to load leave allowances');
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    load();
  }, [load]);

  const isOwn = (r) => Boolean(myId) && String(r.user?._id || r.user) === String(myId);

  const confirmPaid = async (reference) => {
    setBusy(true);
    try {
      await markAllowancePaid(paying._id, reference);
      toast.success(`Leave allowance for ${paying.user?.name || 'the employee'} recorded as paid`);
      setPaying(null);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.response?.data?.errors?.[0] || 'Failed to record payment');
    } finally {
      setBusy(false);
    }
  };

  const saveAmount = async (amount) => {
    setBusy(true);
    setEnterError(null);
    try {
      await setAllowanceDue(entering._id, amount);
      toast.success(amount === null ? 'Leave allowance cleared' : `Leave allowance of ${fmtNaira(amount)} sent to Finance`);
      setEntering(null);
      load();
    } catch (err) {
      const body = err?.response?.data;
      setEnterError(body?.detail?.reason || body?.message || body?.errors?.[0] || 'Failed to save the leave allowance');
    } finally {
      setBusy(false);
    }
  };

  const total = rows.reduce((sum, r) => sum + (r.allowance?.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-gray-200 p-0.5 bg-gray-50" role="group" aria-label="Show allowances">
          {views.map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              aria-pressed={view === v.key}
              className={`px-4 py-1.5 text-sm rounded-md font-medium ${
                view === v.key ? 'bg-white shadow text-blue-700' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        {!loading && rows.length > 0 && view !== 'unset' && (
          <p className="text-sm text-gray-600">
            {rows.length} {rows.length === 1 ? 'allowance' : 'allowances'} · total <span className="font-semibold">{fmtNaira(total)}</span>
          </p>
        )}
      </div>

      {loading && (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <div key={i} className="h-14 rounded-lg bg-gray-100 animate-pulse" />)}
        </div>
      )}

      {!loading && rows.length === 0 && (
        <div className="text-center py-12 text-gray-400 text-sm">
          {view === 'due' && 'No leave allowances are waiting to be paid.'}
          {view === 'paid' && 'No leave allowances have been paid yet.'}
          {view === 'unset' && 'Every approved Annual leave has its allowance entered (or the employee already has this year\'s).'}
        </div>
      )}

      {!loading && rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500 tracking-wide">
              <tr>
                {['Employee', 'Annual leave', 'Amount due', 'Entered by HR', view === 'paid' ? 'Paid' : '', ''].map((h, i) => (
                  <th key={`${h}-${i}`} className="px-4 py-3 text-left font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {rows.map((r) => {
                const a = r.allowance || {};
                return (
                  <tr key={r._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-800">
                      {r.user?.name || '—'}
                      <span className="block text-xs text-gray-500">{r.user?.Department}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                      {fmtDate(r.startDate)} – {fmtDate(r.endDate)}
                      {r.status === 'Cancelled' && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-semibold">
                          Leave cancelled
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-gray-800 whitespace-nowrap">
                      {a.amount == null ? <span className="text-gray-400 font-normal">Not entered</span> : fmtNaira(a.amount)}
                    </td>
                    <td className="px-4 py-3 text-gray-600 text-xs">
                      {a.setByName || '—'}
                      <span className="block text-gray-400">{fmtDate(a.setAt)}</span>
                    </td>
                    {view === 'paid' ? (
                      <td className="px-4 py-3 text-gray-600 text-xs">
                        {fmtDate(a.paidAt)} · {a.paidByName || '—'}
                        {a.paidOnBehalf && <span className="text-gray-400"> (admin, on behalf)</span>}
                        {a.reference && <span className="block text-gray-500">Ref: {a.reference}</span>}
                      </td>
                    ) : (
                      <td />
                    )}
                    <td className="px-4 py-3 whitespace-nowrap space-x-2 text-right">
                      <button onClick={() => onView(r)} className="text-xs text-blue-600 hover:text-blue-800 font-medium">
                        View form
                      </button>
                      {view === 'due' && canPay && !isOwn(r) && (
                        <button
                          onClick={() => setPaying(r)}
                          className="text-xs px-2.5 py-1 rounded bg-green-100 text-green-700 hover:bg-green-200 font-medium"
                        >
                          Mark paid
                        </button>
                      )}
                      {view === 'unset' && !isOwn(r) && (
                        <button
                          onClick={() => { setEnterError(null); setEntering(r); }}
                          className="text-xs px-2.5 py-1 rounded bg-amber-100 text-amber-800 hover:bg-amber-200 font-medium"
                        >
                          Enter amount
                        </button>
                      )}
                      {view === 'unset' && isOwn(r) && (
                        <span className="text-xs text-gray-400 italic">Your allowance — someone else enters it</span>
                      )}
                      {view === 'due' && canPay && isOwn(r) && (
                        <span className="text-xs text-gray-400 italic">Your allowance — someone else records it</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {entering && (
        <AllowanceDueModal
          request={entering}
          busy={busy}
          error={enterError}
          onSave={saveAmount}
          onClose={() => setEntering(null)}
        />
      )}
      {paying && <PayDialog request={paying} busy={busy} onConfirm={confirmPaid} onClose={() => setPaying(null)} />}
    </div>
  );
}
