/**
 * "Partially approved" on the requests page: accounts staff and super admins can switch the list
 * to requests that have at least one approval and are still waiting on other approvers
 * (GET /v2/orders/accounts?view=partial). Other users don't get the button.
 *
 * "Pending": global admins (only) can switch to requests nobody has approved yet
 * (GET /v2/orders/accounts?view=pending).
 */
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import searchReducer from "../../js/reducer/rootreducer";
import OrdersDashboard from "../../pages/orders management/Ordersmanagement";

jest.mock("axios");
jest.mock("@sentry/react", () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
// One stable user object per test, as the real context gives (a new object each render would loop the load effect)
let mockUser;
jest.mock("../../components/usercontext", () => ({
  useUser: () => ({ user: mockUser }),
}));
jest.mock("../../services/rbac_service", () => ({
  fetch_RBAC_ordermanagement: jest.fn().mockResolvedValue({
    data: { data: {
      GENERAL_ACCESS_ORDERS: ["global_admin", "Director"], DEPARTMENTAL_ACCESS: [], APPROVALS_LIST: ["accounts_dep"],
      ADMIN_ROLES_GENERAL: ["global_admin", "Director"], EDITING_ROLES: [], DELETIONROLES: [],
    } },
  }),
}));
jest.mock("../../services/OrderService", () => ({
  get_user_orders: jest.fn().mockResolvedValue({ orders: { data: [], Pagination: { page: 1, limit: 10, total: 0 } } }),
}));
jest.mock("../../firebaseConfig", () => ({ subscribeToForegroundMessages: () => () => {} }));
jest.mock("../../pages/orders management/OrderList", () => ({ orders, error }) => (
  <>
    <ul aria-label="Requests">{orders.map((o) => <li key={o._id}>{o.Title}</li>)}</ul>
    {error && <p role="alert">{error}</p>}
  </>
));
jest.mock("../../pages/orders management/Duplicates", () => () => null);
jest.mock("../../pages/orders management/UnresolvedOrdersList", () => () => null);
jest.mock("../../components/Paginationcontrols", () => () => null);

const page = (titles) => ({
  data: {
    data: titles.map((Title, i) => ({ _id: `${Title}-${i}`, Title })),
    Pagination: { page: 1, limit: 10, total: titles.length },
  },
});
const listCalls = () => axios.get.mock.calls.filter(([url]) => /\/v2\/orders(\/accounts)?$/.test(url));
const lastCall = () => listCalls().at(-1);

// Answers like the server: the partial or pending view, the accounts list, or everything
const ACCOUNTS_LISTS = { partial: ["Half approved"], pending: ["Nobody approved yet"] };
const serve = () => axios.get.mockImplementation(async (url, { params = {} } = {}) => {
  if (/\/accounts$/.test(url)) return page(ACCOUNTS_LISTS[params.view] || ["Two approvals"]);
  return page(["Everyone's request"]);
});

const renderPage = () => {
  render(
    <Provider store={configureStore({ reducer: { search: searchReducer } })}>
      <MemoryRouter>
        <OrdersDashboard setAuth={() => {}} />
      </MemoryRouter>
    </Provider>
  );
};

beforeEach(() => {
  axios.get.mockReset();
  serve();
});

it("lets a global admin switch to partially approved requests and back", async () => {
  mockUser = { role: "global_admin", userId: "u1", Department: "IT", canApprove: true };
  renderPage();
  expect(await screen.findByText("Everyone's request")).toBeInTheDocument();

  const button = screen.getByRole("button", { name: "Partially approved" });
  expect(button).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(button);

  expect(await screen.findByText("Half approved")).toBeInTheDocument();
  expect(lastCall()[0]).toMatch(/\/v2\/orders\/accounts$/);
  expect(lastCall()[1].params).toMatchObject({ view: "partial", page: 1 });
  expect(button).toHaveAttribute("aria-pressed", "true");

  await userEvent.click(button);
  expect(await screen.findByText("Everyone's request")).toBeInTheDocument();
  expect(lastCall()[0]).toMatch(/\/v2\/orders$/);
});

it("gives accountants the button on top of their usual accounts list", async () => {
  mockUser = { role: "Accountant", userId: "u2", Department: "accounts_dep", canApprove: true };
  renderPage();
  expect(await screen.findByText("Two approvals")).toBeInTheDocument();
  expect(lastCall()[1].params.view).toBeUndefined();

  await userEvent.click(screen.getByRole("button", { name: "Partially approved" }));

  expect(await screen.findByText("Half approved")).toBeInTheDocument();
  expect(lastCall()[1].params).toMatchObject({ view: "partial", page: 1 });
});

it("also gives Directors the button (same full access as global admins)", async () => {
  mockUser = { role: "Director", userId: "u3", Department: "Administration", canApprove: true };
  renderPage();
  await screen.findByText("Everyone's request");

  expect(screen.getByRole("button", { name: "Partially approved" })).toBeInTheDocument();
});

it("is not offered to other staff", async () => {
  mockUser = { role: "staff", userId: "u4", Department: "IT", canApprove: false };
  renderPage();
  expect(await screen.findByRole("list", { name: "Requests" })).toBeInTheDocument();

  expect(screen.queryByRole("button", { name: "Partially approved" })).not.toBeInTheDocument();
});

it("turns 'My requests only' off when switched on, and the other way round", async () => {
  mockUser = { role: "global_admin", userId: "u1", Department: "IT", canApprove: true };
  renderPage();
  await screen.findByText("Everyone's request");
  const mine = screen.getByRole("button", { name: "My requests only" });
  const partial = screen.getByRole("button", { name: "Partially approved" });

  await userEvent.click(mine);
  await waitFor(() => expect(lastCall()[1].params.mine).toBe("true"));

  await userEvent.click(partial);
  await screen.findByText("Half approved");
  expect(lastCall()[1].params).toMatchObject({ view: "partial" });
  expect(lastCall()[1].params.mine).toBeUndefined();

  await userEvent.click(mine);
  await screen.findByText("Everyone's request");
  expect(lastCall()[0]).toMatch(/\/v2\/orders$/);
  expect(lastCall()[1].params).toMatchObject({ mine: "true" });
  expect(partial).toHaveAttribute("aria-pressed", "false");
});

describe("Pending (requests nobody has approved yet)", () => {
  const admin = () => { mockUser = { role: "global_admin", userId: "u1", Department: "IT", canApprove: true }; };

  it("lets a global admin switch to pending requests and back", async () => {
    admin();
    renderPage();
    await screen.findByText("Everyone's request");

    const button = screen.getByRole("button", { name: "Pending" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(button);

    expect(await screen.findByText("Nobody approved yet")).toBeInTheDocument();
    expect(lastCall()[0]).toMatch(/\/v2\/orders\/accounts$/);
    expect(lastCall()[1].params).toMatchObject({ view: "pending", page: 1 });
    expect(button).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(button);
    expect(await screen.findByText("Everyone's request")).toBeInTheDocument();
    expect(lastCall()[0]).toMatch(/\/v2\/orders$/);
  });

  it.each([
    ["accountants", { role: "Accountant", Department: "accounts_dep" }],
    ["accounts department staff", { role: "staff", Department: "accounts_dep" }],
    ["Directors", { role: "Director", Department: "Administration" }],
    ["other staff", { role: "staff", Department: "IT" }],
  ])("is not offered to %s", async (_who, fields) => {
    mockUser = { userId: "u9", canApprove: true, ...fields };
    renderPage();
    // The button depends only on the role, so it is decided on the first render
    expect(await screen.findByRole("list", { name: "Requests" })).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "Pending" })).not.toBeInTheDocument();
  });

  it("is one list at a time with Partially approved and My requests only", async () => {
    admin();
    renderPage();
    await screen.findByText("Everyone's request");
    const pending = screen.getByRole("button", { name: "Pending" });
    const partial = screen.getByRole("button", { name: "Partially approved" });
    const mine = screen.getByRole("button", { name: "My requests only" });

    await userEvent.click(partial);
    await screen.findByText("Half approved");
    await userEvent.click(pending);
    await screen.findByText("Nobody approved yet");
    expect(lastCall()[1].params).toMatchObject({ view: "pending" });
    expect(partial).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(mine);
    await screen.findByText("Everyone's request");
    expect(lastCall()[1].params).toMatchObject({ mine: "true" });
    expect(lastCall()[1].params.view).toBeUndefined();
    expect(pending).toHaveAttribute("aria-pressed", "false");
  });

  it("a refusal from the server is shown as a message and does not sign you out", async () => {
    admin();
    axios.get.mockImplementation(async (url, { params = {} } = {}) => {
      if (/\/accounts$/.test(url) && params.view === "pending") {
        return Promise.reject({ response: { status: 403, data: { message: "Only global admins can view pending requests" } } });
      }
      return page(["Everyone's request"]);
    });
    renderPage();
    await screen.findByText("Everyone's request");

    await userEvent.click(screen.getByRole("button", { name: "Pending" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Only global admins can view pending requests");
    expect(screen.queryByText(/session expired/i)).not.toBeInTheDocument();
  });

  // What happened against a backend still running the old code, which refused view=pending
  it("when the list can't be loaded, the previous list is not left showing under Pending", async () => {
    admin();
    axios.get.mockImplementation(async (url, { params = {} } = {}) => {
      if (/\/accounts$/.test(url) && params.view === "pending") {
        return Promise.reject({ response: { status: 400, data: { message: "view must be partial" } } });
      }
      return page(["Approved request"]);
    });
    renderPage();
    await screen.findByText("Approved request");

    await userEvent.click(screen.getByRole("button", { name: "Pending" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load orders");
    expect(screen.queryByText("Approved request")).not.toBeInTheDocument();
  });
});
