import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import AdminLeavePanel from '../src/pages/Leave/AdminLeavePanel';

jest.mock('../src/services/leaveService', () => ({
  getLeaveRequests:    jest.fn(),
  approveLeaveRequest: jest.fn(),
  rejectLeaveRequest:  jest.fn(),
  cancelLeaveRequest:  jest.fn(),
  setAllowanceDue:     jest.fn(),
}));

// The panel asks the server which roles administer leave; answer as the backend does
jest.mock('../src/services/rbac_service', () => ({
  fetch_RBAC_leave: jest.fn(() => Promise.resolve({ data: { data: { LEAVE_ADMIN_ROLES: ['admin', 'global_admin', 'human_resources'] } } })),
}));
jest.mock('../src/services/userService', () => ({
  get_all_users: jest.fn(() => Promise.resolve({ data: [] })),
}));

jest.mock('../src/components/usercontext', () => ({
  useUser: jest.fn(),
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

// Stub EntitlementEditor so the panel tests don't depend on its internals
jest.mock('../src/pages/Leave/AdminLeavePanel/EntitlementEditor', () => () => (
  <div data-testid="entitlement-editor">EntitlementEditor</div>
));

import { getLeaveRequests, approveLeaveRequest, rejectLeaveRequest, cancelLeaveRequest, setAllowanceDue } from '../src/services/leaveService';
import { useUser } from '../src/components/usercontext';
import { toast } from 'react-toastify';
import axios from 'axios';

const ADMIN_USER  = { role: 'admin',        name: 'Admin User'   };
const GADMIN_USER = { role: 'global_admin', name: 'Global Admin' };
const STAFF_USER  = { role: 'staff',        name: 'Staff User'   };

const REQUESTS = [
  {
    _id: 'r1',
    leaveType: 'Annual',
    startDate: '2026-07-01T00:00:00.000Z',
    endDate:   '2026-07-05T00:00:00.000Z',
    daysRequested: 5,
    reason: 'Summer holiday',
    status: 'Pending',
    adminComment: '',
    createdAt: '2026-06-01T00:00:00.000Z',
    user: { name: 'Alice Johnson' },
  },
  {
    _id: 'r2',
    leaveType: 'Sick',
    startDate: '2026-06-10T00:00:00.000Z',
    endDate:   '2026-06-11T00:00:00.000Z',
    daysRequested: 2,
    reason: 'Medical appointment',
    status: 'Approved',
    adminComment: 'Approved.',
    createdAt: '2026-05-20T00:00:00.000Z',
    user: { name: 'Bob Smith' },
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  getLeaveRequests.mockResolvedValue({ data: REQUESTS });
  approveLeaveRequest.mockResolvedValue({ data: { ...REQUESTS[0], status: 'Approved' } });
  rejectLeaveRequest.mockResolvedValue({ data: { ...REQUESTS[0], status: 'Rejected' } });
  cancelLeaveRequest.mockResolvedValue({ data: {} });
  axios.get.mockResolvedValue({ data: { users: [] } });
});

afterEach(cleanup);

describe('AdminLeavePanel', () => {
  it('shows access denied for non-admin users', async () => {
    useUser.mockReturnValue({ user: STAFF_USER });
    render(<AdminLeavePanel />);
    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument();
    expect(getLeaveRequests).not.toHaveBeenCalled();
  });

  it('renders the page heading for admin', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    expect(await screen.findByText(/leave administration/i)).toBeInTheDocument();
  });

  it('loads requests on mount for admin', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => expect(getLeaveRequests).toHaveBeenCalledTimes(1));
  });

  it('loads requests on mount for global_admin', async () => {
    useUser.mockReturnValue({ user: GADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => expect(getLeaveRequests).toHaveBeenCalledTimes(1));
  });

  it('renders summary chips with correct counts', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => expect(screen.getByText(/total: 2/i)).toBeInTheDocument());
    expect(screen.getByText(/pending: 1/i)).toBeInTheDocument();
    expect(screen.getByText(/approved: 1/i)).toBeInTheDocument();
    expect(screen.getByText(/rejected: 0/i)).toBeInTheDocument();
  });

  it('renders all request rows in the table', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => expect(screen.getByText('Alice Johnson')).toBeInTheDocument());
    expect(screen.getByText('Bob Smith')).toBeInTheDocument();
  });

  it('sends status param to backend when Search is clicked', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => screen.getByText('Alice Johnson'));

    // Queue filtered response for the search call
    getLeaveRequests.mockResolvedValueOnce({ data: [REQUESTS[0]] });
    fireEvent.change(screen.getByRole('combobox', { name: /status/i }), { target: { value: 'Pending' } });
    fireEvent.click(screen.getByRole('button', { name: /^search$/i }));

    await waitFor(() => expect(getLeaveRequests).toHaveBeenCalledTimes(2));
    expect(getLeaveRequests).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'Pending' })
    );
    await waitFor(() => expect(screen.queryByText('Bob Smith')).not.toBeInTheDocument());
    expect(screen.getByText('Alice Johnson')).toBeInTheDocument();
  });

  it('opens the approve modal when Approve is clicked', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => screen.getByRole('button', { name: /^approve$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^approve$/i }));
    expect(screen.getByText('Approve Request')).toBeInTheDocument();
  });

  it('opens the reject modal when Reject is clicked', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => screen.getByRole('button', { name: /^reject$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^reject$/i }));
    expect(screen.getByText('Reject Request')).toBeInTheDocument();
  });

  it('approves a request, shows toast, and reloads the list', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    // Click table-row Approve button to open modal
    await waitFor(() => screen.getByRole('button', { name: /^approve$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^approve$/i }));
    // Wait for modal, then confirm — now 2 "Approve" buttons exist; pick the modal one (last)
    await waitFor(() => screen.getByText('Approve Request'));
    const btns = screen.getAllByRole('button', { name: /^approve$/i });
    fireEvent.click(btns[btns.length - 1]);
    await waitFor(() => expect(approveLeaveRequest).toHaveBeenCalledWith('r1', ''));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Request approved'));
    await waitFor(() => expect(getLeaveRequests).toHaveBeenCalledTimes(2));
  });

  it('rejects a request with a comment and shows toast', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => screen.getByRole('button', { name: /^reject$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^reject$/i }));
    await waitFor(() => screen.getByText('Reject Request'));
    const modal = screen.getByText('Reject Request').closest('[class*="rounded"]');
    fireEvent.change(within(modal).getByRole('textbox'), { target: { value: 'Not enough coverage' } });
    // Two "Reject" buttons now — table row + modal; pick the modal one (last)
    const btns = screen.getAllByRole('button', { name: /^reject$/i });
    fireEvent.click(btns[btns.length - 1]);
    await waitFor(() =>
      expect(rejectLeaveRequest).toHaveBeenCalledWith('r1', 'Not enough coverage')
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Request rejected'));
  });

  it('shows error toast when approve action fails', async () => {
    approveLeaveRequest.mockRejectedValue({ response: { data: { message: 'Already approved' } } });
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    await waitFor(() => screen.getByRole('button', { name: /^approve$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^approve$/i }));
    await waitFor(() => screen.getByText('Approve Request'));
    const btns = screen.getAllByRole('button', { name: /^approve$/i });
    fireEvent.click(btns[btns.length - 1]);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Already approved'));
  });

  it('switches to Entitlements tab and renders EntitlementEditor', async () => {
    useUser.mockReturnValue({ user: ADMIN_USER });
    render(<AdminLeavePanel />);
    fireEvent.click(await screen.findByRole('button', { name: /entitlements/i }));
    expect(screen.getByTestId('entitlement-editor')).toBeInTheDocument();
  });
});

