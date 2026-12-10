import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import EntitlementEditor from '../src/pages/Leave/AdminLeavePanel/EntitlementEditor';

jest.mock('../src/services/leaveService', () => ({
  getUserBalance:    jest.fn(),
  updateEntitlement: jest.fn(),
  resetEntitlement:  jest.fn(),
  setLeaveCategory:  jest.fn(),
  getPolicy:         jest.fn(),
  updatePolicy:      jest.fn(),
  setCarriedOver:        jest.fn(),
  updateEmployeeDetails: jest.fn(),
}));

jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

import {
  getUserBalance, updateEntitlement, resetEntitlement, setLeaveCategory, getPolicy, updatePolicy,
  setCarriedOver, updateEmployeeDetails,
} from '../src/services/leaveService';
import { toast } from 'react-toastify';

const USERS = {
  data: [
    { _id: 'u1', name: 'Alice Johnson', role: 'human_resources' },
    { _id: 'u2', name: 'Bob Smith',     role: 'procurement_officer', leaveCategory: 'JUNIOR' },
  ],
};

// The HR staff sheet, in working days
const SHEET_POLICY = {
  AnnualByCategory: { MANAGER: 20, ASSISTANT_MANAGER: 20, SENIOR: 15, JUNIOR: 10 },
  Casual: 3, Maternity: 60, Exam: 5, Compassionate: 5, Unpaid: 0,
};

