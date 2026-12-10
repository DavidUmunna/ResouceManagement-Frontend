import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  getUserBalance,
  updateEntitlement,
  resetEntitlement,
  setLeaveCategory,
  getPolicy,
  updatePolicy,
  setCarriedOver,
  updateEmployeeDetails,
} from '../../../services/leaveService';
import {
  LEAVE_TYPES,
  LEAVE_CATEGORIES,
  CATEGORY_LABELS,
  FLAT_LEAVE_TYPES,
  DEFAULT_ANNUAL_BY_CATEGORY,
  DEFAULT_FLAT_ENTITLEMENTS,
  categoryLabel,
  staffDetails,
  fmtDate,
} from '../../../constants/leave';

const inputClass =
  'w-full px-2 py-1.5 border border-blue-300 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white';

// ── Organisation policy ───────────────────────────────────────────────────────
function BulkDefaults() {
  const [annual, setAnnual] = useState({ ...DEFAULT_ANNUAL_BY_CATEGORY });
  const [flat, setFlat] = useState({ ...DEFAULT_FLAT_ENTITLEMENTS });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Seed inputs from the live policy on mount
  useEffect(() => {
    getPolicy()
      .then((res) => {
        const p = res.data;
        if (!p) return;
        setAnnual((prev) => ({ ...prev, ...(p.AnnualByCategory || {}) }));
        setFlat((prev) => {
          const next = { ...prev };
          FLAT_LEAVE_TYPES.forEach((t) => { if (p[t] !== undefined) next[t] = p[t]; });
          return next;
        });
      })
      .catch(() => toast.error('Failed to load current policy'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updatePolicy({ AnnualByCategory: annual, ...flat });
      toast.success("Leave policy saved — this year's balances now follow it (except individual adjustments)");
    } catch {
      toast.error('Failed to save policy');
    } finally {
      setSaving(false);
    }
  };

  const numberInput = (label, value, onChange) => (
    <input
      type="number"
      min={0}
      step={1}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={inputClass}
      aria-label={label}
    />
  );

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-blue-900">Organisation Leave Policy</h3>
        <p className="text-xs text-blue-700 mt-0.5">
          All values are working days (1 week = 5). Annual leave depends on the staff category; every other
          type is the same for everyone. Saving updates this year's balances, except where an employee has
          an individual adjustment.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {LEAVE_TYPES.map((t) => (
            <div key={t} className="h-14 rounded-lg bg-blue-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          <fieldset>
            <legend className="text-xs font-semibold text-blue-900 mb-2">Annual leave by category</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {LEAVE_CATEGORIES.map((c) => (
                <div key={c}>
                  <label className="block text-xs font-medium text-blue-800 mb-1">{CATEGORY_LABELS[c]}</label>
                  {numberInput(`Annual entitlement for ${CATEGORY_LABELS[c]}`, annual[c], (v) =>
                    setAnnual((prev) => ({ ...prev, [c]: v }))
                  )}
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold text-blue-900 mb-2">Other leave (everyone)</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {FLAT_LEAVE_TYPES.map((type) => (
                <div key={type}>
                  <label className="block text-xs font-medium text-blue-800 mb-1">{type}</label>
                  {numberInput(`${type} entitlement for everyone`, flat[type], (v) =>
                    setFlat((prev) => ({ ...prev, [type]: v }))
                  )}
                </div>
              ))}
            </div>
          </fieldset>
        </>
      )}

      <div className="flex items-center gap-4">
        <button
          onClick={handleSave}
          disabled={saving || loading}
          className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save Policy'}
        </button>
        <button
          onClick={() => {
            setAnnual({ ...DEFAULT_ANNUAL_BY_CATEGORY });
            setFlat({ ...DEFAULT_FLAT_ENTITLEMENTS });
          }}
          disabled={saving || loading}
          className="text-xs text-blue-600 hover:underline disabled:opacity-40"
        >
          Reset to staff sheet values
        </button>
      </div>
    </div>
  );
}

// ── Per-employee ──────────────────────────────────────────────────────────────
function UserEditor({ users }) {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [balance, setBalance] = useState(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [draft, setDraft] = useState({}); // { Annual: 15, ... }
  const [saving, setSaving] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);

  const showBalance = (data) => {
    setBalance(data);
    const summary = data?.summary || {};
    const init = {};
    LEAVE_TYPES.forEach((t) => { init[t] = summary[t]?.entitlement ?? 0; });
    setDraft(init);
  };

  const reload = async () => showBalance((await getUserBalance(selectedUserId)).data);

  useEffect(() => {
    if (!selectedUserId) { setBalance(null); setDraft({}); return; }
    setLoadingBalance(true);
    getUserBalance(selectedUserId)
      .then((res) => showBalance(res.data))
      .catch(() => toast.error('Failed to load balance'))
      .finally(() => setLoadingBalance(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUserId]);

  const summary = balance?.summary || {};
  const changedTypes = LEAVE_TYPES.filter(
    (t) => String(draft[t]) !== String(summary[t]?.entitlement ?? 0)
  );

  const handleCategory = async (e) => {
    const category = e.target.value || null;
    setSavingCategory(true);
    try {
      const res = await setLeaveCategory(selectedUserId, category);
      showBalance(res.data.balance);
      toast.success(
        category
          ? `Category set to ${CATEGORY_LABELS[category]} — annual leave is now ${res.data.balance.summary.Annual.entitlement} days`
          : 'Category cleared — this employee cannot request annual leave until it is set'
      );
    } catch {
      toast.error('Failed to set leave category');
    } finally {
      setSavingCategory(false);
    }
  };

  // Only the values that were changed are saved; the rest keep following the policy.
  const handleSave = async () => {
    if (changedTypes.length === 0) {
      toast.info('No changes to save');
      return;
    }
    setSaving(true);
    let failed = 0;
    for (const type of changedTypes) {
      const val = parseInt(draft[type], 10);
      if (isNaN(val) || val < 0) { failed += 1; continue; }
      try {
        await updateEntitlement(selectedUserId, type, val);
      } catch {
        failed += 1;
      }
    }
    setSaving(false);
    if (failed === 0) toast.success('Entitlements saved');
    else toast.error(`${failed} type(s) failed to save`);
    try { await reload(); } catch { /* keep what is shown */ }
  };

  const handleReset = async (type) => {
    try {
      await resetEntitlement(selectedUserId, type);
      await reload();
      toast.success(`${type} is back to the category value`);
    } catch {
      toast.error(`Failed to reset ${type}`);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <h3 className="text-sm font-semibold text-gray-800">Edit Individual Employee</h3>

      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Select Employee</label>
        <select
          value={selectedUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          className="w-full max-w-sm px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Select employee"
        >
          <option value="">— choose employee —</option>
          {users?.data?.map((u) => (
            <option key={u._id} value={u._id}>
              {u.name || u.username} ({u.role}){u.leaveCategory ? ` · ${categoryLabel(u.leaveCategory)}` : ''}
            </option>
          ))}
        </select>
      </div>

      {loadingBalance && (
        <div className="space-y-2">
          {LEAVE_TYPES.map((t) => (
            <div key={t} className="h-10 rounded bg-gray-100 animate-pulse" />
          ))}
        </div>
      )}

      {!loadingBalance && balance && (
        <>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Leave category</label>
            <select
              value={balance.leaveCategory || ''}
              onChange={handleCategory}
              disabled={savingCategory}
              className="w-full max-w-xs px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              aria-label="Leave category"
            >
              <option value="">Not set</option>
              {LEAVE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
              ))}
            </select>
            {!balance.leaveCategory && (
              <p className="text-xs text-amber-700 mt-1">
                No category set: this employee can't request annual leave.
              </p>
            )}
          </div>

          <EmployeeRecord userId={selectedUserId} balance={balance} onSaved={reload} users={users?.data || []} />

          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500 tracking-wide">
                <tr>
                  {['Leave Type', 'Entitlement (days)', 'Taken', 'Balance', 'Source'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {LEAVE_TYPES.map((type) => {
                  const d = summary[type] || { taken: 0, balance: 0 };
                  return (
                    <tr key={type} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-700">{type}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={0}
                          value={draft[type] ?? ''}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, [type]: e.target.value }))
                          }
                          aria-label={`${type} entitlement`}
                          className="w-24 px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-4 py-3 text-gray-600">{d.taken}</td>
                      <td className="px-4 py-3 text-gray-600">{d.balance}</td>
                      <td className="px-4 py-3 text-xs">
                        {d.override ? (
                          <span className="inline-flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Custom</span>
                            <button
                              onClick={() => handleReset(type)}
                              className="text-blue-600 hover:underline"
                              aria-label={`Reset ${type} to category value`}
                            >
                              Reset
                            </button>
                          </span>
                        ) : (
                          <span className="text-gray-500">{type === 'Annual' ? 'Category' : 'Policy'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <button
              onClick={() => showBalance(balance)}
              className="text-xs text-gray-500 hover:underline"
            >
              Revert
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition disabled:opacity-50"
            >
              {saving ? 'Saving…' : `Save Changes${changedTypes.length ? ` (${changedTypes.length})` : ''}`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Form LF 01 details kept by HR: staff ID, joining date, position, carry-over ──
const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

function EmployeeRecord({ userId, balance, onSaved, users = [] }) {
  const employee = balance?.employee || {};
  const savedCarried = balance?.summary?.Annual?.carriedOver ?? 0;
  const [details, setDetails] = useState({});
  const [carried, setCarried] = useState('0');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDetails({
      employeeId: employee.employeeId || '',
      joiningDate: toDateInput(employee.joiningDate),
      position: employee.position || '',
    });
    setCarried(String(savedCarried));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [balance]);

  const detailsChanged =
    details.employeeId !== (employee.employeeId || '') ||
    details.joiningDate !== toDateInput(employee.joiningDate) ||
    details.position !== (employee.position || '');
  const carriedChanged = String(carried) !== String(savedCarried);

  const handleSave = async () => {
    if (!detailsChanged && !carriedChanged) {
      toast.info('No changes to save');
      return;
    }
    const carriedDays = Number(carried);
    if (carriedChanged && (!Number.isInteger(carriedDays) || carriedDays < 0)) {
      toast.error('Carried-over days must be a whole number, 0 or more');
      return;
    }
    setSaving(true);
    try {
      if (detailsChanged) {
        await updateEmployeeDetails(userId, {
          employeeId: details.employeeId,
          position: details.position,
          joiningDate: details.joiningDate || null,
        });
      }
      if (carriedChanged) await setCarriedOver(userId, 'Annual', carriedDays);
      toast.success('Employee record saved');
      await onSaved();
    } catch (err) {
      toast.error(err?.response?.data?.errors?.[0] || err?.response?.data?.message || 'Failed to save employee record');
    } finally {
      setSaving(false);
    }
  };

  // Blank fields fall back to the user ID / role / account date on the form; show which
  const defaults = staffDetails({ ...employee, employeeId: '', position: '', joiningDate: null });
  // Other people whose form would show the same staff ID as this person's
  const myStaffId = details.employeeId || defaults.staffId;
  const sameStaffId = users.filter(
    (u) => String(u._id) !== String(userId) && myStaffId && staffDetails(u).staffId === myStaffId
  );
  const field = (label, key, type = 'text', placeholder = '') => (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      <input
        type={type}
        placeholder={placeholder}
        value={details[key] ?? ''}
        onChange={(e) => setDetails((p) => ({ ...p, [key]: e.target.value }))}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </label>
  );

  return (
    <div className="rounded-xl border border-gray-200 p-4 space-y-3">
      <div>
        <h4 className="text-sm font-semibold text-gray-800">Leave form details</h4>
        <p className="text-xs text-gray-500">
          Printed on the employee's Leave Application Form (LF 01). Left blank, the form uses the first
          5 digits of their user ID, their role, and the date their account was created
          {defaults.joiningDate ? ` (${fmtDate(defaults.joiningDate)})` : ''}.
        </p>
      </div>
      {sameStaffId.length > 0 && (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
          Staff ID {myStaffId} is also used by {sameStaffId.map((u) => u.name || u.username).join(', ')}.
          Enter a different staff ID for one of them.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {field('Staff ID', 'employeeId', 'text', defaults.staffId && `Blank = ${defaults.staffId} (from user ID)`)}
        {field('Position', 'position', 'text', defaults.position && `Blank = role (${defaults.position})`)}
        {field('Date of joining', 'joiningDate', 'date')}
        <label className="block">
          <span className="block text-xs font-medium text-gray-600 mb-1">
            Annual days carried over from last year
          </span>
          <input
            type="number"
            min={0}
            step={1}
            value={carried}
            onChange={(e) => setCarried(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>
      </div>
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save Employee Record'}
        </button>
      </div>
    </div>
  );
}

// ── Combined export ───────────────────────────────────────────────────────────
export default function EntitlementEditor({ users }) {
  return (
    <div className="space-y-6">
      <BulkDefaults />
      <UserEditor users={users} />
    </div>
  );
}
