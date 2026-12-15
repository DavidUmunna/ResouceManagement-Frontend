import React, { useEffect, useState, useCallback } from 'react';
import Pagination from '../../../components/Pagination';
import { Eye, Check, X, Wallet, Ban, Trash2, BadgeCheck } from 'lucide-react';
import IconAction, { IconStatus } from '../../../components/IconAction';
import { toast } from 'react-toastify';
import { useUser } from '../../../components/usercontext';
import { get_all_users } from '../../../services/userService';
import {
  getLeaveRequests,
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
  deleteLeaveRequest,
  exportLeaveRequests,
  setAllowanceDue,
  createLeaveRequest,
  getColleagues,
} from '../../../services/leaveService';
import ActionModal from './ActionModal';
import EnterLeaveFormModal from './EnterLeaveFormModal';
import AllowanceDueModal from './AllowanceDueModal';
import EntitlementEditor from './EntitlementEditor';
import InfoModal from '../../../components/InfoModal';
import { DeleteConfirmationModal } from '../../../components/DeleteConfirmationModal';
import { fetch_RBAC_leave } from '../../../services/rbac_service';
import { LEAVE_TYPES, stageLabel, ALLOWANCE_LEAVE_TYPE, fmtNaira, LEAVE_ADMIN_ROLES } from '../../../constants/leave';
import LeaveFormView from '../LeaveFormView';

const STATUSES    = ['Pending', 'Approved', 'Rejected', 'Cancelled'];


const ADMIN_INSTRUCTIONS = [
  {
    heading: 'All Requests',
    items: [
      'Use the search bar to filter by employee name, leave type, status, or date range, then click "Search".',
      'Each request follows form LF 01: Supervisor → Head of Department → Managing Director → HR. The "Step" column shows whose signature it is waiting for.',
      'Those approvers sign from their own "To Approve" tab on the Leave page. When a department has no head of department set, its managers sign that step instead. Admins can sign any step on their behalf (recorded as "on behalf") — for example when a department has neither a head nor a manager. HR signs the HR step here or from "To Approve".',
      'HR can see every request, export them and manage entitlements. Cancelling approved leave and deleting records are for admins only.',
      'Approve moves the request to the next step; only the HR step takes the days off the balance. Reject (with a reason) ends the request at any step.',
      'Click "View form" to see or print the whole form with every signature.',
      '"Enter leave form" files leave for someone else — staff with no app login, or a paper form. Tick "Already approved on paper" when the Supervisor, HOD and MD have signed it: it goes straight to the HR step and the days come off when HR approves. A paper form over the person\'s balance is still accepted and marked "Over allowance".',
      'Approved requests can be cancelled by clicking the "Cancel" button on that row.',
      'Leave allowance: on an approved Annual leave, click "Allowance" to enter the amount due. It is paid once a year per employee; Finance records the payment under "Leave Allowances" on the Leave page. You can change or clear it until it is paid.',
    ],
  },
  {
    heading: 'Entitlements',
    items: [
      'Annual leave depends on the staff category: Manager and Assistant Manager 20 working days, Senior 15, Junior 10. Casual (3), Exam (5), Compassionate (5) and Maternity (60) are the same for everyone. Change these under "Organisation Leave Policy" and click "Save Policy".',
      'Select an employee to set their leave category. Without one they cannot request annual leave.',
      'To adjust one employee, edit the value and click "Save Changes". It is marked "Custom" and stays until you click "Reset".',
    ],
  },
];

const STATUS_STYLES = {
  Pending:   'bg-yellow-100 text-yellow-700',
  Approved:  'bg-green-100 text-green-700',
  Rejected:  'bg-red-100 text-red-700',
  Cancelled: 'bg-gray-100 text-gray-500',
};

const TABS = ['All Requests', 'Entitlements'];

const EMPTY_SEARCH = { employee: '', leaveType: '', status: '', startDate: '', endDate: '' };

