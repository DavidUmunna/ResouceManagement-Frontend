/**
 * The requests page search runs on the server: typing sends ?search= (once typing pauses),
 * resets to page 1, and a slow older response never overwrites a newer one.
 */
import React from "react";
import { render, screen, waitFor, act } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import searchReducer, { setKeyword, setStatus, setDateRange } from "../../js/reducer/rootreducer";
import OrdersDashboard from "../../pages/orders management/Ordersmanagement";

jest.mock("axios");
jest.mock("@sentry/react", () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
// One stable user object, as the real context gives (a new object each render would loop the load effect)
const mockUser = { role: "admin", userId: "u1", Department: "IT" };
jest.mock("../../components/usercontext", () => ({
  useUser: () => ({ user: mockUser }),
}));
jest.mock("../../services/rbac_service", () => ({
  fetch_RBAC_ordermanagement: jest.fn().mockResolvedValue({
    data: { data: {
      GENERAL_ACCESS_ORDERS: ["admin"], DEPARTMENTAL_ACCESS: [], APPROVALS_LIST: [],
      ADMIN_ROLES_GENERAL: [], EDITING_ROLES: [], DELETIONROLES: [],
    } },
  }),
}));
jest.mock("../../firebaseConfig", () => ({ subscribeToForegroundMessages: () => () => {} }));
// Stand-in for the list: its search box, and the results or a loading note. Counts mounts so a
// test can tell the list (and so the real search bar inside it) was never swapped out.
let mockListMounts = 0;
jest.mock("../../pages/orders management/OrderList", () => {
  const { useEffect } = require("react");
  return function MockOrderList({ orders, isListLoading }) {
    useEffect(() => { mockListMounts += 1; }, []);
    return (
      <div>
        <input aria-label="Search requests" />
        {isListLoading
          ? <p>Loading results</p>
          : <ul aria-label="Requests">{orders.map((o) => <li key={o._id}>{o.Title}</li>)}</ul>}
      </div>
    );
  };
});
jest.mock("../../pages/orders management/Duplicates", () => () => null);
jest.mock("../../pages/orders management/UnresolvedOrdersList", () => () => null);
jest.mock("../../components/Paginationcontrols", () => () => null);

const page = (titles) => ({
  data: {
    data: titles.map((Title, i) => ({ _id: `${Title}-${i}`, Title })),
    Pagination: { page: 1, limit: 10, total: titles.length },
  },
});
const listCalls = () => axios.get.mock.calls.filter(([url]) => /\/v2\/orders$/.test(url));
const lastParams = () => listCalls().at(-1)[1].params;

const renderPage = () => {
  const store = configureStore({ reducer: { search: searchReducer } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <OrdersDashboard setAuth={() => {}} />
      </MemoryRouter>
    </Provider>
  );
  return store;
};

beforeEach(() => {
  axios.get.mockReset();
});
// Real timers: the page waits 400 ms after the last keystroke before searching
const pauseTyping = () => act(() => new Promise((r) => setTimeout(r, 500)));

it("asks the server for the search term once typing pauses, from page 1", async () => {
  axios.get.mockResolvedValue(page(["Gloves", "Boots"]));
  const store = renderPage();
  expect(await screen.findByText("Boots")).toBeInTheDocument();
  expect(lastParams().search).toBeUndefined();

  axios.get.mockResolvedValue(page(["Jane's gloves"]));
  act(() => { store.dispatch(setKeyword("ja")); });
  act(() => { store.dispatch(setKeyword("jane")); });
  const callsWhileTyping = listCalls().length;
  await pauseTyping();

  expect(await screen.findByText("Jane's gloves")).toBeInTheDocument();
  expect(listCalls()).toHaveLength(callsWhileTyping + 1); // one request, not one per keystroke
  expect(lastParams()).toMatchObject({ search: "jane", page: 1 });
});

it("does not let a slow older search overwrite a newer one", async () => {
  axios.get.mockResolvedValue(page(["Everything"]));
  const store = renderPage();
  await screen.findByText("Everything");

  let finishSlow;
  axios.get.mockImplementationOnce(() => new Promise((resolve) => { finishSlow = resolve; }));
  act(() => { store.dispatch(setKeyword("jo")); });
  await pauseTyping();
  await waitFor(() => expect(finishSlow).toBeDefined());

  axios.get.mockResolvedValueOnce(page(["Jane result"]));
  act(() => { store.dispatch(setKeyword("jane")); });
  await pauseTyping();
  expect(await screen.findByText("Jane result")).toBeInTheDocument();

  await act(async () => { finishSlow(page(["Old jo result"])); });

  expect(screen.getByText("Jane result")).toBeInTheDocument();
  expect(screen.queryByText("Old jo result")).not.toBeInTheDocument();
});

it("keeps the search bar on screen and focused while search results load", async () => {
  axios.get.mockResolvedValue(page(["Everything"]));
  const store = renderPage();
  await screen.findByText("Everything");
  const mountsBefore = mockListMounts;
  const box = screen.getByLabelText("Search requests");
  box.focus();

  let finish;
  axios.get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  act(() => { store.dispatch(setKeyword("jane")); });
  await pauseTyping();
  await waitFor(() => expect(finish).toBeDefined());

  // Mid-search: only the results area is loading; the same search box is still there, focused
  expect(await screen.findByText("Loading results")).toBeInTheDocument();
  expect(screen.getByLabelText("Search requests")).toBe(box);
  expect(box).toHaveFocus();

  await act(async () => { finish(page(["Jane result"])); });
  expect(await screen.findByText("Jane result")).toBeInTheDocument();
  expect(box).toHaveFocus();
  expect(mockListMounts).toBe(mountsBefore); // never unmounted and rebuilt
});

it("sends status and date range to the server (from page 1), swapping a backwards range", async () => {
  axios.get.mockResolvedValue(page(["Everything"]));
  const store = renderPage();
  await screen.findByText("Everything");

  axios.get.mockResolvedValue(page(["Pending in March"]));
  act(() => { store.dispatch(setStatus("Pending")); });
  act(() => { store.dispatch(setDateRange({ start: "2026-03-31", end: "2026-03-01" })); });
  await pauseTyping();

  expect(await screen.findByText("Pending in March")).toBeInTheDocument();
  expect(lastParams()).toMatchObject({
    status: "Pending", dateFrom: "2026-03-01", dateTo: "2026-03-31", page: 1,
  });
});
