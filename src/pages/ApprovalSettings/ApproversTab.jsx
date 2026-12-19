import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import ApproverPicker from './ApproverPicker';
import { UpdateResult, departmentLabel } from './RuleEditor';
import { getApproversOverview, reassignPending, errorMessage } from '../../services/approvalSettingsService';

/**
 * Everyone with approval rights, how many open requests wait on each, and a way to move
 * someone's pending approvals to another person (e.g. while they are on leave).
 */
export default function ApproversTab() {
  const [approvers, setApprovers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setApprovers((await getApproversOverview()) || []);
    } catch (err) {
      setError(errorMessage(err, 'Could not load approvers'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const close = () => { setFrom(null); setTo(null); };

  const reassign = async () => {
    setBusy(true);
    try {
      const res = await reassignPending(from._id, to._id);
      toast.success(`Pending approvals moved from ${from.name} to ${to.name}`);
      setResult({ ...res, title: `${from.name} → ${to.name}` });
      close();
      load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not reassign'));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !approvers.length) return <p className="text-sm text-gray-500">Loading approvers…</p>;
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;

  return (
    <div className="space-y-4">
      {result && <UpdateResult result={result} title={`Reassigned: ${result.title}`} />}

      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Role</th>
              <th className="px-4 py-2">Approves for</th>
              <th className="px-4 py-2">Waiting on them</th>
              <th className="px-4 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {approvers.map((a) => (
              <tr key={a._id}>
                <td className="px-4 py-2 font-medium text-gray-800">
                  {a.name}
                  {a.onLeave && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">On leave</span>}
                </td>
                <td className="px-4 py-2 text-gray-600">{a.role}</td>
                <td className="px-4 py-2 text-gray-600">
                  {[...(a.departments || []).map(departmentLabel), ...(a.level2 ? ['Level 2'] : [])].join(', ') || '—'}
                </td>
                <td className="px-4 py-2">{a.pendingApprovals}</td>
                <td className="px-4 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => { setFrom(a); setTo(null); }}
                    disabled={!a.pendingApprovals}
                    aria-label={`Reassign ${a.name}'s pending approvals`}
                    className="rounded-md border border-gray-300 px-3 py-1 text-xs hover:bg-gray-50 disabled:opacity-40"
                  >
                    Reassign
                  </button>
                </td>
              </tr>
            ))}
            {!approvers.length && (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">Nobody has approval rights yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {from && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={close}>
          <div
            role="dialog"
            aria-label="Reassign pending approvals"
            className="w-full max-w-md mx-4 rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-gray-800">Reassign {from.name}&apos;s pending approvals</h2>
            <p className="text-sm text-gray-500">
              {from.pendingApprovals} open request(s) are waiting on {from.name}. They move to the person you pick, at the same level.
              Department rules are not changed.
            </p>
            {to ? (
              <div className="flex items-center justify-between rounded-md bg-gray-50 px-3 py-2 text-sm">
                <span>Move to <b>{to.name}</b> ({to.role})</span>
                <button type="button" onClick={() => setTo(null)} className="text-xs text-blue-600 hover:underline">Change</button>
              </div>
            ) : (
              <ApproverPicker label="Move them to" exclude={[from._id]} onPick={setTo} />
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={close} disabled={busy} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">Cancel</button>
              <button
                type="button"
                onClick={reassign}
                disabled={!to || busy}
                className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? 'Moving…' : 'Reassign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
