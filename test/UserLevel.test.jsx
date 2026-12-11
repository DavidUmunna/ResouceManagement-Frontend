import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import UserList from '../src/pages/User_list';
import { USER_LEVELS, userLevelLabel } from '../src/constants/userLevels';

jest.mock('@sentry/react', () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
jest.mock('../src/components/env', () => ({ isProd: false }));
jest.mock('../src/pages/AddUserModal', () => () => null);
jest.mock('../src/services/rbac_service', () => ({
  fetch_RBAC_ALL: jest.fn(() => Promise.resolve({ data: { data: { ALL_ROLES: ['staff', 'Accountant'] } } })),
}));
jest.mock('../src/services/userService', () => ({
  get_users: jest.fn(),
  deleteUser: jest.fn(),
  updateUser: jest.fn(),
}));

import { get_users, updateUser } from '../src/services/userService';

const ADA = { _id: 'u1', name: 'Ada Obi', email: 'ada@example.com', role: 'staff', Department: 'PVT', level: null };

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

const openEdit = async () => {
  render(<UserList />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  return screen.getByLabelText('Level');
};

describe('user level on the Users page', () => {
  it('offers every level plus "Not set", and starts on "Not set" for a user without one', async () => {
    get_users.mockResolvedValue({ data: [ADA], total: 1, totalPages: 1 });
    const select = await openEdit();

    expect(select).toHaveValue('');
    const options = Array.from(select.options).map((o) => o.textContent);
    expect(options).toEqual(['Not set', 'Senior Manager', 'Manager', 'Assistant Manager', 'Senior Staff', 'Junior Staff']);
  });

  it('saves the chosen level and shows it on the user', async () => {
    get_users.mockResolvedValue({ data: [ADA], total: 1, totalPages: 1 });
    updateUser.mockResolvedValue({ data: { ...ADA, level: 'SENIOR_STAFF' } });
    const select = await openEdit();

    fireEvent.change(select, { target: { value: 'SENIOR_STAFF' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('u1', expect.objectContaining({ level: 'SENIOR_STAFF' })));
    // The badge on the user's row (the dialog's dropdown also has a "Senior Staff" option)
    await waitFor(() =>
      expect(screen.getAllByText('Senior Staff').some((el) => el.tagName === 'SPAN')).toBe(true));
  });

  it('starts from the current level, and "Not set" clears it', async () => {
    get_users.mockResolvedValue({ data: [{ ...ADA, level: 'MANAGER' }], total: 1, totalPages: 1 });
    updateUser.mockResolvedValue({ data: { ...ADA, level: null } });

    render(<UserList />);
    expect(await screen.findByText('Manager')).toBeInTheDocument(); // badge on the list
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const select = screen.getByLabelText('Level');
    expect(select).toHaveValue('MANAGER');

    fireEvent.change(select, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('u1', expect.objectContaining({ level: '' })));
  });

  it('matches the levels the backend accepts', () => {
    expect(USER_LEVELS.map((l) => l.value)).toEqual(['SENIOR_MANAGER', 'MANAGER', 'ASSISTANT_MANAGER', 'SENIOR_STAFF', 'JUNIOR_STAFF']);
    expect(userLevelLabel('ASSISTANT_MANAGER')).toBe('Assistant Manager');
    expect(userLevelLabel('UNKNOWN')).toBe('');
  });
});
