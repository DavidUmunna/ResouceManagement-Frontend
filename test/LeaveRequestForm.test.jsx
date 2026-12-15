import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import LeaveRequestForm from '../src/pages/Leave/LeaveRequestForm';

const LEAVE_TYPES = ['Annual', 'Casual', 'Maternity', 'Exam', 'Compassionate', 'Unpaid'];
// Monday to Friday, far enough ahead not to be short notice
const FUTURE_START = '2027-09-06';
const FUTURE_END   = '2027-09-10';

const COLLEAGUES = [
  { _id: 'sup1', name: 'Bayo Sup', position: 'Lead', canSupervise: true },
  { _id: 'rel1', name: 'Chioma Rel', Department: 'PVT', canSupervise: false },
];

const BALANCE = {
  leaveCategory: 'SENIOR',
  employee: {
    name: 'Ada Obi',
    Department: 'PVT',
    employeeId: 'HAL-007',
    position: 'Analyst',
    joiningDate: '2021-03-01T00:00:00.000Z',
  },
  summary: {
    Annual: { entitlement: 15, carriedOver: 2, taken: 4, balance: 13 },
    Sick:   { entitlement: 10, carriedOver: 0, taken: 0, balance: 10 },
    Unpaid: { entitlement: 0,  carriedOver: 0, taken: 0, balance: 0 },
  },
};

// 'YYYY-MM-DD' for a weekday `n` days from today (local time)
function weekdayInDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const renderForm = (props = {}) =>
  render(<LeaveRequestForm onSubmit={jest.fn()} loading={false} colleagues={COLLEAGUES} {...props} />);

function fillValid({ type = 'Casual', start = FUTURE_START, end = FUTURE_END, supervisor = 'sup1' } = {}) {
  fireEvent.change(screen.getByLabelText(/leave type/i), { target: { value: type } });
  fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: start } });
  fireEvent.change(screen.getByLabelText(/end date/i),   { target: { value: end } });
  fireEvent.change(screen.getByLabelText(/reason/i),     { target: { value: 'Medical appointment and recovery' } });
  if (supervisor) fireEvent.change(screen.getByLabelText(/^supervisor/i), { target: { value: supervisor } });
  fireEvent.change(screen.getByLabelText(/address while on leave/i), { target: { value: '1 Main Rd, Lagos' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /condition of employment/i }));
}

afterEach(cleanup);