const balance = (category, annual, overrides = {}) => ({
  leaveCategory: category,
  summary: {
    Annual:        { entitlement: annual, taken: 5, balance: annual - 5, override: false },
    Casual:        { entitlement: 3,  taken: 0, balance: 3,  override: false },
    Maternity:     { entitlement: 60, taken: 0, balance: 60, override: false },
    Exam:          { entitlement: 5,  taken: 0, balance: 5,  override: false },
    Compassionate: { entitlement: 5,  taken: 0, balance: 5,  override: false },
    Unpaid:        { entitlement: 0,  taken: 0, balance: 0,  override: false },
    ...overrides,
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  getPolicy.mockResolvedValue({ data: SHEET_POLICY });
  updatePolicy.mockResolvedValue({ data: SHEET_POLICY });
  getUserBalance.mockResolvedValue({ data: balance('SENIOR', 15) });
  updateEntitlement.mockResolvedValue({});
  resetEntitlement.mockResolvedValue({});
});

afterEach(cleanup);

async function selectEmployee(id = 'u1') {
  render(<EntitlementEditor users={USERS} />);
  fireEvent.change(await screen.findByRole('combobox', { name: /select employee/i }), { target: { value: id } });
  return screen.findByRole('combobox', { name: /leave category/i });
}

describe('EntitlementEditor — organisation policy', () => {
  it('shows annual leave per category and the other types once, seeded from the live policy', async () => {
    render(<EntitlementEditor users={USERS} />);

    expect(await screen.findByRole('spinbutton', { name: 'Annual entitlement for Manager' })).toHaveValue(20);
    expect(screen.getByRole('spinbutton', { name: 'Annual entitlement for Assistant Manager' })).toHaveValue(20);
    expect(screen.getByRole('spinbutton', { name: 'Annual entitlement for Senior' })).toHaveValue(15);
    expect(screen.getByRole('spinbutton', { name: 'Annual entitlement for Junior' })).toHaveValue(10);
    expect(screen.getByRole('spinbutton', { name: 'Casual entitlement for everyone' })).toHaveValue(3);
    expect(screen.getByRole('spinbutton', { name: 'Exam entitlement for everyone' })).toHaveValue(5);
    expect(screen.getByRole('spinbutton', { name: 'Compassionate entitlement for everyone' })).toHaveValue(5);
    expect(screen.getByRole('spinbutton', { name: 'Maternity entitlement for everyone' })).toHaveValue(60);
    expect(screen.queryByRole('spinbutton', { name: /emergency/i })).toBeNull();
  });

  it('saves annual-by-category together with the other types', async () => {
    render(<EntitlementEditor users={USERS} />);
    fireEvent.change(await screen.findByRole('spinbutton', { name: 'Annual entitlement for Junior' }), {
      target: { value: '11' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save policy/i }));

    await waitFor(() =>
      expect(updatePolicy).toHaveBeenCalledWith(expect.objectContaining({
        AnnualByCategory: { MANAGER: 20, ASSISTANT_MANAGER: 20, SENIOR: 15, JUNIOR: 11 },
        Casual: 3,
        Maternity: 60,
      }))
    );
    expect(toast.success).toHaveBeenCalled();
  });

  it('"Reset to staff sheet values" restores 20/20/15/10 and the sheet figures', async () => {
    getPolicy.mockResolvedValue({
      data: { ...SHEET_POLICY, AnnualByCategory: { ...SHEET_POLICY.AnnualByCategory, SENIOR: 18 }, Casual: 5 },
    });
    render(<EntitlementEditor users={USERS} />);
    const senior = await screen.findByRole('spinbutton', { name: 'Annual entitlement for Senior' });
    expect(senior).toHaveValue(18);

    fireEvent.click(screen.getByRole('button', { name: /reset to staff sheet values/i }));

    expect(senior).toHaveValue(15);
    expect(screen.getByRole('spinbutton', { name: 'Casual entitlement for everyone' })).toHaveValue(3);
  });

  it('shows an error toast when loading or saving the policy fails', async () => {
    getPolicy.mockRejectedValueOnce(new Error('x'));
    updatePolicy.mockRejectedValueOnce(new Error('x'));
    render(<EntitlementEditor users={USERS} />);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to load current policy'));

    fireEvent.click(screen.getByRole('button', { name: /save policy/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to save policy'));
  });
});

describe('EntitlementEditor — individual employee', () => {
  it('lists employees with their category when set', async () => {
    render(<EntitlementEditor users={USERS} />);
    await screen.findByRole('combobox', { name: /select employee/i });
    expect(screen.getByText('Alice Johnson (human_resources)')).toBeInTheDocument();
    expect(screen.getByText('Bob Smith (procurement_officer) · Junior')).toBeInTheDocument();
    expect(getUserBalance).not.toHaveBeenCalled();
  });

  it("shows the selected employee's category", async () => {
    const category = await selectEmployee();
    expect(getUserBalance).toHaveBeenCalledWith('u1');
    expect(category).toHaveValue('SENIOR');
  });

  it('warns when the employee has no category', async () => {
    getUserBalance.mockResolvedValue({ data: balance(null, 0) });
    const category = await selectEmployee();
    expect(category).toHaveValue('');
    expect(screen.getByText(/can't request annual leave/i)).toBeInTheDocument();
  });

  it('changing the category saves it and shows the new annual entitlement', async () => {
    setLeaveCategory.mockResolvedValue({ data: { balance: balance('JUNIOR', 10) } });
    const category = await selectEmployee();

    fireEvent.change(category, { target: { value: 'JUNIOR' } });

    await waitFor(() => expect(setLeaveCategory).toHaveBeenCalledWith('u1', 'JUNIOR'));
    await waitFor(() => expect(screen.getByRole('spinbutton', { name: 'Annual entitlement' })).toHaveValue(10));
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Junior.*10 days/));
  });

  it('choosing "Not set" clears the category', async () => {
    setLeaveCategory.mockResolvedValue({ data: { balance: balance(null, 0) } });
    const category = await selectEmployee();

    fireEvent.change(category, { target: { value: '' } });

    await waitFor(() => expect(setLeaveCategory).toHaveBeenCalledWith('u1', null));
  });

  it('saves only the entitlements that were changed', async () => {
    await selectEmployee();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Annual entitlement' }), { target: { value: '18' } });

    fireEvent.click(screen.getByRole('button', { name: /save changes \(1\)/i }));

    await waitFor(() => expect(updateEntitlement).toHaveBeenCalledWith('u1', 'Annual', 18));
    expect(updateEntitlement).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('Entitlements saved');
  });

  it('says there is nothing to save when nothing changed', async () => {
    await selectEmployee();
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(updateEntitlement).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('No changes to save');
  });

  it('marks individual adjustments as Custom and can reset them to the category value', async () => {
    getUserBalance.mockResolvedValue({
      data: balance('SENIOR', 15, { Annual: { entitlement: 18, taken: 5, balance: 13, override: true } }),
    });
    await selectEmployee();

    expect(screen.getByText('Custom')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Annual to category value' }));

    await waitFor(() => expect(resetEntitlement).toHaveBeenCalledWith('u1', 'Annual'));
  });

  it('shows an error toast when a save fails', async () => {
    updateEntitlement.mockRejectedValue(new Error('x'));
    await selectEmployee();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Casual entitlement' }), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/failed to save/i)));
  });

  it('shows an error toast when the balance cannot be loaded', async () => {
    getUserBalance.mockRejectedValue(new Error('x'));
    render(<EntitlementEditor users={USERS} />);
    fireEvent.change(await screen.findByRole('combobox', { name: /select employee/i }), { target: { value: 'u1' } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to load balance'));
  });
});

describe('EntitlementEditor — leave form details (LF 01)', () => {
  const withRecord = () => {
    const b = balance('SENIOR', 15, {
      Annual: { entitlement: 15, carriedOver: 2, taken: 5, balance: 12, override: false },
    });
    b.employee = { name: 'Alice Johnson', employeeId: 'HAL-001', position: 'HR Officer', joiningDate: '2020-01-06T00:00:00.000Z' };
    return b;
  };

  beforeEach(() => {
    getUserBalance.mockResolvedValue({ data: withRecord() });
    setCarriedOver.mockResolvedValue({});
    updateEmployeeDetails.mockResolvedValue({});
  });

  it("shows the employee's staff ID, position, joining date and carried-over days", async () => {
    await selectEmployee();
    expect(screen.getByRole('textbox', { name: 'Staff ID' })).toHaveValue('HAL-001');
    expect(screen.getByRole('textbox', { name: 'Position' })).toHaveValue('HR Officer');
    expect(screen.getByLabelText('Date of joining')).toHaveValue('2020-01-06');
    expect(screen.getByRole('spinbutton', { name: /carried over from last year/i })).toHaveValue(2);
  });

  it('saves only the employee details when only they changed', async () => {
    await selectEmployee();
    fireEvent.change(screen.getByRole('textbox', { name: 'Staff ID' }), { target: { value: 'HAL-099' } });
    fireEvent.click(screen.getByRole('button', { name: /save employee record/i }));

    await waitFor(() =>
      expect(updateEmployeeDetails).toHaveBeenCalledWith('u1', {
        employeeId: 'HAL-099', position: 'HR Officer', joiningDate: '2020-01-06',
      })
    );
    expect(setCarriedOver).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Employee record saved');
  });

  it('saves carried-over annual days', async () => {
    await selectEmployee();
    fireEvent.change(screen.getByRole('spinbutton', { name: /carried over from last year/i }), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /save employee record/i }));

    await waitFor(() => expect(setCarriedOver).toHaveBeenCalledWith('u1', 'Annual', 4));
    expect(updateEmployeeDetails).not.toHaveBeenCalled();
  });

  it('refuses a negative or fractional carry-over without calling the server', async () => {
    await selectEmployee();
    const input = screen.getByRole('spinbutton', { name: /carried over from last year/i });
    for (const bad of ['-1', '1.5']) {
      fireEvent.change(input, { target: { value: bad } });
      fireEvent.click(screen.getByRole('button', { name: /save employee record/i }));
    }
    expect(toast.error).toHaveBeenCalledWith('Carried-over days must be a whole number, 0 or more');
    expect(setCarriedOver).not.toHaveBeenCalled();
  });

  it('says there is nothing to save when nothing changed', async () => {
    await selectEmployee();
    fireEvent.click(screen.getByRole('button', { name: /save employee record/i }));
    expect(toast.info).toHaveBeenCalledWith('No changes to save');
    expect(updateEmployeeDetails).not.toHaveBeenCalled();
  });

  it('warns HR when two people would get the same staff ID', async () => {
    // 6a1d7bba657b… and 6b1c7d6e5f7a… both start 6,1,7,6,5 once letters are skipped
    const twins = {
      data: [
        { _id: '6a1d7bba657be11734081ddd', name: 'Ada Obi', role: 'staff' },
        { _id: '6b1c7d6e5f7a000000000000', name: 'Bayo Ade', role: 'staff' },
        { _id: '68306b205302544582c59f35', name: 'Chidi Eze', role: 'staff' },
      ],
    };
    getUserBalance.mockResolvedValue({
      data: { ...withRecord(), employee: { _id: twins.data[0]._id, name: 'Ada Obi', employeeId: '', role: 'staff' } },
    });
    render(<EntitlementEditor users={twins} />);
    fireEvent.change(await screen.findByRole('combobox', { name: /select employee/i }), { target: { value: twins.data[0]._id } });

    const warning = await screen.findByRole('alert');
    expect(warning).toHaveTextContent('Staff ID 61765 is also used by Bayo Ade');
    expect(warning).not.toHaveTextContent('Chidi');

    // Typing a real staff number for this person clears the clash
    fireEvent.change(screen.getByRole('textbox', { name: 'Staff ID' }), { target: { value: 'HAL-001' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("shows the server's validation message when saving fails", async () => {
    updateEmployeeDetails.mockRejectedValue({ response: { data: { errors: ['Date of joining is not a valid date'] } } });
    await selectEmployee();
    fireEvent.change(screen.getByRole('textbox', { name: 'Position' }), { target: { value: 'Lead' } });
    fireEvent.click(screen.getByRole('button', { name: /save employee record/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Date of joining is not a valid date'));
  });
});
