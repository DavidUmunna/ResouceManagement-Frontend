import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Navbar from '../src/components/navBar';

jest.mock('../src/components/usercontext', () => ({
  useUser: () => ({ user: { name: 'Test User', role: 'staff' } }),
}));
jest.mock('../src/firebaseConfig', () => ({
  EnableNotifications: jest.fn(),
  subscribeToForegroundMessages: jest.fn(() => () => {}),
}));

afterEach(cleanup);

const renderNavbar = () =>
  render(
    <MemoryRouter>
      <Navbar />
      <main data-testid="page">Page content</main>
    </MemoryRouter>
  );

// The sidebar panel is the element holding the "Utilities" heading
const sidebar = () => screen.getByText('Utilities').closest('div.fixed');
const isOpen = () => sidebar().className.includes('translate-x-0');
const toggle = () => screen.getByRole('button', { name: /toggle sidebar/i });

describe('Navbar sidebar', () => {
  it('opens and closes with the toggle button', () => {
    renderNavbar();
    expect(isOpen()).toBe(false);

    fireEvent.mouseDown(toggle());
    fireEvent.click(toggle());
    expect(isOpen()).toBe(true);

    // Clicking the toggle while open closes it (and isn't undone by the outside-click handler)
    fireEvent.mouseDown(toggle());
    fireEvent.click(toggle());
    expect(isOpen()).toBe(false);
  });

  it('closes when someone clicks outside it', () => {
    renderNavbar();
    fireEvent.click(toggle());
    expect(isOpen()).toBe(true);

    fireEvent.mouseDown(screen.getByTestId('page'));
    expect(isOpen()).toBe(false);
  });

  it('closes on a tap outside it (touch screens)', () => {
    renderNavbar();
    fireEvent.click(toggle());

    fireEvent.touchStart(screen.getByTestId('page'));
    expect(isOpen()).toBe(false);
  });

  it('stays open when clicking inside it, e.g. to expand a group', () => {
    renderNavbar();
    fireEvent.click(toggle());

    const group = screen.getByRole('button', { name: /human resources/i });
    fireEvent.mouseDown(group);
    fireEvent.click(group);
    expect(isOpen()).toBe(true);
  });

  it('closes on Escape', () => {
    renderNavbar();
    fireEvent.click(toggle());

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(isOpen()).toBe(false);
  });
});
