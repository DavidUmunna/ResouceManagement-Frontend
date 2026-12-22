import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import LeavePage from '../src/pages/Leave';

jest.mock('../src/services/leaveService', () => ({
  getMyBalance:        jest.fn(),
  getLeaveRequests:    jest.fn(),
  createLeaveRequest:  jest.fn(),
  cancelLeaveRequest:  jest.fn(),
  getColleagues:       jest.fn(),
  getAwaitingApproval: jest.fn(),
  approveLeaveRequest: jest.fn(),
  rejectLeaveRequest:  jest.fn(),
}));

// No user by default (as before); tests that need a role set it
jest.mock('../src/components/usercontext', () => ({ useUser: jest.fn(() => undefined) }));
jest.mock('../src/pages/Leave/LeaveAllowances', () => () => <div>Allowances list</div>);

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

import {
  getMyBalance,
  getLeaveRequests,
  createLeaveRequest,
  cancelLeaveRequest,
  getColleagues,
  getAwaitingApproval,
  approveLeaveRequest,
  rejectLeaveRequest,
} from '../src/services/leaveService';
import { toast } from 'react-toastify';
import { useUser } from '../src/components/usercontext';

const MOCK_BALANCE = {
  leaveCategory: 'SENIOR',
  employee: { name: 'Ada Obi', Department: 'PVT', employeeId: 'HAL-007', position: 'Analyst', joiningDate: null },
  summary: {
    Annual:    { entitlement: 15, carriedOver: 2, taken: 1, balance: 16 },
    Sick:      { entitlement: 10, carriedOver: 0, taken: 0, balance: 10 },
    Unpaid:    { entitlement: 0,  carriedOver: 0, taken: 0, balance: 0  },
  },
};

const MOCK_REQUESTS = [
  {
    _id: 'r1',
    leaveType: 'Annual',
    startDate: '2027-03-01T00:00:00.000Z',
    endDate:   '2027-03-05T00:00:00.000Z',
    daysRequested: 5,
    status: 'Pending',
    stage: 'HOD',
    adminComment: '',
    reason: 'Family trip abroad',
    user: { name: 'Ada Obi', Department: 'PVT' },
    supervisor: { _id: 'sup1', name: 'Bayo Sup' },
    approvals: [{ stage: 'SUPERVISOR', decision: 'Approved', byName: 'Bayo Sup', at: '2027-02-01T00:00:00.000Z' }],
  },
];

const AWAITING = [
  {
    _id: 'w1',
    leaveType: 'Exam',
    startDate: '2027-04-05T00:00:00.000Z',
    endDate:   '2027-04-06T00:00:00.000Z',
    daysRequested: 2,
    status: 'Pending',
    stage: 'SUPERVISOR',
    shortNotice: true,
    reason: 'Professional exam sitting',
    user: { name: 'Chidi Eze', Department: 'PVT' },
    approvals: [],
  },
];

const COLLEAGUES = [
  { _id: 'sup1', name: 'Bayo Sup', position: 'Lead', canSupervise: true },
  { _id: 'rel1', name: 'Chioma Rel', Department: 'PVT' },
];

beforeEach(() => {
  jest.clearAllMocks();
  getMyBalance.mockResolvedValue({ data: MOCK_BALANCE });
  getLeaveRequests.mockResolvedValue({ data: MOCK_REQUESTS });
  createLeaveRequest.mockResolvedValue({ data: { _id: 'new-1' } });
  cancelLeaveRequest.mockResolvedValue({ data: {} });
  getColleagues.mockResolvedValue({ data: COLLEAGUES });
  getAwaitingApproval.mockResolvedValue({ data: [] });
  approveLeaveRequest.mockResolvedValue({ data: { ...AWAITING[0], stage: 'HOD' } });
  rejectLeaveRequest.mockResolvedValue({ data: { ...AWAITING[0], status: 'Rejected', stage: null } });
});

afterEach(cleanup);

async function openForm() {
  render(<LeavePage />);
  fireEvent.click(screen.getByRole('button', { name: /request leave/i }));
  await waitFor(() => expect(screen.getAllByRole('option', { name: /bayo sup/i }).length).toBeGreaterThan(0));
}

function fillForm() {
  fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: '2027-03-01' } });
  fireEvent.change(screen.getByLabelText(/end date/i),   { target: { value: '2027-03-05' } });
  fireEvent.change(screen.getByLabelText(/reason/i),     { target: { value: 'Summer family vacation time' } });
  fireEvent.change(screen.getByLabelText(/^supervisor/i), { target: { value: 'sup1' } });
  fireEvent.change(screen.getByLabelText(/address while on leave/i), { target: { value: '1 Main Rd, Lagos' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /condition of employment/i }));
  fireEvent.submit(document.querySelector('form'));
}

