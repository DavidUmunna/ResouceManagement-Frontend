import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import LeaveAllowances from '../src/pages/Leave/LeaveAllowances';
import AllowanceDueModal from '../src/pages/Leave/AdminLeavePanel/AllowanceDueModal';
import LeaveFormView from '../src/pages/Leave/LeaveFormView';

jest.mock('../src/services/leaveService', () => ({
  getAllowances: jest.fn(),
  markAllowancePaid: jest.fn(),
  setAllowanceDue: jest.fn(),
}));
jest.mock('react-toastify', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

import { getAllowances, markAllowancePaid, setAllowanceDue } from '../src/services/leaveService';
import { toast } from 'react-toastify';

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

const due = (id, name, amount, extra = {}) => ({
  _id: id,
  status: 'Approved',
  leaveType: 'Annual',
  startDate: '2027-03-01T00:00:00.000Z',
  endDate: '2027-03-12T00:00:00.000Z',
  user: { _id: `u-${id}`, name, Department: 'PVT' },
  allowance: { amount, setByName: 'Hauwa HR', setAt: '2027-02-20T09:00:00.000Z', paidAt: null, ...extra },
});

describe('Leave Allowances tab (Finance)', () => {
  it('lists allowances to pay with amounts in naira and the total', async () => {
    getAllowances.mockResolvedValue({ data: [due('r1', 'Bola Ade', 150000), due('r2', 'Chi Obi', 50000.5)] });

    render(<LeaveAllowances canPay myId="me" onView={jest.fn()} />);

    expect(await screen.findByText('Bola Ade')).toBeInTheDocument();
    expect(getAllowances).toHaveBeenCalledWith({ status: 'due', limit: 100 });
    expect(screen.getByText(/150,000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/50,000\.50/)).toBeInTheDocument();
    expect(screen.getByText(/2 allowances/)).toHaveTextContent(/200,000\.50/);
  });

  it('Mark paid records the payment with the reference and reloads the list', async () => {
    getAllowances.mockResolvedValueOnce({ data: [due('r1', 'Bola Ade', 150000)] }).mockResolvedValueOnce({ data: [] });
    markAllowancePaid.mockResolvedValue({ data: {} });

    render(<LeaveAllowances canPay myId="me" onView={jest.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark paid' }));
    const dialog = screen.getByRole('dialog', { name: /record leave allowance payment/i });
    fireEvent.change(within(dialog).getByLabelText(/payment reference/i), { target: { value: '  PV-014 ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    await waitFor(() => expect(markAllowancePaid).toHaveBeenCalledWith('r1', 'PV-014'));
    await waitFor(() => expect(getAllowances).toHaveBeenCalledTimes(2));
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Bola Ade/));
    expect(await screen.findByText(/no leave allowances are waiting/i)).toBeInTheDocument();
  });

  it('shows the server message when the payment is refused', async () => {
    getAllowances.mockResolvedValue({ data: [due('r1', 'Bola Ade', 150000)] });
    markAllowancePaid.mockRejectedValue({ response: { data: { message: 'This leave allowance has already been paid' } } });

    render(<LeaveAllowances canPay myId="me" onView={jest.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark paid' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark as paid' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This leave allowance has already been paid'));
  });

  it("does not offer Mark paid on your own allowance, or to people who can't pay (HR)", async () => {
    const mine = due('r1', 'Me Myself', 1000);
    mine.user._id = 'me';
    getAllowances.mockResolvedValue({ data: [mine, due('r2', 'Bola Ade', 2000)] });

    const { unmount } = render(<LeaveAllowances canPay myId="me" onView={jest.fn()} />);
    await screen.findByText('Me Myself');
    expect(screen.getAllByRole('button', { name: 'Mark paid' })).toHaveLength(1);
    expect(screen.getByText(/your allowance — someone else records it/i)).toBeInTheDocument();
    unmount();

    render(<LeaveAllowances canPay={false} myId="hr" onView={jest.fn()} />);
    await screen.findByText('Bola Ade');
    expect(screen.queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument();
  });

  it('the Paid view shows who paid, when, and the reference', async () => {
    getAllowances.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({
      data: [due('r1', 'Bola Ade', 150000, {
        paidAt: '2027-02-25T10:00:00.000Z', paidByName: 'Ade Accounts', reference: 'PV-014', paidOnBehalf: false,
      })],
    });

    render(<LeaveAllowances canPay myId="me" onView={jest.fn()} />);
    await screen.findByText(/no leave allowances are waiting/i);
    fireEvent.click(screen.getByRole('button', { name: 'Paid' }));

    await waitFor(() => expect(getAllowances).toHaveBeenLastCalledWith({ status: 'paid', limit: 100 }));
    expect(await screen.findByText(/Ade Accounts/)).toBeInTheDocument();
    expect(screen.getByText('Ref: PV-014')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument();
  });
});

describe('Leave Allowances tab (HR: Needs amount)', () => {
  it('HR starts on "Needs amount", enters an amount, and the list reloads', async () => {
    getAllowances.mockResolvedValueOnce({ data: [due('r1', 'Bola Ade', null)] }).mockResolvedValueOnce({ data: [] });
    setAllowanceDue.mockResolvedValue({ data: {} });

    render(<LeaveAllowances canPay={false} canEnter myId="hr" onView={jest.fn()} />);

    expect(await screen.findByText('Bola Ade')).toBeInTheDocument();
    expect(getAllowances).toHaveBeenCalledWith({ status: 'unset', limit: 100 });
    expect(screen.getByText('Not entered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Needs amount' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enter amount' }));
    fireEvent.change(screen.getByLabelText(/^amount \(₦\)/i), { target: { value: '120000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setAllowanceDue).toHaveBeenCalledWith('r1', 120000));
    await waitFor(() => expect(getAllowances).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the dialog open with the server reason when it is refused', async () => {
    getAllowances.mockResolvedValue({ data: [due('r1', 'Bola Ade', null)] });
    setAllowanceDue.mockRejectedValue({
      response: { data: { message: 'Already given', detail: { reason: "This year's leave allowance is already on the 03 Feb 2027 leave." } } },
    });

    render(<LeaveAllowances canPay={false} canEnter myId="hr" onView={jest.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enter amount' }));
    fireEvent.change(screen.getByLabelText(/^amount \(₦\)/i), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already on the 03 Feb 2027 leave/);
    expect(screen.getByRole('dialog', { name: /leave allowance due/i })).toBeInTheDocument();
  });

  it('HR cannot enter their own; Finance never sees the Needs amount view', async () => {
    const mine = due('r1', 'Me Myself', null);
    mine.user._id = 'hr';
    getAllowances.mockResolvedValue({ data: [mine] });

    const { unmount } = render(<LeaveAllowances canPay={false} canEnter myId="hr" onView={jest.fn()} />);
    await screen.findByText('Me Myself');
    expect(screen.queryByRole('button', { name: 'Enter amount' })).not.toBeInTheDocument();
    expect(screen.getByText(/someone else enters it/i)).toBeInTheDocument();
    unmount();

    getAllowances.mockResolvedValue({ data: [] });
    render(<LeaveAllowances canPay myId="acc" onView={jest.fn()} />);
    await waitFor(() => expect(getAllowances).toHaveBeenLastCalledWith({ status: 'due', limit: 100 }));
    expect(screen.queryByRole('button', { name: 'Needs amount' })).not.toBeInTheDocument();
  });
});

describe('HR: leave allowance due dialog', () => {
  const request = due('r1', 'Bola Ade', null);

  it('saves the amount as a number', () => {
    const onSave = jest.fn();
    render(<AllowanceDueModal request={request} onSave={onSave} onClose={jest.fn()} />);

    fireEvent.change(screen.getByLabelText(/^amount \(₦\)/i), { target: { value: '150000.50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith(150000.5);
  });

  it.each([['', /greater than 0/], ['0', /greater than 0/], ['-5', /greater than 0/], ['1.234', /2 decimal places/]])(
    'refuses %p',
    (value, message) => {
      const onSave = jest.fn();
      render(<AllowanceDueModal request={request} onSave={onSave} onClose={jest.fn()} />);

      fireEvent.change(screen.getByLabelText(/^amount \(₦\)/i), { target: { value } });
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(message);
    },
  );

  it('shows the current amount and can clear it; shows a server refusal', () => {
    const onSave = jest.fn();
    render(
      <AllowanceDueModal
        request={due('r1', 'Bola Ade', 90000)}
        onSave={onSave}
        onClose={jest.fn()}
        error="This year's leave allowance is already on the 03 Feb 2027 leave."
      />,
    );

    expect(screen.getByText(/currently .*90,000\.00.*Hauwa HR/i)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/already on the 03 Feb 2027 leave/);
    fireEvent.click(screen.getByRole('button', { name: 'Clear amount' }));
    expect(onSave).toHaveBeenCalledWith(null);
  });
});

describe('printed form: Finance section', () => {
  const form = (extra) => ({
    _id: 'r1',
    createdAt: '2027-02-01T09:00:00.000Z',
    leaveType: 'Annual',
    status: 'Approved',
    startDate: '2027-03-01T00:00:00.000Z',
    endDate: '2027-03-05T00:00:00.000Z',
    daysRequested: 5,
    reason: 'Family trip',
    user: { name: 'Bola Ade' },
    approvals: [],
    ...extra,
  });
  const section = () => screen.getByText(/for finance \/ accounts department only/i).closest('section');

  it('shows the amount due and the payment', () => {
    render(
      <LeaveFormView
        request={form({
          allowance: {
            amount: 150000, setByName: 'Hauwa HR', setAt: '2027-02-20T09:00:00.000Z',
            paidAt: '2027-02-25T10:00:00.000Z', paidByName: 'Ade Accounts', paidOnBehalf: true, reference: 'PV-014',
          },
        })}
        onClose={jest.fn()}
      />,
    );

    expect(within(section()).getByText(/150,000\.00/)).toBeInTheDocument();
    expect(within(section()).getByText(/entered by Hauwa HR/)).toBeInTheDocument();
    expect(within(section()).getByText(/Paid 25 Feb 2027/)).toBeInTheDocument();
    expect(within(section()).getByText(/admin, on behalf/)).toBeInTheDocument();
    expect(within(section()).getByText('Ref: PV-014')).toBeInTheDocument();
  });

  it('says when HR has not entered it yet, and is left off leave that never gets an allowance', () => {
    const { unmount } = render(<LeaveFormView request={form({})} onClose={jest.fn()} />);
    expect(within(section()).getByText('Not entered by HR')).toBeInTheDocument();
    unmount();

    render(<LeaveFormView request={form({ leaveType: 'Casual' })} onClose={jest.fn()} />);
    expect(screen.queryByText(/for finance \/ accounts department only/i)).not.toBeInTheDocument();
  });
});
