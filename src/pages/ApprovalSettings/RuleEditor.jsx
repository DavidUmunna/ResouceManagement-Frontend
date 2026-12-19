import React, { useState } from 'react';
import { toast } from 'react-toastify';
import ApproverPicker from './ApproverPicker';
import {
  saveDepartmentRule, removeDepartmentRule, saveLevel2, removeLevel2, previewDepartment, errorMessage,
} from '../../services/approvalSettingsService';

export const departmentLabel = (d) =>
  String(d).replace(/_dep$/i, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const fmtDate = (d) => new Date(d).toLocaleString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

/** What happened to the open requests after a change */
export function UpdateResult({ result, title = 'Open requests' }) {
  if (!result) return null;
  const skipped = result.skipped || [];
  const failed = result.failed || [];
  return (
    <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 space-y-1">
      <p className="font-semibold">{title}</p>
      {'updated' in result && (
        <p>{result.updated} updated · {result.unchanged} already correct</p>
      )}
      {'reassigned' in result && (
        <p>{result.reassigned} moved · {result.removedDuplicate} already had the new approver</p>
      )}
      {skipped.length > 0 && (
        <div>
          <p className="font-medium text-amber-800">Left as they were ({skipped.length}):</p>
          <ul className="list-disc pl-5 text-amber-800">
            {skipped.map((s) => <li key={s.orderNumber}>{s.orderNumber}: {s.reason}</li>)}
          </ul>
        </div>
      )}
      {failed.length > 0 && (
        <div>
          <p className="font-medium text-red-700">Could not update ({failed.length}):</p>
          <ul className="list-disc pl-5 text-red-700">
            {failed.map((f) => <li key={f.orderNumber}>{f.orderNumber}: {f.error}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const exceptionKey = (e) => `${e.requesterRole}→${e.approverRole}`;

/**
 * Edits one rule: a department's Level 1 approvers (with exceptions), or the company-wide Level 2 list.
 * Starts from what applies today (the role-based list when nothing is set here yet).
 * Mount it with a `key` per department so switching departments starts fresh.
 */
export default function RuleEditor({ department, view, roles = [], isLevel2 = false, openRequests = 0, onSaved }) {
  const [approvers, setApprovers] = useState(view.approvers || []);
  // Extra steps after Level 2 (Levels 3-6): a list of people per step; one approval completes a step
  const [steps, setSteps] = useState((view.extraSteps || []).map((s) => s.approvers || []));
  const [pickingStep, setPickingStep] = useState(null);
  const [exceptions, setExceptions] = useState(view.exceptions || []);
  const [newException, setNewException] = useState({ requesterRole: '', approverRole: '' });
  const [confirming, setConfirming] = useState(null); // 'save' | 'remove'
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);

  const ids = approvers.map((a) => a._id);
  // Until a rule is saved here, saving the role-based list as it stands is a real change
  const stepKey = (list) => list.map((people) => people.map((a) => a._id).join(',')).join('|');
  const dirty = !view.hasRule
    || !sameList(ids, (view.approvers || []).map((a) => a._id))
    || !sameList(exceptions.map(exceptionKey), (view.exceptions || []).map(exceptionKey))
    || stepKey(steps) !== stepKey((view.extraSteps || []).map((s) => s.approvers || []));
  const maxExtraSteps = view.maxExtraSteps ?? 4;
  const emptyStep = steps.findIndex((people) => !people.length);
  const updateStep = (i, people) => setSteps(steps.map((s, j) => (j === i ? people : s)));
  const removeStep = (i) => {
    setSteps(steps.filter((_, j) => j !== i));
    setPickingStep(null);
  };

  const addException = () => {
    const { requesterRole, approverRole } = newException;
    if (!requesterRole || !approverRole) return;
    if (!exceptions.some((e) => exceptionKey(e) === exceptionKey(newException))) {
      setExceptions([...exceptions, { requesterRole, approverRole }]);
    }
    setNewException({ requesterRole: '', approverRole: '' });
  };

  const run = async (action) => {
    setBusy(true);
    try {
      let result;
      if (action === 'save') {
        const body = isLevel2
          ? { approvers: ids }
          : { approvers: ids, exceptions, extraSteps: steps.map((people) => ({ approvers: people.map((a) => a._id) })) };
        result = isLevel2 ? await saveLevel2(body) : await saveDepartmentRule(department, body);
        toast.success(isLevel2 ? 'Level 2 reviewers saved' : `${departmentLabel(department)} approvers saved`);
      } else {
        result = isLevel2 ? await removeLevel2() : await removeDepartmentRule(department);
        toast.success('Back to role-based routing');
      }
      setConfirming(null);
      setPreview(null);
      onSaved?.(result?.openRequests || null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save'));
    } finally {
      setBusy(false);
    }
  };

  const showPreview = async () => {
    setPreviewing(true);
    try {
      setPreview(await previewDepartment(department));
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load the preview'));
    } finally {
      setPreviewing(false);
    }
  };

  const scope = isLevel2 ? 'open requests in every department' : `the ${openRequests} open request(s) in this department`;

  return (
    <section aria-label={isLevel2 ? 'Level 2 reviewers' : `${departmentLabel(department)} approvers`} className="space-y-5">
      <header className="space-y-1">
        <h2 className="text-lg font-semibold text-gray-800">
          {isLevel2 ? 'Level 2 reviewers (company-wide)' : departmentLabel(department)}
        </h2>
        <p className="text-sm text-gray-500">
          {isLevel2
            ? 'Every request also goes to these people. The general list shows it to them once Level 1 has approved.'
            : 'Level 1: requests from this department go to these people first.'}
        </p>
        {!isLevel2 && <p className="text-xs text-gray-500">{openRequests} open request(s)</p>}
      </header>

      {view.warnings?.length > 0 && (
        <ul aria-label="Warnings" className="space-y-1">
          {view.warnings.map((w) => (
            <li key={w} className="rounded-md bg-amber-50 border border-amber-200 px-3 py-1.5 text-sm text-amber-800">{w}</li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-gray-700">{isLevel2 ? 'Approvers' : 'Step 1 · Department approvers'}</h3>
        <p className="text-xs text-gray-500">Everyone listed must approve.</p>
        {!approvers.length && <p className="text-sm text-gray-400">Nobody yet.</p>}
        <ul aria-label="Chosen approvers" className="flex flex-wrap gap-2">
          {approvers.map((a) => (
            <li key={a._id} className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${a.canApprove === false ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-gray-50'}`}>
              <span className="font-medium text-gray-800">{a.name}</span>
              <span className="text-gray-500">{a.role}</span>
              {a.onLeave && <span className="rounded-full bg-amber-100 px-2 text-xs text-amber-700">On leave</span>}
              {a.canApprove === false && <span className="rounded-full bg-red-100 px-2 text-xs text-red-700">No approval rights</span>}
              <button
                type="button"
                onClick={() => setApprovers(approvers.filter((x) => x._id !== a._id))}
                aria-label={`Remove ${a.name}`}
                className="text-gray-400 hover:text-red-600"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <ApproverPicker exclude={ids} onPick={(p) => setApprovers([...approvers, p])} />
      </div>

      {!isLevel2 && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-700">Step 2 · Company-wide reviewers</h3>
            <p className="text-xs text-gray-500">Set on the Level 2 tab. Everyone listed must approve.</p>
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-gray-700">Extra steps</h3>
            <p className="text-xs text-gray-500">
              Run in order after step 2. In each extra step, one approval from anyone listed is enough.
              Up to {maxExtraSteps + 2} steps in total.
            </p>
          </div>

          <ol aria-label="Extra steps" className="space-y-3">
            {steps.map((people, i) => {
              const level = i + 3;
              return (
                <li key={level} aria-label={`Step ${level}`} className="rounded-lg border border-gray-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700">Step {level} · one approval is enough</span>
                    <button type="button" onClick={() => removeStep(i)} className="text-xs text-red-600 hover:underline">
                      Remove step {level}
                    </button>
                  </div>
                  {!people.length && <p className="text-xs text-red-600">Add at least one person.</p>}
                  <ul className="flex flex-wrap gap-2">
                    {people.map((a) => (
                      <li key={a._id} className="flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-sm">
                        <span className="font-medium text-gray-800">{a.name}</span>
                        <span className="text-gray-500">{a.role}</span>
                        {a.onLeave && <span className="rounded-full bg-amber-100 px-2 text-xs text-amber-700">On leave</span>}
                        <button
                          type="button"
                          onClick={() => updateStep(i, people.filter((x) => x._id !== a._id))}
                          aria-label={`Remove ${a.name} from step ${level}`}
                          className="text-gray-400 hover:text-red-600"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                  {pickingStep === i ? (
                    <ApproverPicker
                      label={`Add to step ${level}`}
                      exclude={people.map((a) => a._id)}
                      onPick={(p) => updateStep(i, [...people, p])}
                    />
                  ) : (
                    <button type="button" onClick={() => setPickingStep(i)} className="text-xs text-blue-600 hover:underline">
                      Add people to step {level}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>

          {steps.length < maxExtraSteps ? (
            <button
              type="button"
              onClick={() => { setSteps([...steps, []]); setPickingStep(steps.length); }}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
            >
              Add a step
            </button>
          ) : (
            <p className="text-xs text-gray-500">Maximum of {maxExtraSteps + 2} steps reached.</p>
          )}
        </div>
      )}

      {!isLevel2 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-700">Exceptions</h3>
          <p className="text-xs text-gray-500">A request raised by someone with the first role never goes to an approver with the second role.</p>
          <ul aria-label="Exceptions" className="space-y-1">
            {exceptions.map((e) => (
              <li key={exceptionKey(e)} className="flex items-center justify-between rounded-md bg-gray-50 px-3 py-1.5 text-sm">
                <span><b>{e.requesterRole}</b> never goes to <b>{e.approverRole}</b></span>
                <button
                  type="button"
                  onClick={() => setExceptions(exceptions.filter((x) => exceptionKey(x) !== exceptionKey(e)))}
                  aria-label={`Remove exception ${e.requesterRole} to ${e.approverRole}`}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-gray-600">
              Requester role
              <select
                value={newException.requesterRole}
                onChange={(e) => setNewException({ ...newException, requesterRole: e.target.value })}
                className="mt-1 block rounded-md border border-gray-300 px-2 py-1 text-sm"
              >
                <option value="">Choose…</option>
                {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-600">
              Approver role
              <select
                value={newException.approverRole}
                onChange={(e) => setNewException({ ...newException, approverRole: e.target.value })}
                className="mt-1 block rounded-md border border-gray-300 px-2 py-1 text-sm"
              >
                <option value="">Choose…</option>
                {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <button
              type="button"
              onClick={addException}
              disabled={!newException.requesterRole || !newException.approverRole}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Add exception
            </button>
          </div>
        </div>
      )}

      {confirming ? (
        <div role="alertdialog" aria-label="Confirm change" className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-2">
          <p className="text-sm text-blue-900">
            {confirming === 'save'
              ? `Save these approvers? This also updates ${scope} that are still pending. Approvals already given are kept.`
              : `Go back to role-based routing? This also updates ${scope} that are still pending.`}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => run(confirming)}
              disabled={busy}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Yes, save'}
            </button>
            <button type="button" onClick={() => setConfirming(null)} disabled={busy} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setConfirming('save')}
            disabled={!dirty || emptyStep >= 0}
            title={emptyStep >= 0 ? `Step ${emptyStep + 3} has nobody in it` : undefined}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Save
          </button>
          {view.hasRule && (
            <button type="button" onClick={() => setConfirming('remove')} className="rounded-md border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">
              Back to role-based routing
            </button>
          )}
          {!isLevel2 && (
            <button type="button" onClick={showPreview} disabled={previewing} className="rounded-md border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">
              {previewing ? 'Loading…' : 'Who would a new request go to?'}
            </button>
          )}
        </div>
      )}

      {preview && (
        <div aria-label="Preview" className="rounded-lg border border-gray-200 p-3 text-sm space-y-1">
          <p className="font-semibold text-gray-700">A new request from this department goes to (saved settings):</p>
          {preview.warning && <p className="text-red-600">{preview.warning}</p>}
          <ul className="list-disc pl-5">
            {preview.approvers.map((a) => (
              <li key={`${a._id}-${a.level}`}>Level {a.level}: {a.name} ({a.role}){a.onLeave ? ' · on leave' : ''}</li>
            ))}
          </ul>
        </div>
      )}

      {view.history?.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-gray-700">Recent changes</h3>
          <ul aria-label="Recent changes" className="text-xs text-gray-600 space-y-0.5">
            {view.history.map((h) => (
              <li key={`${h.at}-${h.change}`}>{fmtDate(h.at)} · {h.byName || 'Someone'}: {h.change}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