describe('LeaveRequestForm (LF 01)', () => {
  it('renders the LF 01 fields and the submit button', () => {
    renderForm();
    expect(screen.getByText(/leave application form/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/leave type/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/start date/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/end date/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/reason/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^supervisor/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/reliever/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/address while on leave/i)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /halden condition of employment/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit request/i })).toBeInTheDocument();
  });

  it('populates the leave type dropdown with every type', () => {
    renderForm();
    const options = Array.from(screen.getByLabelText(/leave type/i).options).map((o) => o.value);
    expect(options).toEqual(LEAVE_TYPES);
    // 'Emergency' was renamed to 'Casual'; 'Paternity' and 'Sick' aren't on the HR sheet.
    // None of them can be requested.
    expect(options).not.toContain('Emergency');
    expect(options).not.toContain('Paternity');
    expect(options).not.toContain('Sick');
  });

  it('offers only managers, supervisors and admins as supervisor, and anyone as reliever', () => {
    renderForm();
    const names = (label) => Array.from(screen.getByLabelText(label).options).map((o) => o.textContent);
    expect(names(/^supervisor/i)).toEqual(['— no supervisor —', 'Bayo Sup — Lead']);
    expect(names(/reliever/i)).toEqual(['— no reliever —', 'Bayo Sup — Lead', 'Chioma Rel — PVT']);
    expect(screen.getByText(/leave blank to send it straight to your head of department/i)).toBeInTheDocument();
  });

  it('has an empty supervisor list when nobody can supervise (e.g. an older server)', () => {
    renderForm({ colleagues: COLLEAGUES.map(({ canSupervise, ...p }) => p) });
    expect(screen.getByLabelText(/^supervisor/i).options).toHaveLength(1);
  });

  it('shows the employee details and the figures for the chosen leave type', () => {
    renderForm({ balance: BALANCE });
    expect(screen.getByText('HAL-007')).toBeInTheDocument();
    expect(screen.getByText('Analyst')).toBeInTheDocument();
    expect(screen.getByText('Senior')).toBeInTheDocument();
    expect(screen.getByText('01 Mar 2021')).toBeInTheDocument();
    // Annual: 15 entitlement + 2 carried over - 4 taken
    expect(screen.getByText('15 day(s)')).toBeInTheDocument();
    expect(screen.getByText('2 day(s)')).toBeInTheDocument();
    expect(screen.getByText('4 day(s)')).toBeInTheDocument();
    expect(screen.getByText('13 day(s)')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/leave type/i), { target: { value: 'Unpaid' } });
    expect(screen.getByText('Not limited')).toBeInTheDocument();
  });

  it('until HR fills them in, shows the user ID, role and account date as staff ID, position and joining date', () => {
    renderForm({
      balance: {
        ...BALANCE,
        employee: {
          _id: '64b0c0ffee00000000000007',
          name: 'Ada Obi',
          Department: 'PVT',
          employeeId: '',
          position: '',
          joiningDate: null,
          role: 'PVT_manager',
          createdAt: '2022-05-16T08:00:00.000Z',
        },
      },
    });
    // First 5 digits of the user ID, letters skipped: 64b0c0ffee… -> 64000
    expect(screen.getByText('64000')).toBeInTheDocument();
    expect(screen.getByText('PVT manager')).toBeInTheDocument();
    expect(screen.getByText('16 May 2022')).toBeInTheDocument();
  });

  it("HR's own staff ID, position and joining date win over the defaults", () => {
    renderForm({
      balance: { ...BALANCE, employee: { ...BALANCE.employee, _id: 'abc', role: 'staff', createdAt: '2024-01-01' } },
    });
    expect(screen.getByText('HAL-007')).toBeInTheDocument();
    expect(screen.queryByText('abc')).not.toBeInTheDocument();
    expect(screen.getByText('Analyst')).toBeInTheDocument();
    expect(screen.getByText('01 Mar 2021')).toBeInTheDocument();
  });

  it('works out the working days required and the resumption date', () => {
    renderForm();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: FUTURE_START } });
    fireEvent.change(screen.getByLabelText(/end date/i),   { target: { value: FUTURE_END } });
    expect(screen.getByText('5')).toBeInTheDocument();
    // Leave ends Friday 10 Sep 2027; back at work Monday 13 Sep
    // (ICU writes September as "Sep" or "Sept" depending on the Node version)
    expect(screen.getByText(/^13 Sept? 2027$/)).toBeInTheDocument();

    // Friday to Monday is 2 working days
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: '2027-09-10' } });
    fireEvent.change(screen.getByLabelText(/end date/i),   { target: { value: '2027-09-13' } });
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText(/^14 Sept? 2027$/)).toBeInTheDocument();
  });

  it('warns, without blocking, when annual leave is applied for less than 2 weeks ahead', async () => {
    const onSubmit = jest.fn().mockResolvedValue(true);
    renderForm({ onSubmit });
    const soon = weekdayInDays(3);
    fillValid({ type: 'Annual', start: soon, end: soon });

    expect(screen.getByRole('status')).toHaveTextContent(/at least 2 weeks/i);
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('does not warn about notice for casual leave or for annual leave far ahead', () => {
    renderForm();
    const soon = weekdayInDays(3);
    fireEvent.change(screen.getByLabelText(/leave type/i), { target: { value: 'Casual' } });
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: soon } });
    fireEvent.change(screen.getByLabelText(/end date/i),   { target: { value: soon } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/leave type/i), { target: { value: 'Annual' } });
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: FUTURE_START } });
    fireEvent.change(screen.getByLabelText(/end date/i),   { target: { value: FUTURE_END } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('requires an address and the declaration, but not a supervisor', async () => {
    const onSubmit = jest.fn();
    renderForm({ onSubmit });
    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'Medical appointment and recovery' } });
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() => expect(screen.getByText(/where you can be reached/i)).toBeInTheDocument());
    expect(screen.queryByText(/choose your supervisor/i)).not.toBeInTheDocument();
    expect(screen.getByText(/confirm the declaration/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses the same person as supervisor and reliever', async () => {
    const onSubmit = jest.fn();
    renderForm({ onSubmit });
    fillValid();
    fireEvent.change(screen.getByLabelText(/reliever/i), { target: { value: 'sup1' } });
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() => expect(screen.getByText(/someone other than your supervisor/i)).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses dates that are only a weekend', async () => {
    renderForm();
    fillValid({ start: '2027-09-11', end: '2027-09-12' });
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(screen.getByText(/fall on a weekend/i)).toBeInTheDocument());
  });

  it('shows validation error when reason is too short', async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'too short' } });
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() =>
      expect(screen.getByText(/at least 10 characters/i)).toBeInTheDocument()
    );
  });

  it('moves the end date to the start date picked, so the end picker starts there', () => {
    renderForm();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: '2027-09-13' } });
    expect(screen.getByLabelText(/end date/i)).toHaveValue('2027-09-13');
    expect(screen.getByLabelText(/end date/i)).toHaveAttribute('min', '2027-09-13');
  });

  it('shows validation error when end date is before start date', async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: FUTURE_END } });
    fireEvent.change(screen.getByLabelText(/end date/i),   { target: { value: FUTURE_START } });
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() =>
      expect(screen.getByText(/end date must be on or after/i)).toBeInTheDocument()
    );
  });

  it('clears the reason error when the field is changed', async () => {
    renderForm();
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(screen.getByText(/at least 10 characters/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'Enough characters now' } });
    expect(screen.queryByText(/at least 10 characters/i)).not.toBeInTheDocument();
  });

  it('calls onSubmit with the LF 01 payload on a valid form', async () => {
    const onSubmit = jest.fn().mockResolvedValue();
    renderForm({ onSubmit });
    fillValid();
    fireEvent.change(screen.getByLabelText(/reliever/i), { target: { value: 'rel1' } });
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        leaveType: 'Casual',
        startDate: FUTURE_START,
        endDate:   FUTURE_END,
        reason:    'Medical appointment and recovery',
        supervisor: 'sup1',
        reliever: 'rel1',
        leaveAddress: '1 Main Rd, Lagos',
        declaration: true,
      })
    );
  });

  it('submits without a supervisor (the form goes to the head of department)', async () => {
    const onSubmit = jest.fn().mockResolvedValue();
    renderForm({ onSubmit });
    fillValid({ supervisor: null });
    fireEvent.change(screen.getByLabelText(/reliever/i), { target: { value: 'rel1' } });
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('supervisor');
    expect(onSubmit.mock.calls[0][0].reliever).toBe('rel1');
  });

  it('switches the hint once a supervisor is chosen', () => {
    renderForm();
    fireEvent.change(screen.getByLabelText(/^supervisor/i), { target: { value: 'sup1' } });
    expect(screen.getByText(/they approve first/i)).toBeInTheDocument();
  });

  it('leaves the reliever out when none is chosen', async () => {
    const onSubmit = jest.fn().mockResolvedValue();
    renderForm({ onSubmit });
    fillValid();
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('reliever');
  });

  it('clears the form after a successful submit', async () => {
    const onSubmit = jest.fn().mockResolvedValue(true);
    renderForm({ onSubmit });
    fillValid();
    fireEvent.submit(document.querySelector('form'));

    await waitFor(() => expect(screen.getByLabelText(/reason/i)).toHaveValue(''));
    expect(screen.getByLabelText(/^supervisor/i)).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: /condition of employment/i })).not.toBeChecked();
  });

  it('does not call onSubmit when form is invalid', async () => {
    const onSubmit = jest.fn();
    renderForm({ onSubmit });
    fireEvent.submit(document.querySelector('form'));
    await waitFor(() => expect(onSubmit).not.toHaveBeenCalled());
  });

  it('shows submitting text and disables the button when loading', () => {
    renderForm({ loading: true });
    expect(screen.getByText(/submitting/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submitting/i })).toBeDisabled();
  });

  it('disables the inputs when loading', () => {
    renderForm({ loading: true });
    expect(screen.getByLabelText(/leave type/i)).toBeDisabled();
    expect(screen.getByLabelText(/^supervisor/i)).toBeDisabled();
  });

  describe('serverError prop', () => {
    it('renders nothing when serverError is null', () => {
      renderForm({ serverError: null });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows the error message', () => {
      renderForm({
        serverError: { message: 'Insufficient leave balance for the requested period', detail: null },
      });
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/insufficient leave balance/i)).toBeInTheDocument();
    });

    it('shows detail reason when provided', () => {
      renderForm({
        serverError: {
          message: 'Insufficient leave balance for the requested period',
          detail: {
            reason: 'You have 18 day(s) already taken. Requesting 5 more would exceed your 21-day Annual entitlement.',
            remaining: 3,
            policy: { Annual: 21 },
          },
        },
      });
      expect(screen.getByText(/18 day\(s\) already taken/i)).toBeInTheDocument();
      expect(screen.getByText(/remaining balance/i)).toBeInTheDocument();
      expect(screen.getByText(/3 day\(s\)/i)).toBeInTheDocument();
      expect(screen.getByText(/policy limit/i)).toBeInTheDocument();
      expect(screen.getByText(/annual — 21 days/i)).toBeInTheDocument();
    });

    it('shows detail for policy exceeded error without remaining field', () => {
      renderForm({
        serverError: {
          message: 'Requested days exceed your entitlement for this leave type',
          detail: {
            reason: 'A single Annual leave request cannot exceed 21 working days.',
            requested: 25,
            policy: { Annual: 21 },
          },
        },
      });
      expect(screen.getByText(/cannot exceed 21 working days/i)).toBeInTheDocument();
      expect(screen.queryByText(/remaining balance/i)).not.toBeInTheDocument();
      expect(screen.getByText(/annual — 21 days/i)).toBeInTheDocument();
    });
  });
});
