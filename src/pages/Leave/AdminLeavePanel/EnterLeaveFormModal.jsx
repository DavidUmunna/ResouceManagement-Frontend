import React, { useMemo, useState } from 'react';
import { LEAVE_TYPES, parseDay, workingDaysBetween, withStartDate } from '../../../constants/leave';

// Admins and HR key in a leave form for someone else: usually staff with no app login, or a
// paper form LF 01 that the supervisor, HOD and MD have already signed. A paper form goes
// straight to the HR step; the days come off the balance when HR approves it. If it is more
// than the person has left it is still accepted and marked "Over allowance".

const today = () => new Date().toISOString().split('T')[0];

const EMPTY = () => ({
  applicantId: '',
  leaveType: 'Annual',
  startDate: today(),
  endDate: today(),
  reason: '',
  leaveAddress: '',
  supervisor: '',
  paperForm: true,
  declaration: false,
});

const inputClass = (hasError) =>
  `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 ${
    hasError ? 'border-red-400' : 'border-gray-300'
  }`;

// What POST /api/v2/leave/requests gets
export const buildLeaveFormPayload = (form) => {
  const payload = {
    applicantId: form.applicantId,
    leaveType: form.leaveType,
    startDate: form.startDate,
    endDate: form.endDate,
    reason: form.reason.trim(),
    leaveAddress: form.leaveAddress.trim(),
    declaration: true,
    paperForm: Boolean(form.paperForm),
  };
  if (!form.paperForm && form.supervisor) payload.supervisor = form.supervisor;
  return payload;
};

export default function EnterLeaveFormModal({ employees = [], supervisors = [], onSubmit, onClose, busy, serverError }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [filter, setFilter] = useState('');

  const days = workingDaysBetween(parseDay(form.startDate), parseDay(form.endDate));

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = [...employees].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return q ? list.filter((u) => (u.name || '').toLowerCase().includes(q)) : list;
  }, [employees, filter]);

  const set = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    if (errors[name]) setErrors((p) => ({ ...p, [name]: '' }));
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'startDate') {
      setForm((p) => withStartDate(p, value));
      setErrors((p) => ({ ...p, startDate: '', endDate: '' }));
      return;
    }
    set(name, type === 'checkbox' ? checked : value);
  };

  const validate = () => {
    const e = {};
    if (!form.applicantId) e.applicantId = 'Pick the employee';
    if (!form.startDate) e.startDate = 'Start date is required';
    if (!form.endDate) e.endDate = 'End date is required';
    else if (form.endDate < form.startDate) e.endDate = 'End date must be on or after start date';
    else if (days === 0) e.endDate = 'These dates fall on a weekend — pick at least one working day';
    if (form.reason.trim().length < 10) e.reason = 'Enter the reason (at least 10 characters)';
    if (!form.leaveAddress.trim()) e.leaveAddress = 'Enter where they can be reached while on leave';
    if (!form.paperForm && form.supervisor && form.supervisor === form.applicantId) {
      e.supervisor = 'Pick someone other than the employee';
    }
    if (!form.declaration) e.declaration = 'Confirm the employee signed the declaration';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    await onSubmit(buildLeaveFormPayload(form));
  };

  const error = (name) =>
    errors[name] ? <p className="text-red-500 text-xs mt-1">{errors[name]}</p> : null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="enter-leave-form-title"
        className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center p-5 border-b border-gray-200">
          <div>
            <h2 id="enter-leave-form-title" className="text-lg font-bold text-gray-800">Enter leave form</h2>
            <p className="text-xs text-gray-500">For staff without an app login, or a signed paper form LF 01</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl" aria-label="Close">✕</button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">
          <div>
            <label htmlFor="elf-employee" className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
            <input
              type="text"
              placeholder="Filter by name…"
              aria-label="Filter employees"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className={`${inputClass(false)} mb-2`}
            />
            <select
              id="elf-employee"
              name="applicantId"
              value={form.applicantId}
              onChange={handleChange}
              disabled={busy}
              className={inputClass(errors.applicantId)}
            >
              <option value="">Select employee</option>
              {shown.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}{u.hasLogin === false ? ' (no login)' : ''}
                </option>
              ))}
            </select>
            {error('applicantId')}
          </div>

          <div>
            <label htmlFor="elf-type" className="block text-sm font-medium text-gray-700 mb-1">Leave type</label>
            <select id="elf-type" name="leaveType" value={form.leaveType} onChange={handleChange} disabled={busy} className={inputClass(false)}>
              {LEAVE_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="elf-start" className="block text-sm font-medium text-gray-700 mb-1">Start date</label>
              <input id="elf-start" type="date" name="startDate" value={form.startDate} onChange={handleChange} disabled={busy} className={inputClass(errors.startDate)} />
              {error('startDate')}
            </div>
            <div>
              <label htmlFor="elf-end" className="block text-sm font-medium text-gray-700 mb-1">End date</label>
              <input id="elf-end" type="date" name="endDate" value={form.endDate} min={form.startDate} onChange={handleChange} disabled={busy} className={inputClass(errors.endDate)} />
              {error('endDate')}
            </div>
          </div>
          <p className="text-xs text-gray-500">Working days: {days || '—'}</p>

          <div>
            <label htmlFor="elf-reason" className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
            <textarea id="elf-reason" name="reason" rows={2} value={form.reason} onChange={handleChange} disabled={busy} className={`${inputClass(errors.reason)} resize-none`} />
            {error('reason')}
          </div>

          <div>
            <label htmlFor="elf-address" className="block text-sm font-medium text-gray-700 mb-1">Address while on leave</label>
            <input id="elf-address" type="text" name="leaveAddress" value={form.leaveAddress} onChange={handleChange} disabled={busy} className={inputClass(errors.leaveAddress)} />
            {error('leaveAddress')}
          </div>

          <label className="flex items-start gap-2 p-3 rounded-lg bg-blue-50 border border-blue-100 cursor-pointer">
            <input type="checkbox" name="paperForm" checked={form.paperForm} onChange={handleChange} disabled={busy} className="mt-1" />
            <span>
              <span className="block text-sm font-medium text-gray-800">Already approved on paper</span>
              <span className="block text-xs text-gray-600">
                Supervisor, Head of Department and MD signed the paper form. It goes straight to the HR step,
                and the days come off their balance when HR approves it. If it is more than they have left it is
                still accepted and marked "Over allowance".
              </span>
            </span>
          </label>

          {!form.paperForm && (
            <div>
              <label htmlFor="elf-supervisor" className="block text-sm font-medium text-gray-700 mb-1">Supervisor (optional)</label>
              <select id="elf-supervisor" name="supervisor" value={form.supervisor} onChange={handleChange} disabled={busy} className={inputClass(errors.supervisor)}>
                <option value="">None — goes to the head of department</option>
                {supervisors.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
              {error('supervisor')}
              <p className="text-xs text-gray-500 mt-1">It goes through the normal approvals: Supervisor → HOD → MD → HR.</p>
            </div>
          )}

          <div>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" name="declaration" checked={form.declaration} onChange={handleChange} disabled={busy} className="mt-1" />
              The employee signed the declaration on the form
            </label>
            {error('declaration')}
          </div>

          {serverError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{serverError}</div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 font-medium disabled:opacity-50">
              {busy ? 'Saving…' : 'Save form'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