function fmt(d) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function AdminLeavePanel() {
  const { user } = useUser();
  const [activeTab, setActiveTab] = useState('All Requests');
  const [requests, setRequests] = useState([]);
  const [loadingReqs, setLoadingReqs] = useState(false);
  const [search, setSearch] = useState(EMPTY_SEARCH);
  const [modal, setModal] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [page, setPage]   = useState(1);
  const [meta, setMeta]   = useState({ total: 0, totalPages: 1, limit: 15 });
  const [users, setUsers] = useState([]);
  const [showInfo, setShowInfo] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [allowanceTarget, setAllowanceTarget] = useState(null);
  const [allowanceBusy, setAllowanceBusy] = useState(false);
  const [allowanceError, setAllowanceError] = useState(null);
  const [adminRoles, setAdminRoles] = useState(null);
  const [entering, setEntering] = useState(null); // { employees, supervisors } while the form is open
  const [enterBusy, setEnterBusy] = useState(false);
  const [enterError, setEnterError] = useState(null);

  // RBAC is the source of truth for who may administer leave
  useEffect(() => {
    const loadRoles = async () => {
      const res = await fetch_RBAC_leave();
      setAdminRoles(res?.data?.data?.LEAVE_ADMIN_ROLES || []);
    };
    loadRoles();
  }, []);

  // Nobody approves their own leave (the server refuses it too), so hide the buttons on it
  const myId = user?.userId || user?._id;
  const isOwnRequest = (r) => Boolean(myId) && String(r.user?._id || r.user) === String(myId);

  // HR uses this panel too, but only admins sign other people's steps (on their behalf),
  // cancel approved leave or delete records. HR signs only the HR step. The server enforces this.
  const isFullAdmin = LEAVE_ADMIN_ROLES.includes(user?.role);
  const canSign = (r) => isFullAdmin || !r.stage || r.stage === 'HR';

  // HR: "Leave Allowance Due" (null clears it)
  const saveAllowance = async (amount) => {
    setAllowanceBusy(true);
    setAllowanceError(null);
    try {
      await setAllowanceDue(allowanceTarget._id, amount);
      toast.success(amount === null ? 'Leave allowance cleared' : `Leave allowance of ${fmtNaira(amount)} sent to Finance`);
      setAllowanceTarget(null);
      loadRequests({ ...search, page, limit: meta.limit });
    } catch (err) {
      const body = err?.response?.data;
      setAllowanceError(body?.detail?.reason || body?.message || body?.errors?.[0] || 'Failed to save the leave allowance');
    } finally {
      setAllowanceBusy(false);
    }
  };

  const rolesLoaded = Array.isArray(adminRoles);
  const isAdmin = rolesLoaded && adminRoles.includes(user?.role);

  const loadRequests = useCallback(async (params = {}) => {
    setLoadingReqs(true);
    try {
      const res = await getLeaveRequests(params);
      setRequests(res.data || []);
      if (res.total !== undefined) {
        setMeta({ total: res.total, totalPages: res.totalPages || 1, limit: res.limit || 20 });
      }
    } catch {
      toast.error('Failed to load leave requests');
    } finally {
      setLoadingReqs(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    loadRequests({ ...search, page, limit: meta.limit });
  }, [isAdmin, page]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeTab !== 'Entitlements') return;
    // Load every user, not just the first page of 20
    get_all_users()
      .then(setUsers)
      .catch(() => toast.error('Failed to load users'));
  }, [activeTab]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadRequests({ ...search, page: 1, limit: meta.limit });
  };

  const handleReset = () => {
    setSearch(EMPTY_SEARCH);
    setPage(1);
    loadRequests({ page: 1, limit: meta.limit });
  };

  const handleConfirm = async (id, comment) => {
    setActionLoading(true);
    try {
      if (modal.action === 'approve') {
        const res = await approveLeaveRequest(id, comment);
        const updated = res?.data;
        toast.success(
          !updated || updated.status === 'Approved'
            ? 'Request approved'
            : `Approved — sent on to ${stageLabel(updated) || 'the next approver'}`
        );
      } else {
        await rejectLeaveRequest(id, comment);
        toast.success('Request rejected');
      }
      setModal(null);
      loadRequests({ ...search, page, limit: meta.limit });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  // "Enter leave form": everyone (no-login staff included) can be the employee
  const openEnterForm = async () => {
    setEnterError(null);
    try {
      const [all, colleagues] = await Promise.all([
        get_all_users(),
        getColleagues().catch(() => null),
      ]);
      const supervisors = (colleagues?.data || []).filter((p) => p.canSupervise);
      setEntering({ employees: all?.data || [], supervisors });
    } catch {
      toast.error('Failed to load staff');
    }
  };

  const submitEnterForm = async (payload) => {
    setEnterBusy(true);
    setEnterError(null);
    try {
      const res = await createLeaveRequest(payload);
      const saved = res?.data;
      if (saved?.overAllowance) toast.warn('Leave form saved — it is more than their balance and is marked "Over allowance"');
      else toast.success(payload.paperForm ? 'Paper form saved — waiting for HR approval' : 'Leave form saved');
      setEntering(null);
      loadRequests({ ...search, page, limit: meta.limit });
    } catch (err) {
      const body = err?.response?.data;
      const msg = body?.message || body?.errors?.[0] || 'Failed to save the leave form';
      // The server words this for the employee themselves
      setEnterError(/leave category/i.test(msg)
        ? "This employee's leave category isn't set. Set it under Entitlements, then save the form again."
        : msg);
    } finally {
      setEnterBusy(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportLeaveRequests(search);
    } catch {
      toast.error('Failed to export leave data');
    } finally {
      setExporting(false);
    }
  };

  const handleCancel = async (id) => {
    try {
      await cancelLeaveRequest(id);
      toast.success('Leave cancelled');
      loadRequests({ ...search, page, limit: meta.limit });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to cancel leave');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteLeaveRequest(id);
      toast.success('Leave request permanently deleted');
      setDeleteTarget(null);
      loadRequests({ ...search, page, limit: meta.limit });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete request');
    }
  };

  if (!rolesLoaded) {
    return (
      <div className="p-6 flex justify-center items-center min-h-[40vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="p-6 text-center text-gray-500 text-sm">
        You do not have permission to view this page.
      </div>
    );
  }

  const counts = {
    total:     requests.length,
    Pending:   requests.filter((r) => r.status === 'Pending').length,
    Approved:  requests.filter((r) => r.status === 'Approved').length,
    Rejected:  requests.filter((r) => r.status === 'Rejected').length,
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 mt-16">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Leave Administration</h1>
          <p className="text-sm text-gray-500 mt-1">Review, approve, and manage employee leave</p>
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
          title="How to use Leave Administration"
          sections={ADMIN_INSTRUCTIONS}
          onClose={() => setShowInfo(false)}
        />
      )}

      {/* Summary chips */}
      <div className="flex flex-wrap gap-3">
        {[
          { label: 'Total',    value: counts.total,    color: 'bg-gray-100 text-gray-700' },
          { label: 'Pending',  value: counts.Pending,  color: 'bg-yellow-100 text-yellow-700' },
          { label: 'Approved', value: counts.Approved, color: 'bg-green-100 text-green-700' },
          { label: 'Rejected', value: counts.Rejected, color: 'bg-red-100 text-red-700' },
        ].map(({ label, value, color }) => (
          <div key={label} className={`px-4 py-2 rounded-full text-sm font-semibold ${color}`}>
            {label}: {value}
          </div>
        ))}
      </div>

      <div className="border-b border-gray-200">
        <nav className="flex gap-1">
          {TABS.map((tab) => (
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
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'All Requests' && (
        <div className="space-y-4">
          {/* Search form */}
          <form
            onSubmit={handleSearch}
            className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap gap-3 items-end"
          >
            <div className="flex flex-col gap-1 flex-1 min-w-[160px]">
              <label className="text-xs text-gray-500 font-medium">Employee name</label>
              <input
                type="text"
                placeholder="Search by name…"
                aria-label="Employee name"
                value={search.employee}
                onChange={(e) => setSearch((s) => ({ ...s, employee: e.target.value }))}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-col gap-1 min-w-[130px]">
              <label className="text-xs text-gray-500 font-medium">Leave Type</label>
              <select
                aria-label="Leave type"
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
                aria-label="Status"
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
                aria-label="From date"
                value={search.startDate}
                onChange={(e) => setSearch((s) => ({ ...s, startDate: e.target.value }))}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-gray-500 font-medium">To</label>
              <input
                type="date"
                aria-label="To date"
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
              <button
                type="button"
                onClick={openEnterForm}
                className="px-4 py-2 text-sm rounded-lg border border-blue-600 text-blue-600 hover:bg-blue-50 transition font-medium"
              >
                Enter leave form
              </button>
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting || loadingReqs}
                className="px-4 py-2 text-sm rounded-lg bg-green-600 text-white hover:bg-green-700 transition font-medium disabled:opacity-50 flex items-center gap-2"
              >
                {exporting ? (
                  <>
                    <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Exporting…
                  </>
                ) : 'Export Excel'}
              </button>
            </div>
          </form>

          {loadingReqs ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => <div key={i} className="h-14 rounded-lg bg-gray-100 animate-pulse" />)}
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-sm">No requests found.</div>
          ) : (
            <div className="space-y-2">
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500 tracking-wide">
                    <tr>
                      {['Employee', 'Type', 'Start', 'End', 'Days', 'Reason', 'Status', 'Step', 'Submitted', 'Actions'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {requests.map((r) => (
                      <tr key={r._id} className="hover:bg-gray-50 transition">
                        <td className="px-4 py-3 font-medium text-gray-800 whitespace-nowrap">
                          {r.user?.name || r.user?.username || '—'}
                          {r.paperForm && (
                            <span className="block text-xs font-normal text-blue-700">Paper form</span>
                          )}
                          {r.overAllowance && (
                            <span className="block text-xs font-semibold text-red-700">Over allowance</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-700">{r.leaveType}</td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmt(r.startDate)}</td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmt(r.endDate)}</td>
                        <td className="px-4 py-3 text-gray-600">{r.daysRequested}</td>
                        <td className="px-4 py-3 text-gray-500 max-w-xs truncate">{r.reason}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[r.status] || ''}`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap text-xs">
                          {stageLabel(r) || '—'}
                          {r.shortNotice && r.status === 'Pending' && (
                            <span className="block text-amber-700 font-semibold">Short notice</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{fmt(r.createdAt)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <IconAction label="View form" icon={Eye} onClick={() => setViewing(r)} />

                            {r.status === 'Pending' && !isOwnRequest(r) && canSign(r) && (
                              <>
                                <IconAction label="Approve" icon={Check} tone="approve" onClick={() => setModal({ request: r, action: 'approve' })} />
                                <IconAction label="Reject" icon={X} tone="reject" onClick={() => setModal({ request: r, action: 'reject' })} />
                              </>
                            )}

                            {r.status === 'Approved' && r.leaveType === ALLOWANCE_LEAVE_TYPE && !isOwnRequest(r) && (
                              r.allowance?.paidAt ? (
                                <IconStatus label="Allowance paid" icon={BadgeCheck} />
                              ) : (
                                <IconAction
                                  label={r.allowance?.amount != null ? `Allowance ${fmtNaira(r.allowance.amount)}` : 'Allowance'}
                                  icon={Wallet}
                                  tone="money"
                                  onClick={() => { setAllowanceError(null); setAllowanceTarget(r); }}
                                >
                                  {r.allowance?.amount != null && <span>{fmtNaira(r.allowance.amount)}</span>}
                                </IconAction>
                              )
                            )}

                            {r.status === 'Approved' && isFullAdmin && (
                              <IconAction label="Cancel" icon={Ban} tone="muted" onClick={() => handleCancel(r._id)} />
                            )}
                            {isFullAdmin && (
                              <IconAction label="Delete" icon={Trash2} tone="danger" onClick={() => setDeleteTarget(r)} />
                            )}
                          </div>

                          {r.status === 'Pending' && isOwnRequest(r) && (
                            <span className="block mt-1 text-xs text-gray-400 italic">
                              Your request — someone else must approve it
                            </span>
                          )}
                          {r.status === 'Pending' && !isOwnRequest(r) && !canSign(r) && (
                            <span className="block mt-1 text-xs text-gray-400 italic">
                              Waiting for {stageLabel(r) || 'an earlier step'}
                            </span>
                          )}
                          {r.status !== 'Pending' && r.status !== 'Approved' && r.adminComment && (
                            <span className="block mt-1 text-xs text-gray-400 italic">{r.adminComment}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                totalPages={meta.totalPages}
                total={meta.total}
                limit={meta.limit}
                onPage={(p) => setPage(p)}
              />
            </div>
          )}
        </div>
      )}

      {activeTab === 'Entitlements' && (
        <EntitlementEditor users={users} />
      )}

      {modal && (
        <ActionModal
          request={modal.request}
          action={modal.action}
          onConfirm={handleConfirm}
          onClose={() => setModal(null)}
          loading={actionLoading}
        />
      )}

      {entering && (
        <EnterLeaveFormModal
          employees={entering.employees}
          supervisors={entering.supervisors}
          busy={enterBusy}
          serverError={enterError}
          onSubmit={submitEnterForm}
          onClose={() => setEntering(null)}
        />
      )}

      {viewing && <LeaveFormView request={viewing} onClose={() => setViewing(null)} />}
      {allowanceTarget && (
        <AllowanceDueModal
          request={allowanceTarget}
          busy={allowanceBusy}
          error={allowanceError}
          onSave={saveAllowance}
          onClose={() => setAllowanceTarget(null)}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmationModal
          isOpen={!!deleteTarget}
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
          orderId={deleteTarget._id}
        />
      )}
    </div>
  );
}
