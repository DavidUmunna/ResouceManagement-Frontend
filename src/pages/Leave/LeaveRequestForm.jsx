import React, { useState } from 'react';
import {
  LEAVE_TYPES,
  NOTICE_DAYS,
  NOTICE_LEAVE_TYPES,
  DECLARATION,
  parseDay,
  workingDaysBetween,
  nextWorkingDay,
  fmtDate,
  categoryLabel,
  staffDetails,
  withStartDate,
} from '../../constants/leave';

// Laid out like the paper form LF 01 (Leave Application Form).

const today = () => new Date().toISOString().split('T')[0];

const EMPTY = () => ({
  leaveType: 'Annual',
  startDate: today(),
  endDate: today(),
  reason: '',
  supervisor: '',
  reliever: '',
  leaveAddress: '',
  declaration: false,
});

const inputClass = (hasError) =>
  `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 ${
    hasError ? 'border-red-400' : 'border-gray-300'
  }`;

function Section({ title, children }) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{title}</legend>
      {children}
    </fieldset>
  );
}

function Fact({ label, value }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="text-sm font-medium text-gray-800">{value || '—'}</dd>
    </div>
  );
}

const personLabel = (p) => {
  const detail = p.position || p.Department;
  return detail ? `${p.name} — ${detail}` : p.name;
};

