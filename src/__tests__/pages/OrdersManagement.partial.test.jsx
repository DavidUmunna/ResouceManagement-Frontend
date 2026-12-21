/**
 * "Partially approved" on the requests page: accounts staff and super admins can switch the list
 * to requests that have at least one approval and are still waiting on other approvers
 * (GET /v2/orders/accounts?view=partial). Other users don't get the button.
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
jest.mock("../../pages/orders management/OrderList", () => ({ orders }) => (
  <ul aria-label="Requests">{orders.map((o) => <li key={o._id}>{o.Title}</li>)}</ul>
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

// Answers like the server: the partial view, the accounts list, or everything
const serve = () => axios.get.mockImplementation(async (url, { params = {} } = {}) => {
  if (/\/accounts$/.test(url)) return page(params.view === "partial" ? ["Half approved"] : ["Two approvals"]);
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
  await waitFor(() => expect(screen.getByRole("list", { name: "Requests" })).toBeInTheDocument());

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
