import React from 'react';
import { createPortal } from 'react-dom';
import logo from '../../components/assets/haldenlogo_1.png';
import './LeaveFormView.css';
import {
  APPROVAL_STAGES,
  STAGE_LABELS,
  DECLARATION,
  nextWorkingDay,
  fmtDate,
  stageLabel,
  stageWithNames,
  staffDetails,
  fmtNaira,
  ALLOWANCE_LEAVE_TYPE,
} from '../../constants/leave';

// A completed (or in-progress) form LF 01, as the approvers and the employee see it.
// "Print" uses the browser's print dialog. The form is portalled under <body> so the
// print stylesheet (LeaveFormView.css) can hide the rest of the app and print only the form.

const COMPANY = 'Halden Nigeria Limited';

const DECISION_STYLES = {
  Approved: 'text-green-700',
  Disapproved: 'text-red-700',
  Skipped: 'text-gray-400',
};

function Row({ label, children }) {
  return (
    <div className="leave-print-keep grid grid-cols-3 gap-3 py-1.5 border-b border-gray-100 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="leave-form-value col-span-2 min-w-0 text-gray-800">{children || '—'}</dd>
    </div>
  );
}

function Signature({ stage, request }) {
  const entry = [...(request.approvals || [])].reverse().find((a) => a.stage === stage);
  const waiting = request.status === 'Pending' && (request.stage || 'HR') === stage;

  let body;
  if (entry) {
    body = (
      <>
        <span className={`font-semibold ${DECISION_STYLES[entry.decision] || ''}`}>{entry.decision}</span>
        {entry.decision !== 'Skipped' && (
          <span className="text-gray-700">
            {' '}by {entry.byName || '—'}
            {entry.onBehalf && <span className="text-gray-500"> (admin, on behalf)</span>}
          </span>
        )}
        <span className="text-gray-500"> · {fmtDate(entry.at)}</span>
        {entry.comment && <p className="text-gray-600 italic mt-0.5">“{entry.comment}”</p>}
      </>
    );
  } else if (waiting) {
    body = <span className="text-amber-700 font-medium">Waiting for decision</span>;
  } else {
    body = <span className="text-gray-400">—</span>;
  }

  // Steps still to come show who can sign them (from the server); decided steps show who did.
  let heading;
  if (!entry && request.status === 'Pending') heading = stageWithNames(request, stage);
  else {
    const who = stage === 'SUPERVISOR' && request.supervisor?.name ? ` (${request.supervisor.name})` : '';
    heading = `${STAGE_LABELS[stage]}${who}`;
  }
  return (
    <li className="leave-print-keep py-2 border-b border-gray-100 text-sm">
      <p className="text-xs uppercase tracking-wide text-gray-500">{heading}</p>
      <div className="leave-form-value">{body}</div>
    </li>
  );
}

// "Leave Allowance Due" (HR) and "Leave Allowance Paid" (Finance), as on the paper form
function FinanceSection({ allowance: a }) {
  const due = a.amount != null;
  return (
    <section className="leave-print-keep rounded-lg bg-gray-50 p-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
        For Finance / Accounts Department only
      </h3>
      <dl>
        <Row label="Leave allowance due">
          {due ? (
            <>
              <span className="font-semibold">{fmtNaira(a.amount)}</span>
              <span className="text-gray-500"> · entered by {a.setByName || '—'}, {fmtDate(a.setAt)}</span>
            </>
          ) : (
            <span className="text-gray-400">Not entered by HR</span>
          )}
        </Row>
        <Row label="Leave allowance paid">
          {a.paidAt ? (
            <>
              <span className="font-semibold text-green-700">Paid {fmtDate(a.paidAt)}</span>
              <span className="text-gray-600">
                {' '}by {a.paidByName || '—'}
                {a.paidOnBehalf && <span className="text-gray-500"> (admin, on behalf)</span>}
              </span>
              {a.reference && <span className="block text-gray-500">Ref: {a.reference}</span>}
            </>
          ) : (
            <span className="text-gray-400">{due ? 'Not paid yet' : '—'}</span>
          )}
        </Row>
      </dl>
    </section>
  );
}