export default function LeaveRequestForm({ onSubmit, loading, serverError, balance = null, colleagues = [] }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});

  const start = parseDay(form.startDate);
  const end = parseDay(form.endDate);
  const daysRequired = workingDaysBetween(start, end);
  const resumption = end && daysRequired > 0 ? nextWorkingDay(end) : null;

  const noticeCutoff = new Date();
  noticeCutoff.setHours(0, 0, 0, 0);
  noticeCutoff.setDate(noticeCutoff.getDate() + NOTICE_DAYS);
  const shortNotice = NOTICE_LEAVE_TYPES.includes(form.leaveType) && start && start < noticeCutoff;

  const employee = balance?.employee;
  const staff = staffDetails(employee);
  const figures = balance?.summary?.[form.leaveType];

  const validate = () => {
    const e = {};
    if (!form.startDate) e.startDate = 'Start date is required';
    if (!form.endDate) e.endDate = 'End date is required';
    if (form.endDate < form.startDate) e.endDate = 'End date must be on or after start date';
    else if (form.startDate && form.endDate && daysRequired === 0) {
      e.endDate = 'These dates fall on a weekend — pick at least one working day';
    }
    if (!form.reason.trim() || form.reason.trim().length < 10)
      e.reason = 'Please provide a reason (at least 10 characters)';
    // Supervisor is optional: without one the form goes straight to the head of department
    if (form.reliever && form.supervisor && form.reliever === form.supervisor) {
      e.reliever = 'Your reliever should be someone other than your supervisor';
    }
    if (!form.leaveAddress.trim()) e.leaveAddress = 'Tell us where you can be reached while on leave';
    if (!form.declaration) e.declaration = 'Please confirm the declaration';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'startDate') {
      setForm((p) => withStartDate(p, value));
      setErrors((p) => ({ ...p, startDate: '', endDate: '' }));
      return;
    }
    setForm((p) => ({ ...p, [name]: type === 'checkbox' ? checked : value }));
    if (errors[name]) setErrors((p) => ({ ...p, [name]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    const payload = {
      leaveType: form.leaveType,
      startDate: form.startDate,
      endDate: form.endDate,
      reason: form.reason.trim(),
      leaveAddress: form.leaveAddress.trim(),
      declaration: true,
    };
    if (form.supervisor) payload.supervisor = form.supervisor;
    if (form.reliever) payload.reliever = form.reliever;
    const success = await onSubmit(payload);
    if (success) {
      setForm(EMPTY());
      setErrors({});
    }
  };

  const error = (name) =>
    errors[name] ? <p className="text-red-500 text-xs mt-1">{errors[name]}</p> : null;

  const dateField = (label, name, extra = {}) => (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        id={name}
        type="date"
        name={name}
        value={form[name]}
        onChange={handleChange}
        disabled={loading}
        className={inputClass(errors[name])}
        {...extra}
      />
      {error(name)}
    </div>
  );

  // Only managers, supervisors and admins can be the supervisor (the server enforces the same rule);
  // anyone can be the reliever.
  const supervisors = colleagues.filter((p) => p.canSupervise);

  const personSelect = (label, name, placeholder, people = colleagues, hint = null) => (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <select
        id={name}
        name={name}
        value={form[name]}
        onChange={handleChange}
        disabled={loading}
        className={inputClass(errors[name])}
      >
        <option value="">{placeholder}</option>
        {people.map((p) => (
          <option key={p._id} value={p._id}>{personLabel(p)}</option>
        ))}
      </select>
      {hint && !errors[name] && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
      {error(name)}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 space-y-6" noValidate>
      <div>
        <h2 className="text-lg font-semibold text-gray-800">Leave Application Form</h2>
        <p className="text-xs text-gray-500">LF 01 · Apply at least 2 weeks before planned leave starts</p>
      </div>

      {employee && (
        <Section title="Employee details">
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Fact label="Name" value={employee.name} />
            <Fact label="Staff ID" value={staff.staffId} />
            <Fact label="Department" value={employee.Department} />
            <Fact label="Position" value={staff.position} />
            <Fact label="Date of joining" value={staff.joiningDate && fmtDate(staff.joiningDate)} />
            <Fact label="Leave category" value={categoryLabel(balance.leaveCategory)} />
          </dl>
        </Section>
      )}

      <Section title="Leave details">
        <div>
          <label htmlFor="leaveType" className="block text-sm font-medium text-gray-700 mb-1">Leave Type</label>
          <select
            id="leaveType"
            name="leaveType"
            value={form.leaveType}
            onChange={handleChange}
            disabled={loading}
            className={inputClass(false)}
          >
            {LEAVE_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>

        {figures && (
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-gray-50 p-3" aria-label="Entitlement">
            {form.leaveType === 'Unpaid' ? (
              <Fact label="Entitlement" value="Not limited" />
            ) : (
              <>
                <Fact label="Entitlement" value={`${figures.entitlement} day(s)`} />
                <Fact label="Carried over from last year" value={`${figures.carriedOver || 0} day(s)`} />
                <Fact label="Taken this year" value={`${figures.taken} day(s)`} />
                <Fact label="Available" value={`${figures.balance} day(s)`} />
              </>
            )}
          </dl>
        )}

        <div className="grid grid-cols-2 gap-4">
          {dateField('Start Date', 'startDate', { min: today() })}
          {dateField('End Date', 'endDate', { min: form.startDate })}
        </div>

        <dl className="grid grid-cols-2 gap-4">
          <Fact label="Days required (working days)" value={daysRequired ? String(daysRequired) : '—'} />
          <Fact label="Date of resumption" value={resumption && fmtDate(resumption)} />
        </dl>

        {shortNotice && (
          <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {form.leaveType} leave should be applied for at least 2 weeks before it starts. You can still
            submit, but your approvers will see it was short notice.
          </div>
        )}

        <div>
          <label htmlFor="reason" className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
          <textarea
            id="reason"
            name="reason"
            rows={3}
            value={form.reason}
            onChange={handleChange}
            disabled={loading}
            placeholder="Brief explanation for your leave request…"
            className={`${inputClass(errors.reason)} resize-none`}
          />
          {error('reason')}
        </div>
      </Section>

      <Section title="While you are away">
        {personSelect(
          'Supervisor (optional)',
          'supervisor',
          '— no supervisor —',
          supervisors,
          form.supervisor
            ? 'Managers, supervisors and admins only. They approve first.'
            : 'Managers, supervisors and admins only. Leave blank to send it straight to your head of department.',
        )}
        {personSelect('Reliever (optional)', 'reliever', '— no reliever —')}
        <div>
          <label htmlFor="leaveAddress" className="block text-sm font-medium text-gray-700 mb-1">
            Address while on leave
          </label>
          <textarea
            id="leaveAddress"
            name="leaveAddress"
            rows={2}
            maxLength={300}
            value={form.leaveAddress}
            onChange={handleChange}
            disabled={loading}
            placeholder="Where you can be reached, with a phone number"
            className={`${inputClass(errors.leaveAddress)} resize-none`}
          />
          {error('leaveAddress')}
        </div>
      </Section>

      <div>
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            name="declaration"
            checked={form.declaration}
            onChange={handleChange}
            disabled={loading}
            className="mt-0.5"
          />
          <span>{DECLARATION}</span>
        </label>
        {error('declaration')}
        <p className="text-xs text-gray-500 mt-2">
          Your form goes to your supervisor (if you chose one), then your head of department, the Managing Director and HR.
          Days come off your balance when HR confirms.
        </p>
      </div>

      {serverError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-1">
          <p className="text-sm font-semibold text-red-700">{serverError.message}</p>
          {serverError.detail?.reason && (
            <p className="text-sm text-red-600">{serverError.detail.reason}</p>
          )}
          {serverError.detail?.remaining !== undefined && (
            <p className="text-xs text-red-500">
              Remaining balance: <span className="font-semibold">{serverError.detail.remaining} day(s)</span>
            </p>
          )}
          {serverError.detail?.policy && (
            <p className="text-xs text-red-500">
              Policy limit:{' '}
              <span className="font-semibold">
                {Object.entries(serverError.detail.policy)
                  .map(([type, days]) => `${type} — ${days} days`)
                  .join(', ')}
              </span>
            </p>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Submitting…
          </span>
        ) : 'Submit Request'}
      </button>
    </form>
  );
}
