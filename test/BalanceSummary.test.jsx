import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import BalanceSummary from '../src/pages/Leave/BalanceSummary';

const TYPES = ['Annual', 'Casual', 'Maternity', 'Exam', 'Compassionate', 'Unpaid'];

// A Senior on the HR staff sheet: 3 weeks annual (15 working days)
const SENIOR_BALANCE = {
  leaveCategory: 'SENIOR',
  summary: {
    Annual:        { entitlement: 15, taken: 5, balance: 10, override: false },
    Casual:        { entitlement: 3,  taken: 1, balance: 2,  override: false },
    Sick:          { entitlement: 10, taken: 2, balance: 8,  override: false },
    Maternity:     { entitlement: 60, taken: 0, balance: 60, override: false },
    // A stale entry for a removed type (as an older server might send) must not be shown
    Paternity:     { entitlement: 5,  taken: 0, balance: 5,  override: false },
    Exam:          { entitlement: 5,  taken: 0, balance: 5,  override: false },
    Compassionate: { entitlement: 5,  taken: 0, balance: 5,  override: false },
    Unpaid:        { entitlement: 0,  taken: 0, balance: 0,  override: false },
  },
};

afterEach(cleanup);

describe('BalanceSummary', () => {
  it('renders one loading skeleton per leave type', () => {
    const { container } = render(<BalanceSummary balance={null} loading={true} />);
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(TYPES.length);
  });

  it('renders nothing when balance is null and not loading', () => {
    const { container } = render(<BalanceSummary balance={null} loading={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows a card for every leave type, including Casual, Exam and Compassionate', () => {
    render(<BalanceSummary balance={SENIOR_BALANCE} loading={false} />);
    TYPES.forEach((type) => expect(screen.getByText(type)).toBeInTheDocument());
    expect(screen.queryByText('Emergency')).toBeNull();
    expect(screen.queryByText('Paternity')).toBeNull();
    expect(screen.queryByText('Sick')).toBeNull();
    expect(screen.getAllByText('left')).toHaveLength(TYPES.length);
  });

  it('shows remaining days and "taken / entitlement"', () => {
    render(<BalanceSummary balance={SENIOR_BALANCE} loading={false} />);
    expect(screen.getByText('5 / 15 days used')).toBeInTheDocument();
    expect(screen.getByText('1 / 3 days used')).toBeInTheDocument();
    expect(screen.getByText('0 / 60 days used')).toBeInTheDocument();
  });

  it("shows the employee's category and annual entitlement", () => {
    render(<BalanceSummary balance={SENIOR_BALANCE} loading={false} />);
    expect(screen.getByText('Senior')).toBeInTheDocument();
    expect(screen.getByText(/15 working days of annual leave this year/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('tells the employee to contact HR when no category is set', () => {
    const balance = { ...SENIOR_BALANCE, leaveCategory: null };
    render(<BalanceSummary balance={balance} loading={false} />);
    expect(screen.getByRole('status')).toHaveTextContent(/can't request annual leave.*contact HR/i);
  });

  it('does not warn when HR has given an uncategorised employee annual leave by hand', () => {
    const balance = {
      ...SENIOR_BALANCE,
      leaveCategory: null,
      summary: { ...SENIOR_BALANCE.summary, Annual: { entitlement: 12, taken: 0, balance: 12, override: true } },
    };
    render(<BalanceSummary balance={balance} loading={false} />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows no category line for an older response without the field', () => {
    const { leaveCategory, ...older } = SENIOR_BALANCE;
    render(<BalanceSummary balance={older} loading={false} />);
    expect(screen.queryByText(/Leave category/)).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('handles a balance with missing leave types without crashing', () => {
    render(<BalanceSummary balance={{ summary: { Annual: { entitlement: 10, taken: 0, balance: 10 } } }} loading={false} />);
    expect(screen.getAllByText('0 / 0 days used').length).toBe(TYPES.length - 1);
  });
});
