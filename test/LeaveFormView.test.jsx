import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import LeaveFormView from '../src/pages/Leave/LeaveFormView';

afterEach(cleanup);

const BASE = {
  _id: 'r1',
  createdAt: '2027-02-01T09:00:00.000Z',
  leaveType: 'Annual',
  startDate: '2027-03-01T00:00:00.000Z',
  endDate: '2027-03-05T00:00:00.000Z',
  daysRequested: 5,
  reason: 'Family trip abroad',
  leaveAddress: '1 Main Rd, Lagos',
  declaredAt: '2027-02-01T09:00:00.000Z',
  snapshot: { entitlement: 15, carriedOver: 2, taken: 3, pending: 0 },
  user: { name: 'Ada Obi', employeeId: 'HAL-007', Department: 'PVT', position: 'Analyst' },
  supervisor: { name: 'Bayo Sup' },
  reliever: { name: 'Chioma Rel' },
};

const signature = (stage, decision, extra = {}) => ({
  stage, decision, byName: '', at: '2027-02-02T00:00:00.000Z', ...extra,
});

const stepText = (label) => screen.getByText(new RegExp(`^${label}`)).closest('li');

describe('LeaveFormView', () => {
  it('names who each remaining step is waiting for, and who signed the finished ones', () => {
    const request = {
      ...BASE,
      status: 'Pending',
      stage: 'HOD',
      approvals: [signature('SUPERVISOR', 'Approved', { byName: 'Bayo Sup' })],
      approvers: { SUPERVISOR: ['Bayo Sup'], HOD: ['Jane Head'], MD: ['The MD'], HR: ['Ada HR'] },
    };
    render(<LeaveFormView request={request} onClose={jest.fn()} />);

    expect(screen.getByText(/waiting for: head of department \(jane head\)/i)).toBeInTheDocument();
    expect(within(stepText('Head of Department \\(Jane Head\\)')).getByText(/waiting for decision/i)).toBeInTheDocument();
    expect(screen.getByText('Managing Director (The MD)')).toBeInTheDocument();
    expect(screen.getByText('Human Resources (Ada HR)')).toBeInTheDocument();
    expect(within(stepText('Supervisor \\(Bayo Sup\\)')).getByText(/by Bayo Sup/)).toBeInTheDocument();
  });

  it('does not list approvers once the request is decided', () => {
    const request = {
      ...BASE,
      status: 'Approved',
      stage: null,
      approvals: [signature('SUPERVISOR', 'Approved', { byName: 'Bayo Sup' })],
      approvers: null,
    };
    render(<LeaveFormView request={request} onClose={jest.fn()} />);

    expect(screen.queryByText(/waiting for:/i)).not.toBeInTheDocument();
    expect(screen.getByText('Head of Department')).toBeInTheDocument();
  });

  it('shows the employee, leave details and declaration as on form LF 01', () => {
    render(<LeaveFormView request={{ ...BASE, status: 'Pending', stage: 'SUPERVISOR', approvals: [] }} onClose={jest.fn()} />);

    expect(screen.getByRole('dialog', { name: /leave application form/i })).toBeInTheDocument();
    expect(screen.getByText('HAL-007')).toBeInTheDocument();
    expect(screen.getByText('15 day(s)')).toBeInTheDocument(); // entitlement
    expect(screen.getByText('2 day(s)')).toBeInTheDocument();  // carried over
    expect(screen.getByText('5 working day(s)')).toBeInTheDocument();
    expect(screen.getByText(/^08 Mar 2027$/)).toBeInTheDocument(); // Monday after Friday 5 Mar
    expect(screen.getByText('Chioma Rel')).toBeInTheDocument();
    expect(screen.getByText('1 Main Rd, Lagos')).toBeInTheDocument();
    expect(screen.getByText(/halden condition of employment/i)).toBeInTheDocument();
  });

  it('shows each signature, skipped steps, admin-on-behalf, and the step still waiting', () => {
    const request = {
      ...BASE,
      status: 'Pending',
      stage: 'HR',
      approvals: [
        signature('SUPERVISOR', 'Approved', { byName: 'Bayo Sup', comment: 'Fine by me' }),
        signature('HOD', 'Skipped'),
        signature('MD', 'Approved', { byName: 'Admin', onBehalf: true }),
      ],
    };
    render(<LeaveFormView request={request} onClose={jest.fn()} />);

    expect(screen.getByText(/waiting for: human resources/i)).toBeInTheDocument();
    expect(within(stepText('Supervisor')).getByText(/by Bayo Sup/)).toBeInTheDocument();
    expect(within(stepText('Supervisor')).getByText(/fine by me/i)).toBeInTheDocument();
    expect(within(stepText('Head of Department')).getByText('Skipped')).toBeInTheDocument();
    expect(within(stepText('Managing Director')).getByText(/on behalf/i)).toBeInTheDocument();
    expect(within(stepText('Human Resources')).getByText(/waiting for decision/i)).toBeInTheDocument();
  });

  it('shows the disapproval and its reason', () => {
    const request = {
      ...BASE,
      status: 'Rejected',
      stage: null,
      approvals: [
        signature('SUPERVISOR', 'Approved', { byName: 'Bayo Sup' }),
        signature('HOD', 'Disapproved', { byName: 'Head', comment: 'Audit week' }),
      ],
    };
    render(<LeaveFormView request={request} onClose={jest.fn()} />);

    expect(within(stepText('Head of Department')).getByText('Disapproved')).toBeInTheDocument();
    expect(screen.getByText(/audit week/i)).toBeInTheDocument();
    expect(screen.queryByText(/waiting for/i)).not.toBeInTheDocument();
  });

  it("shows HR's confirmed balance and resumption date once approved", () => {
    const request = {
      ...BASE,
      status: 'Approved',
      stage: null,
      approvals: [signature('HR', 'Approved', { byName: 'HR Officer' })],
      hrConfirmation: { confirmedBalance: 9, resumptionDate: '2027-03-08T00:00:00.000Z' },
    };
    render(<LeaveFormView request={request} onClose={jest.fn()} />);

    const hr = screen.getByText(/for human resources department only/i).closest('section');
    expect(within(hr).getByText('9 day(s)')).toBeInTheDocument();
    expect(within(hr).getByText(/^08 Mar 2027$/)).toBeInTheDocument();
  });

  it('flags short notice', () => {
    render(<LeaveFormView request={{ ...BASE, status: 'Pending', stage: 'SUPERVISOR', shortNotice: true }} onClose={jest.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent(/less than 2 weeks/i);
  });

  it('prints and closes', () => {
    const print = jest.spyOn(window, 'print').mockImplementation(() => {});
    const onClose = jest.fn();
    render(<LeaveFormView request={{ ...BASE, status: 'Pending', stage: 'SUPERVISOR' }} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: /print/i }));
    fireEvent.click(screen.getByRole('button', { name: /close/i }));

    expect(print).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    print.mockRestore();
  });

  it('prints on the company letterhead, outside the app so nothing overlaps', () => {
    const { container } = render(
      <div id="app-shell">
        <LeaveFormView request={{ ...BASE, status: 'Pending', stage: 'SUPERVISOR', approvals: [] }} onClose={jest.fn()} />
      </div>,
    );
    const dialog = screen.getByRole('dialog', { name: /leave application form/i });

    // Letterhead: company logo and name
    expect(within(dialog).getByRole('img', { name: /halden nigeria limited logo/i })).toBeInTheDocument();
    expect(within(dialog).getByText('Halden Nigeria Limited')).toBeInTheDocument();

    // Rendered directly under <body> (not inside the app), which the print CSS relies on
    const root = dialog.closest('.leave-print-root');
    expect(root.parentElement).toBe(document.body);
    expect(container.querySelector('#app-shell')).toBeEmptyDOMElement();

    // Buttons are hidden on paper; long values wrap instead of spilling over
    expect(screen.getByRole('button', { name: /print/i }).closest('.leave-print-hide')).not.toBeNull();
    expect(screen.getByText('1 Main Rd, Lagos')).toHaveClass('leave-form-value');
  });

  it('renders nothing without a request', () => {
    const { container } = render(<LeaveFormView request={null} onClose={jest.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