export default function LeaveFormView({ request, onClose }) {
  if (!request) return null;
  const u = request.user || {};
  const staff = staffDetails(u);
  const snap = request.snapshot || {};
  const resumption = request.hrConfirmation?.resumptionDate || nextWorkingDay(request.endDate);
  const waitingFor = stageLabel(request);

  return createPortal(
    <div className="leave-print-root fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black bg-opacity-40">
      <div
        role="dialog"
        aria-label="Leave application form"
        className="leave-print-sheet bg-white rounded-xl shadow-xl w-full max-w-2xl mx-4 my-8 p-6 space-y-5"
      >
        <header className="flex items-center gap-4 pb-3 border-b-2 border-yellow-500">
          <img src={logo} alt={`${COMPANY} logo`} className="h-12 w-auto flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-gray-900">{COMPANY}</p>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">Leave Application Form</h2>
          </div>
          <div className="flex-shrink-0 text-right text-xs text-gray-500">
            <p className="font-semibold text-gray-700">LF 01</p>
            <p>Submitted {fmtDate(request.createdAt)}</p>
          </div>
        </header>

        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span>
            Status: <span className="font-semibold">{request.status}</span>
          </span>
          {waitingFor && <span className="text-xs text-amber-700">Waiting for: {waitingFor}</span>}
        </div>

        {request.shortNotice && (
          <p role="status" className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-xs text-amber-800">
            Short notice: applied less than 2 weeks before the leave starts.
          </p>
        )}

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">Employee details</h3>
          <dl>
            <Row label="Name">{u.name}</Row>
            <Row label="Staff ID">{staff.staffId}</Row>
            <Row label="Department">{u.Department}</Row>
            <Row label="Position">{staff.position}</Row>
            <Row label="Date of joining">{staff.joiningDate && fmtDate(staff.joiningDate)}</Row>
          </dl>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">Leave details</h3>
          <dl>
            <Row label="Type of leave">{request.leaveType}</Row>
            {snap.entitlement !== null && snap.entitlement !== undefined && (
              <>
                <Row label="Leave entitlement">{`${snap.entitlement} day(s)`}</Row>
                <Row label="Accrued from previous year">{`${snap.carriedOver || 0} day(s)`}</Row>
                <Row label="Taken before this request">{`${snap.taken || 0} day(s)`}</Row>
              </>
            )}
            <Row label="Days required">{`${request.daysRequested} working day(s)`}</Row>
            <Row label="Leave dates">{`${fmtDate(request.startDate)} – ${fmtDate(request.endDate)}`}</Row>
            <Row label="Date of resumption">{fmtDate(resumption)}</Row>
            <Row label="Reason">{request.reason}</Row>
            <Row label="Reliever">{request.reliever?.name}</Row>
            <Row label="Address while on leave">{request.leaveAddress}</Row>
          </dl>
          {request.declaredAt && (
            <p className="leave-print-keep text-xs text-gray-600 mt-2">
              ☑ {DECLARATION} <span className="text-gray-400">({fmtDate(request.declaredAt)})</span>
            </p>
          )}
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">Approvals</h3>
          <ol>
            {APPROVAL_STAGES.map((stage) => (
              <Signature key={stage} stage={stage} request={request} />
            ))}
          </ol>
        </section>

        {request.status === 'Approved' && request.hrConfirmation && (
          <section className="leave-print-keep rounded-lg bg-gray-50 p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">
              For Human Resources Department only
            </h3>
            <dl>
              <Row label="Confirmed leave balance">
                {request.hrConfirmation.confirmedBalance !== null &&
                request.hrConfirmation.confirmedBalance !== undefined
                  ? `${request.hrConfirmation.confirmedBalance} day(s)`
                  : null}
              </Row>
              <Row label="Resumption date">{fmtDate(request.hrConfirmation.resumptionDate)}</Row>
            </dl>
          </section>
        )}

        {((request.status === 'Approved' && request.leaveType === ALLOWANCE_LEAVE_TYPE) ||
          request.allowance?.amount != null) && <FinanceSection allowance={request.allowance || {}} />}

        <div className="leave-print-hide flex justify-end gap-2">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50"
          >
            Print
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
