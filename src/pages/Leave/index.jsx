import { LEAVE_TYPES, fmtDate, stageLabel, canSeeAllowances, canPayAllowance, canEnterAllowance } from '../../constants/leave';
import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import BalanceSummary from './BalanceSummary';
import LeaveRequestForm from './LeaveRequestForm';
import MyLeaveRequests from './MyLeaveRequests';
import LeaveFormView from './LeaveFormView';
import LeaveAllowances from './LeaveAllowances';
import { useUser } from '../../components/usercontext';
import ActionModal from './AdminLeavePanel/ActionModal';
import InfoModal from '../../components/InfoModal';
import {
  createLeaveRequest,
  getLeaveRequests,
  cancelLeaveRequest,
  getMyBalance,
  getColleagues,
  getAwaitingApproval,
  approveLeaveRequest,
  rejectLeaveRequest,
} from '../../services/leaveService';

// Requests waiting for this user's signature, at whichever step is theirs
function ApprovalQueue({ requests, loading, onView, onAct }) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => <div key={i} className="h-14 rounded-lg bg-gray-100 animate-pulse" />)}
      </div>
    );
  }
  if (!requests.length) {
    return <div className="text-center py-12 text-gray-400 text-sm">Nothing is waiting for your approval.</div>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-xs uppercase text-gray-500 tracking-wide">
          <tr>
            {['Employee', 'Type', 'Dates', 'Days', 'Your step', ''].map((h) => (
              <th key={h} className="px-4 py-3 text-left font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {requests.map((r) => (
            <tr key={r._id} className="hover:bg-gray-50">
              <td className="px-4 py-3 font-medium text-gray-800">
                {r.user?.name || '—'}
                <span className="block text-xs text-gray-500">{r.user?.Department}</span>
              </td>
              <td className="px-4 py-3 text-gray-700">{r.leaveType}</td>
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                {fmtDate(r.startDate)} – {fmtDate(r.endDate)}
                {r.shortNotice && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                    Short notice
                  </span>
                )}
              </td>
              <td className="px-4 py-3 text-gray-600">{r.daysRequested}</td>
              <td className="px-4 py-3 text-gray-600">{stageLabel(r)}</td>
              <td className="px-4 py-3 whitespace-nowrap space-x-2">
                <button onClick={() => onView(r)} className="text-xs text-blue-600 hover:text-blue-800 font-medium">
                  View form
                </button>
                <button
                  onClick={() => onAct(r, 'approve')}
                  className="text-xs px-2.5 py-1 rounded bg-green-100 text-green-700 hover:bg-green-200 font-medium"
                >
                  Approve
                </button>
                <button
                  onClick={() => onAct(r, 'reject')}
                  className="text-xs px-2.5 py-1 rounded bg-red-100 text-red-700 hover:bg-red-200 font-medium"
                >
                  Reject
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const STATUSES    = ['Pending', 'Approved', 'Rejected', 'Cancelled'];

const LEAVE_INSTRUCTIONS = [
  {
    heading: 'My Balance',
    items: [
      'See your remaining entitlement for each leave type (Annual, Casual, Maternity, Exam, Compassionate and Unpaid).',
      'Your annual leave depends on your staff category (Manager, Assistant Manager, Senior or Junior), set by HR.',
      'Your balance updates automatically after every approved or cancelled request.',
    ],
  },
  {
    heading: 'Request Leave',
    items: [
      'Switch to the "Request Leave" tab. The form follows the paper Leave Application Form (LF 01).',
      'Pick the leave type and dates; the working days and your resumption date are worked out for you.',
      'Choose your supervisor if you have one (a manager, supervisor or admin), and a reliever if you have one. With no supervisor, the form goes straight to your head of department. Give your address while on leave and tick the declaration.',
      'Planned (Annual, Exam) leave should be applied for at least 2 weeks ahead. Shorter notice is allowed but flagged to your approvers.',
      'Your form goes to your supervisor (if you chose one), then your head of department, the Managing Director and finally HR. Days come off your balance when HR confirms.',
    ],
  },
  {
    heading: 'To Approve',
    items: [
      'Forms waiting for your signature appear here — as someone\'s supervisor, head of department, MD or HR.',
      'Open "View form" to see the whole form, then Approve (it moves to the next step) or Reject with a reason (it ends there).',
    ],
  },
  {
    heading: 'My Requests',
    items: [
      'Use the search bar to filter your requests by type, status, or date range, then click "Search".',
      'A request that is still Pending can be cancelled by clicking the Cancel button.',
      'Approved or Rejected requests cannot be modified — contact HR if needed.',
    ],
  },
  {
    heading: 'Leave Allowances (Finance, HR and admins)',
    items: [
      'Leave allowance is paid once a year, with an approved Annual leave.',
      'HR enters the amount due under "Needs amount", which lists approved Annual leave still waiting for one.',
      'Accountants and the Financial Manager see it under "To pay" and click "Mark paid", adding the voucher or transfer reference.',
      'Nobody can enter or pay their own allowance.',
    ],
  },
];

const TABS = ['My Balance', 'Request Leave', 'My Requests', 'To Approve'];
const ALLOWANCES_TAB = 'Leave Allowances';

// Links in leave emails open a tab directly: /admin/leave?tab=approve or ?tab=allowances
const TAB_LINKS = { approve: 'To Approve', allowances: ALLOWANCES_TAB };
const tabFromLink = () => TAB_LINKS[new URLSearchParams(window.location.search).get('tab')] || 'My Balance';

const EMPTY_SEARCH = { leaveType: '', status: '', startDate: '', endDate: '' };

export default function LeavePage() {
  const user = useUser()?.user;
  const tabs = canSeeAllowances(user?.role) ? [...TABS, ALLOWANCES_TAB] : TABS;
  const [activeTab, setActiveTab] = useState(tabFromLink);
  const [showInfo, setShowInfo] = useState(false);

  // An allowances link opened by someone who can't see allowances: show their balance instead
  useEffect(() => {
    if (user && activeTab === ALLOWANCES_TAB && !canSeeAllowances(user.role)) setActiveTab('My Balance');
  }, [user, activeTab]);
  const [balance, setBalance] = useState(null);
  const [requests, setRequests] = useState([]);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [search, setSearch] = useState(EMPTY_SEARCH);
  const [colleagues, setColleagues] = useState([]);
  const [awaiting, setAwaiting] = useState([]);
  const [awaitingLoading, setAwaitingLoading] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [action, setAction] = useState(null); // { request, action: 'approve' | 'reject' }
  const [acting, setActing] = useState(false);

  const loadAwaiting = useCallback(async () => {
    setAwaitingLoading(true);
    try {
      const res = await getAwaitingApproval();
      setAwaiting(res?.data || []);
    } catch {
      // The tab simply stays empty; the badge is a convenience
    } finally {
      setAwaitingLoading(false);
    }
  }, []);

  const loadBalance = useCallback(async () => {
    setBalanceLoading(true);
    try {
      const res = await getMyBalance();
      setBalance(res.data);
    } catch {
      toast.error('Failed to load leave balance');
    } finally {
      setBalanceLoading(false);
    }
  }, []);

  const loadRequests = useCallback(async (params = {}) => {
    setRequestsLoading(true);
    try {
      const res = await getLeaveRequests(params);
      setRequests(res.data || []);
    } catch {
      toast.error('Failed to load requests');
    } finally {
      setRequestsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBalance();
  }, [loadBalance]);

  // On mount too, so the "To Approve" badge shows how many are waiting
  useEffect(() => {
    loadAwaiting();
  }, [loadAwaiting]);

  useEffect(() => {
    if (activeTab === 'My Requests') loadRequests();
    if (activeTab === 'To Approve') loadAwaiting();
    if (activeTab === 'Request Leave' && colleagues.length === 0) {
      getColleagues()
        .then((res) => setColleagues(res?.data || []))
        .catch(() => toast.error('Failed to load the list of colleagues'));
    }
  }, [activeTab, loadRequests, loadAwaiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDecision = async (id, comment) => {
    setActing(true);
    try {
      const res = action.action === 'approve'
        ? await approveLeaveRequest(id, comment)
        : await rejectLeaveRequest(id, comment);
      const updated = res?.data;
      if (action.action === 'reject') toast.success('Request rejected');
      else if (updated?.status === 'Approved') toast.success('Leave approved — the days are now off the balance');
      else toast.success(`Approved — sent on to ${stageLabel(updated) || 'the next approver'}`);
      setAction(null);
      loadAwaiting();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Action failed');
    } finally {
      setActing(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    loadRequests(search);
  };

  const handleReset = () => {
    setSearch(EMPTY_SEARCH);
    loadRequests();
  };

  const handleSubmit = async (data) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await createLeaveRequest(data);
      toast.success('Leave request submitted successfully');
      loadBalance();
      setActiveTab('My Requests');
      return true;
    } catch (err) {
      const body = err?.response?.data;
      if (body?.message) {
        setSubmitError({ message: body.message, detail: body.detail || null });
      } else {
        const fallback = body?.errors?.[0] || 'Failed to submit request';
        setSubmitError({ message: fallback, detail: null });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id) => {
    try {
      await cancelLeaveRequest(id);
      toast.success('Request cancelled');
      loadRequests(search);
      loadBalance();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to cancel request';
      toast.error(msg);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 mt-16">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Leave Management</h1>
          <p className="text-sm text-gray-500 mt-1">View your balance, submit requests, and track their status</p>
        </div>
        <button
          onClick={() => setShowInfo(true)}
          className="flex-shrink-0 w-8 h-8 rounded-full border-2 border-blue-300 text-blue-500 hover:bg-blue-50 hover:border-blue-400 transition flex items-center justify-center text-sm font-bold"
          aria-label="How to use this page"
        >
          i
        </button>
      </div>

      {showInfo && (
        <InfoModal
          title="How to use Leave Management"
          sections={LEAVE_INSTRUCTIONS}
          onClose={() => setShowInfo(false)}
        />
      )}

      <BalanceSummary balance={balance} loading={balanceLoading} />

      <div className="border-b border-gray-200">
        <nav className="flex gap-1">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2.5 text-sm font-medium transition border-b-2 -mb-px ${
                activeTab === tab
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab}
              {tab === 'To Approve' && awaiting.length > 0 && (
                <span
                  className="ml-2 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold"
                  aria-label={`${awaiting.length} waiting for you`}
                >
                  {awaiting.length}
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {viewing && <LeaveFormView request={viewing} onClose={() => setViewing(null)} />}
      {action && (
        <ActionModal
          request={action.request}
          action={action.action}
          loading={acting}
          onConfirm={handleDecision}
          onClose={() => setAction(null)}
        />
      )}

      <div>
        {activeTab === 'My Balance' && (
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <p className="text-sm text-gray-500">
              Your leave balance is shown above. It refreshes automatically after each request.
            </p>
          </div>
        )}

        {activeTab === 'Request Leave' && (
          <div className="max-w-2xl mx-auto">
            <LeaveRequestForm
              onSubmit={handleSubmit}
              loading={submitting}
              serverError={submitError}
              balance={balance}
              colleagues={colleagues}
            />
          </div>
        )}

        {activeTab === 'My Requests' && (
          <div className="space-y-4">
            {/* Search form */}
            <form
              onSubmit={handleSearch}
              className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap gap-3 items-end"
            >
              <div className="flex flex-col gap-1 min-w-[130px]">
                <label className="text-xs text-gray-500 font-medium">Leave Type</label>
                <select
                  value={search.leaveType}
                  onChange={(e) => setSearch((s) => ({ ...s, leaveType: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All types</option>
                  {LEAVE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="flex flex-col gap-1 min-w-[130px]">
                <label className="text-xs text-gray-500 font-medium">Status</label>
                <select
                  value={search.status}
                  onChange={(e) => setSearch((s) => ({ ...s, status: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All statuses</option>
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs text-gray-500 font-medium">From</label>
                <input
                  type="date"
                  value={search.startDate}
                  onChange={(e) => setSearch((s) => ({ ...s, startDate: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs text-gray-500 font-medium">To</label>
                <input
                  type="date"
                  value={search.endDate}
                  onChange={(e) => setSearch((s) => ({ ...s, endDate: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-2 pb-0.5">
                <button
                  type="submit"
                  className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition font-medium"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 transition"
                >
                  Reset
                </button>
              </div>
            </form>

            <MyLeaveRequests
              requests={requests}
              loading={requestsLoading}
              onCancel={handleCancel}
              onView={setViewing}
            />
          </div>
        )}

        {activeTab === 'To Approve' && (
          <ApprovalQueue
            requests={awaiting}
            loading={awaitingLoading}
            onView={setViewing}
            onAct={(request, act) => setAction({ request, action: act })}
          />
        )}

        {activeTab === ALLOWANCES_TAB && canSeeAllowances(user?.role) && (
          <LeaveAllowances
            canPay={canPayAllowance(user?.role)}
            canEnter={canEnterAllowance(user?.role)}
            myId={user?.userId || user?._id}
            onView={setViewing}
          />
        )}
      </div>
    </div>
  );
}