describe('LeavePage', () => {
  it('renders the page heading', () => {
    render(<LeavePage />);
    expect(screen.getByText(/leave management/i)).toBeInTheDocument();
  });

  it('calls getMyBalance on mount', async () => {
    render(<LeavePage />);
    await waitFor(() => expect(getMyBalance).toHaveBeenCalledTimes(1));
  });

  it('renders balance cards after data loads', async () => {
    render(<LeavePage />);
    await waitFor(() => expect(screen.getByText('Annual')).toBeInTheDocument());
    expect(screen.getByText('16')).toBeInTheDocument();
  });

  it('renders all four tabs', () => {
    render(<LeavePage />);
    expect(screen.getByRole('button', { name: /my balance/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /request leave/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /my requests/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /to approve/i })).toBeInTheDocument();
  });

  it('shows the LF 01 form with employee details and colleagues when "Request Leave" is clicked', async () => {
    await openForm();
    expect(screen.getByText(/leave application form/i)).toBeInTheDocument();
    expect(screen.getByText('HAL-007')).toBeInTheDocument();
    expect(getColleagues).toHaveBeenCalledTimes(1);
  });

  it('loads requests when "My Requests" tab is clicked', async () => {
    render(<LeavePage />);
    fireEvent.click(screen.getByRole('button', { name: /my requests/i }));
    await waitFor(() => expect(getLeaveRequests).toHaveBeenCalledTimes(1));
  });

  it('shows request rows with the step they are waiting for', async () => {
    render(<LeavePage />);
    fireEvent.click(screen.getByRole('button', { name: /my requests/i }));
    await waitFor(() => expect(screen.getByText('Pending')).toBeInTheDocument());
    expect(screen.getByText('Head of Department')).toBeInTheDocument();
  });

  it('opens the filled-in form from My Requests', async () => {
    render(<LeavePage />);
    fireEvent.click(screen.getByRole('button', { name: /my requests/i }));
    fireEvent.click(await screen.findByRole('button', { name: /view form/i }));

    const dialog = screen.getByRole('dialog', { name: /leave application form/i });
    expect(within(dialog).getByText(/waiting for: head of department/i)).toBeInTheDocument();
    expect(within(dialog).getAllByText(/bayo sup/i).length).toBeGreaterThan(0);

    fireEvent.click(within(dialog).getByRole('button', { name: /close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows error toast when getMyBalance fails', async () => {
    getMyBalance.mockRejectedValue(new Error('Network error'));
    render(<LeavePage />);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Failed to load leave balance')
    );
  });

  it('submits the form with the LF 01 fields, shows toast, and reloads balance', async () => {
    await openForm();
    fillForm();

    await waitFor(() => expect(createLeaveRequest).toHaveBeenCalledTimes(1));
    expect(createLeaveRequest).toHaveBeenCalledWith(
      expect.objectContaining({ supervisor: 'sup1', leaveAddress: '1 Main Rd, Lagos', declaration: true })
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Leave request submitted successfully')
    );
    await waitFor(() => expect(getMyBalance).toHaveBeenCalledTimes(2));
  });

  it('shows the server error when submit fails', async () => {
    createLeaveRequest.mockRejectedValue({
      response: { data: { message: 'Insufficient balance' } },
    });
    await openForm();
    fillForm();

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Insufficient balance')
    );
  });

  it('calls cancelLeaveRequest and shows success toast', async () => {
    render(<LeavePage />);
    fireEvent.click(screen.getByRole('button', { name: /my requests/i }));
    await waitFor(() => screen.getByRole('button', { name: /cancel/i }));
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(cancelLeaveRequest).toHaveBeenCalledWith('r1'));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Request cancelled')
    );
  });

  describe('To Approve tab', () => {
    beforeEach(() => {
      getAwaitingApproval.mockResolvedValue({ data: AWAITING });
    });

    it('shows how many forms are waiting on the tab', async () => {
      render(<LeavePage />);
      expect(await screen.findByLabelText('1 waiting for you')).toBeInTheDocument();
    });

    it('lists waiting forms with the approver step and a short-notice flag', async () => {
      render(<LeavePage />);
      fireEvent.click(screen.getByRole('button', { name: /to approve/i }));

      expect(await screen.findByText('Chidi Eze')).toBeInTheDocument();
      expect(screen.getByText('Supervisor')).toBeInTheDocument();
      expect(screen.getByText(/short notice/i)).toBeInTheDocument();
    });

    it('approving sends it on and says who is next', async () => {
      render(<LeavePage />);
      fireEvent.click(screen.getByRole('button', { name: /to approve/i }));
      fireEvent.click(await screen.findByRole('button', { name: /^approve$/i }));

      const modal = screen.getByRole('dialog', { name: /approve request/i });
      expect(within(modal).getByText('Step: Supervisor')).toBeInTheDocument();
      expect(within(modal).getByText(/short notice/i)).toBeInTheDocument();
      expect(within(modal).getByText(/goes to the next approver/i)).toBeInTheDocument();
      fireEvent.click(within(modal).getByRole('button', { name: /^approve$/i }));

      await waitFor(() => expect(approveLeaveRequest).toHaveBeenCalledWith('w1', ''));
      expect(toast.success).toHaveBeenCalledWith('Approved — sent on to Head of Department');
      await waitFor(() => expect(getAwaitingApproval).toHaveBeenCalledTimes(3)); // mount, tab, after approving
    });

    it('rejecting needs a reason', async () => {
      render(<LeavePage />);
      fireEvent.click(screen.getByRole('button', { name: /to approve/i }));
      fireEvent.click(await screen.findByRole('button', { name: /^reject$/i }));

      const confirm = () =>
        within(screen.getByRole('dialog', { name: /reject request/i })).getByRole('button', { name: /^reject$/i });
      expect(confirm()).toBeDisabled();
      fireEvent.change(screen.getByPlaceholderText(/reason for rejection/i), { target: { value: 'Clashes with audit' } });
      fireEvent.click(confirm());

      await waitFor(() => expect(rejectLeaveRequest).toHaveBeenCalledWith('w1', 'Clashes with audit'));
      expect(toast.success).toHaveBeenCalledWith('Request rejected');
    });

    it('shows a friendly empty state when nothing is waiting', async () => {
      getAwaitingApproval.mockResolvedValue({ data: [] });
      render(<LeavePage />);
      fireEvent.click(screen.getByRole('button', { name: /to approve/i }));
      expect(await screen.findByText(/nothing is waiting for your approval/i)).toBeInTheDocument();
    });
  });
});

