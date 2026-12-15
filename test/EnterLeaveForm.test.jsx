import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import AdminLeavePanel from '../src/pages/Leave/AdminLeavePanel';
import EnterLeaveFormModal, { buildLeaveFormPayload } from '../src/pages/Leave/AdminLeavePanel/EnterLeaveFormModal';

jest.mock('../src/services/leaveService', () => ({
  getLeaveRequests:   jest.fn(),
  createLeaveRequest: jest.fn(),
  getColleagues:      jest.fn(),
}));
jest.mock('../src/services/rbac_service', () => ({
  fetch_RBAC_leave: jest.fn(() => Promise.resolve({ data: { data: { LEAVE_ADMIN_ROLES: ['admin', 'global_admin', 'human_resources'] } } })),
}));
jest.mock('../src/services/userService', () => ({
  get_all_users: jest.fn(),
}));
jest.mock('../src/components/usercontext', () => ({ useUser: jest.fn() }));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock('../src/pages/Leave/AdminLeavePanel/EntitlementEditor', () => () => <div />);

import { getLeaveRequests, createLeaveRequest, getColleagues } from '../src/services/leaveService';
import { get_all_users } from '../src/services/userService';
import { useUser } from '../src/components/usercontext';
import { toast } from 'react-toastify';

const STAFF = [
  { _id: 'u1', name: 'Zainab Bello', hasLogin: false },
  { _id: 'u2', name: 'Ade Okafor', hasLogin: true },
];

// Fill every field the form needs; leaves "Already approved on paper" as it is (ticked)
const fillForm = () => {
  fireEvent.change(screen.getByLabelText('Employee'), { target: { value: 'u1' } });
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-03-02' } });
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-03-06' } });
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Family visit in the village' } });
  fireEvent.change(screen.getByLabelText('Address while on leave'), { target: { value: '12 Market Road, Enugu' } });
  fireEvent.click(screen.getByLabelText(/signed the declaration/i));
};

beforeEach(() => {
  jest.clearAllMocks();
  useUser.mockReturnValue({ user: { role: 'human_resources', userId: 'hr1' } });
  getLeaveRequests.mockResolvedValue({ data: [] });
  get_all_users.mockResolvedValue({ data: STAFF, total: 2 });
  getColleagues.mockResolvedValue({ data: [{ _id: 's1', name: 'Sam Supervisor', canSupervise: true }, { _id: 'u2', name: 'Ade Okafor' }] });
  createLeaveRequest.mockResolvedValue({ data: { _id: 'r9', paperForm: true, overAllowance: false } });
});
afterEach(cleanup);

describe('buildLeaveFormPayload', () => {
  const base = {
    applicantId: 'u1', leaveType: 'Annual', startDate: '2026-03-02', endDate: '2026-03-06',
    reason: '  Family visit  ', leaveAddress: ' Enugu ', supervisor: 's1', declaration: true,
  };

  test('a paper form goes to HR with no supervisor', () => {
    expect(buildLeaveFormPayload({ ...base, paperForm: true })).toEqual({
      applicantId: 'u1', leaveType: 'Annual', startDate: '2026-03-02', endDate: '2026-03-06',
      reason: 'Family visit', leaveAddress: 'Enugu', declaration: true, paperForm: true,
    });
  });

  test('a form that still needs approving keeps the chosen supervisor', () => {
    expect(buildLeaveFormPayload({ ...base, paperForm: false })).toMatchObject({ paperForm: false, supervisor: 's1' });
  });
});

describe('EnterLeaveFormModal', () => {
  test('marks staff without a login and does not submit an incomplete form', () => {
    const onSubmit = jest.fn();
    render(<EnterLeaveFormModal employees={STAFF} onSubmit={onSubmit} onClose={() => {}} />);
    expect(screen.getByRole('option', { name: 'Zainab Bello (no login)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Pick the employee')).toBeInTheDocument();
    expect(screen.getByText('Confirm the employee signed the declaration')).toBeInTheDocument();
  });

  test('shows the supervisor picker only when the form is not already approved on paper', () => {
    render(<EnterLeaveFormModal employees={STAFF} supervisors={[{ _id: 's1', name: 'Sam Supervisor' }]} onSubmit={jest.fn()} onClose={() => {}} />);
    expect(screen.queryByLabelText(/Supervisor \(optional\)/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Already approved on paper/));
    expect(screen.getByLabelText(/Supervisor \(optional\)/)).toBeInTheDocument();
  });

  test('filters the employee list by name', () => {
    render(<EnterLeaveFormModal employees={STAFF} onSubmit={jest.fn()} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Filter employees'), { target: { value: 'ade' } });
    const select = screen.getByLabelText('Employee');
    expect(within(select).queryByText(/Zainab/)).not.toBeInTheDocument();
    expect(within(select).getByText('Ade Okafor')).toBeInTheDocument();
  });
});

describe('Leave administration: Enter leave form', () => {
  const open = async () => {
    render(<AdminLeavePanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enter leave form' }));
    await screen.findByRole('dialog');
  };

  test('files a paper form for a staff member with no login', async () => {
    await open();
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    await waitFor(() => expect(createLeaveRequest).toHaveBeenCalledWith(expect.objectContaining({
      applicantId: 'u1', paperForm: true, declaration: true, leaveType: 'Annual',
    })));
    expect(toast.success).toHaveBeenCalledWith('Paper form saved — waiting for HR approval');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('warns when the paper form is over the balance', async () => {
    createLeaveRequest.mockResolvedValue({ data: { _id: 'r9', paperForm: true, overAllowance: true } });
    await open();
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    await waitFor(() => expect(toast.warn).toHaveBeenCalledWith(expect.stringMatching(/Over allowance/)));
  });

  test('explains a missing leave category in terms of the employee', async () => {
    createLeaveRequest.mockRejectedValue({ response: { data: { message: "Your leave category hasn't been set. Please contact HR before requesting annual leave." } } });
    await open();
    fillForm();
    fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("This employee's leave category isn't set");
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('labels paper forms and over-allowance requests in the list', async () => {
    getLeaveRequests.mockResolvedValue({ data: [{
      _id: 'r1', leaveType: 'Annual', startDate: '2026-03-02', endDate: '2026-03-06', daysRequested: 5,
      reason: 'Family visit', status: 'Pending', stage: 'HR', createdAt: '2026-02-01',
      user: { _id: 'u1', name: 'Zainab Bello' }, paperForm: true, overAllowance: true,
    }] });
    render(<AdminLeavePanel />);
    expect(await screen.findByText('Paper form')).toBeInTheDocument();
    expect(screen.getByText('Over allowance')).toBeInTheDocument();
  });
});
