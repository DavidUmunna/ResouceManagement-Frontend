import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import AddUserModal, { buildNewUserPayload } from '../src/pages/AddUserModal';

jest.mock('../src/services/userService', () => ({ createUser: jest.fn() }));
jest.mock('../src/services/rbac_service', () => ({
  fetch_RBAC_ALL: jest.fn(() => Promise.resolve({ data: { data: { ALL_ROLES: ['staff', 'admin'] } } })),
}));
jest.mock('framer-motion', () => {
  const strip = ({ initial, animate, exit, transition, whileHover, whileTap, ...rest }) => rest;
  return {
    motion: {
      div: (p) => <div {...strip(p)} />,
      button: (p) => <button {...strip(p)} />,
    },
    AnimatePresence: ({ children }) => <>{children}</>,
  };
});

import { createUser } from '../src/services/userService';

afterEach(cleanup);
beforeEach(() => {
  jest.clearAllMocks();
  createUser.mockResolvedValue({ message: 'ok' });
});

const FORM = {
  name: ' Zainab Bello ', email: '', password: '', Department: 'PVT', role: '',
  leaveCategory: 'JUNIOR', employeeId: ' 1042 ',
};

describe('buildNewUserPayload', () => {
  test('without a login it sends only the name and what was filled in', () => {
    expect(buildNewUserPayload(FORM, true)).toEqual({
      hasLogin: false, name: 'Zainab Bello', Department: 'PVT', leaveCategory: 'JUNIOR', employeeId: '1042',
    });
  });

  test('a normal account is sent as before, without the leave fields', () => {
    const payload = buildNewUserPayload({ ...FORM, email: 'a@b.co', password: 'secret123', role: 'staff' }, false);
    expect(payload).not.toHaveProperty('hasLogin');
    expect(payload).not.toHaveProperty('leaveCategory');
    expect(payload).toMatchObject({ email: 'a@b.co', password: 'secret123', role: 'staff' });
  });
});

describe('AddUserModal', () => {
  test('"No app login" hides email and password and creates the person with just a name', async () => {
    render(<AddUserModal onClose={() => {}} />);
    expect(screen.getByPlaceholderText('Enter email address')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /No app login/ }));
    expect(screen.queryByPlaceholderText('Enter email address')).not.toBeInTheDocument();
    expect(screen.queryByText('Password *')).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Enter full name'), { target: { value: 'Zainab Bello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create User' }));

    await waitFor(() => expect(createUser).toHaveBeenCalledWith({ hasLogin: false, name: 'Zainab Bello' }));
  });
});