describe('Leave Allowances tab', () => {
  beforeEach(() => {
    getMyBalance.mockResolvedValue({ data: MOCK_BALANCE });
    getAwaitingApproval.mockResolvedValue({ data: [] });
  });

  it.each(['Accountant', 'Financial_manager', 'human_resources', 'admin', 'global_admin', 'Director'])(
    'is shown to %s',
    async (role) => {
      useUser.mockReturnValue({ user: { userId: 'u1', role } });
      render(<LeavePage />);
      fireEvent.click(await screen.findByRole('button', { name: 'Leave Allowances' }));
      expect(await screen.findByText('Allowances list')).toBeInTheDocument();
    },
  );

  it.each(['staff', 'procurement_officer'])('is hidden from %s', async (role) => {
    useUser.mockReturnValue({ user: { userId: 'u1', role } });
    render(<LeavePage />);
    await screen.findByRole('button', { name: 'My Balance' });
    expect(screen.queryByRole('button', { name: 'Leave Allowances' })).not.toBeInTheDocument();
  });
});

// The links in leave emails: /admin/leave?tab=approve (next approver) and ?tab=allowances (Finance)
describe('links from leave emails', () => {
  const openAt = (search) => window.history.replaceState({}, '', `/admin/leave${search}`);
  afterEach(() => window.history.replaceState({}, '', '/'));

  it('?tab=approve opens the To Approve tab', async () => {
    getAwaitingApproval.mockResolvedValue({ data: AWAITING });
    openAt('?tab=approve');
    render(<LeavePage />);
    expect(await screen.findByText('Chidi Eze')).toBeInTheDocument();
  });

  it('?tab=allowances opens Leave Allowances for Finance', async () => {
    useUser.mockReturnValue({ user: { userId: 'u1', role: 'Accountant' } });
    openAt('?tab=allowances');
    render(<LeavePage />);
    expect(await screen.findByText('Allowances list')).toBeInTheDocument();
  });

  it('?tab=allowances shows the balance to someone who cannot see allowances', async () => {
    useUser.mockReturnValue({ user: { userId: 'u1', role: 'staff' } });
    openAt('?tab=allowances');
    render(<LeavePage />);
    expect(await screen.findByText('16')).toBeInTheDocument(); // the Annual balance card
    expect(screen.queryByText('Allowances list')).not.toBeInTheDocument();
  });
});