// HR/admin: "Leave Allowance Due" on approved Annual leave (Finance section of LF 01)
describe('AdminLeavePanel — leave allowance button', () => {
  const annual = (id, name, extra = {}) => ({
    _id: id,
    leaveType: 'Annual',
    startDate: '2027-03-01T00:00:00.000Z',
    endDate: '2027-03-05T00:00:00.000Z',
    daysRequested: 5,
    reason: 'Family trip',
    status: 'Approved',
    adminComment: '',
    createdAt: '2027-02-01T00:00:00.000Z',
    user: { _id: `u-${id}`, name },
    ...extra,
  });
  const ME = { ...ADMIN_USER, userId: 'me' };
  const rowOf = async (name) => (await screen.findByText(name)).closest('tr');

  it('appears only on approved Annual leave, and not on your own', async () => {
    getLeaveRequests.mockResolvedValue({
      data: [
        annual('a1', 'Approved Annual'),
        annual('a2', 'Pending Annual', { status: 'Pending', stage: 'HR' }),
        annual('a3', 'Approved Casual', { leaveType: 'Casual' }),
        annual('a4', 'My Own Annual', { user: { _id: 'me', name: 'My Own Annual' } }),
      ],
    });
    useUser.mockReturnValue({ user: ME });
    render(<AdminLeavePanel />);

    expect(within(await rowOf('Approved Annual')).getByRole('button', { name: 'Allowance' })).toBeInTheDocument();
    for (const name of ['Pending Annual', 'Approved Casual', 'My Own Annual']) {
      expect(within(await rowOf(name)).queryByRole('button', { name: /allowance/i })).not.toBeInTheDocument();
    }
  });

  it('shows the amount once entered, and "Allowance paid" (no button) once Finance has paid', async () => {
    getLeaveRequests.mockResolvedValue({
      data: [
        annual('a1', 'Entered', { allowance: { amount: 150000, paidAt: null } }),
        annual('a2', 'Paid Already', { allowance: { amount: 90000, paidAt: '2027-02-25T00:00:00.000Z' } }),
      ],
    });
    useUser.mockReturnValue({ user: ME });
    render(<AdminLeavePanel />);

    expect(within(await rowOf('Entered')).getByRole('button', { name: /allowance .*150,000\.00/i })).toBeInTheDocument();
    const paid = await rowOf('Paid Already');
    expect(within(paid).getByText('Allowance paid')).toBeInTheDocument();
    expect(within(paid).queryByRole('button', { name: /allowance/i })).not.toBeInTheDocument();
  });

  it('entering an amount saves it, says so, and reloads the list', async () => {
    getLeaveRequests.mockResolvedValue({ data: [annual('a1', 'Bola Ade')] });
    setAllowanceDue.mockResolvedValue({ data: {} });
    useUser.mockReturnValue({ user: ME });
    render(<AdminLeavePanel />);

    fireEvent.click(within(await rowOf('Bola Ade')).getByRole('button', { name: 'Allowance' }));
    const dialog = screen.getByRole('dialog', { name: /leave allowance due/i });
    fireEvent.change(within(dialog).getByLabelText(/amount/i), { target: { value: '150000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setAllowanceDue).toHaveBeenCalledWith('a1', 150000));
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/150,000\.00.*Finance/));
    await waitFor(() => expect(getLeaveRequests).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog', { name: /leave allowance due/i })).not.toBeInTheDocument();
  });

  it("keeps the dialog open with the server's reason when it is refused", async () => {
    getLeaveRequests.mockResolvedValue({ data: [annual('a1', 'Bola Ade')] });
    setAllowanceDue.mockRejectedValue({
      response: { data: { message: 'Already given', detail: { reason: "This year's leave allowance is already on the 03 Feb 2027 leave." } } },
    });
    useUser.mockReturnValue({ user: ME });
    render(<AdminLeavePanel />);

    fireEvent.click(within(await rowOf('Bola Ade')).getByRole('button', { name: 'Allowance' }));
    fireEvent.change(screen.getByLabelText(/amount/i), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already on the 03 Feb 2027 leave/);
    expect(screen.getByRole('dialog', { name: /leave allowance due/i })).toBeInTheDocument();
    expect(getLeaveRequests).toHaveBeenCalledTimes(1);
  });

  it('can clear an amount that has not been paid', async () => {
    getLeaveRequests.mockResolvedValue({ data: [annual('a1', 'Bola Ade', { allowance: { amount: 2000, paidAt: null } })] });
    setAllowanceDue.mockResolvedValue({ data: {} });
    useUser.mockReturnValue({ user: ME });
    render(<AdminLeavePanel />);

    fireEvent.click(within(await rowOf('Bola Ade')).getByRole('button', { name: /allowance/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear amount' }));

    await waitFor(() => expect(setAllowanceDue).toHaveBeenCalledWith('a1', null));
    expect(toast.success).toHaveBeenCalledWith('Leave allowance cleared');
  });
});

describe('AdminLeavePanel — HR', () => {
  const HR = { role: 'human_resources', name: 'HR Officer', userId: 'hr1' };
  const req = (id, name, extra) => ({
    _id: id, leaveType: 'Casual', daysRequested: 1, reason: 'Family matters',
    startDate: '2027-03-01T00:00:00.000Z', endDate: '2027-03-01T00:00:00.000Z',
    createdAt: '2027-02-01T00:00:00.000Z', adminComment: '', user: { _id: `u-${id}`, name }, ...extra,
  });
  const rowOf = async (name) => (await screen.findByText(name)).closest('tr');

  it('can open the panel and load every request', async () => {
    getLeaveRequests.mockResolvedValue({ data: [] });
    useUser.mockReturnValue({ user: HR });
    render(<AdminLeavePanel />);
    expect(await screen.findByText(/leave administration/i)).toBeInTheDocument();
    await waitFor(() => expect(getLeaveRequests).toHaveBeenCalled());
  });

  it('signs only the HR step; earlier steps say who they are waiting for', async () => {
    getLeaveRequests.mockResolvedValue({
      data: [
        req('p1', 'At HR', { status: 'Pending', stage: 'HR' }),
        req('p2', 'At Supervisor', { status: 'Pending', stage: 'SUPERVISOR' }),
        req('p3', 'Old Request', { status: 'Pending', stage: null }), // from before the chain: HR's
      ],
    });
    useUser.mockReturnValue({ user: HR });
    render(<AdminLeavePanel />);

    expect(within(await rowOf('At HR')).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(within(await rowOf('Old Request')).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    const early = await rowOf('At Supervisor');
    expect(within(early).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(within(early).queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
    expect(within(early).getByText(/waiting for supervisor/i)).toBeInTheDocument();
  });

  it('has no Cancel or Delete (admins only), but does get the Allowance button', async () => {
    getLeaveRequests.mockResolvedValue({ data: [req('a1', 'Approved Annual', { status: 'Approved', leaveType: 'Annual' })] });
    useUser.mockReturnValue({ user: HR });
    render(<AdminLeavePanel />);

    const row = await rowOf('Approved Annual');
    expect(within(row).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Allowance' })).toBeInTheDocument();
  });

  it('admins still get every button at every step', async () => {
    getLeaveRequests.mockResolvedValue({
      data: [
        req('p2', 'At Supervisor', { status: 'Pending', stage: 'SUPERVISOR' }),
        req('a1', 'Approved One', { status: 'Approved' }),
      ],
    });
    useUser.mockReturnValue({ user: { ...ADMIN_USER, userId: 'adm' } });
    render(<AdminLeavePanel />);

    expect(within(await rowOf('At Supervisor')).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    const approved = await rowOf('Approved One');
    expect(within(approved).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(approved).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });
});
