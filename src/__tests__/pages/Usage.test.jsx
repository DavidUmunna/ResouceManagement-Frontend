/**
 * App usage page (global admins): summary of sign-ins, activity and key actions over 7/30/90 days,
 * a daily chart with a table view, totals per department, and a searchable list of people.
 */
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import axios from "axios";
import UsagePage, { lastActiveLabel } from "../../pages/Usage";
import { ROUTE_ROLES } from "../../constants/roles";

jest.mock("axios");
jest.mock("@sentry/react", () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
// jsdom has no layout: give the chart a fixed size instead of measuring its container
jest.mock("recharts", () => {
  const actual = jest.requireActual("recharts");
  const { cloneElement } = jest.requireActual("react");
  return { ...actual, ResponsiveContainer: ({ children }) => cloneElement(children, { width: 600, height: 240 }) };
});

const daily = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 10, 23 + i));
  return { day: d.toISOString().slice(0, 10), activeUsers: i >= 27 ? 1 : 0, signIns: i >= 27 ? 1 : 0 };
});

const person = (userId, name, extra = {}) => ({
  userId, name, email: `${userId}@t.com`, role: "staff", department: "IT", lastActiveAt: null,
  activeDays: 0, signIns: 0, ordersRaised: 0, approvalDecisions: 0, leaveRequests: 0, inventoryChanges: 0, ...extra,
});

// The server sends people most recently active first
const report = (days = 30) => ({
  period: { days, from: days === 30 ? "2026-11-23" : "2026-12-16", to: "2026-12-22" },
  trackingSince: "2026-12-10T08:00:00.000Z",
  summary: {
    appUsers: 4, activeToday: 1, activeInPeriod: 2, notActiveInPeriod: 2, signIns: 8,
    ordersRaised: 3, approvalDecisions: 7, leaveRequests: 2, inventoryChanges: 4,
  },
  unattributed: { approvalDecisions: 1, inventoryChanges: 0 },
  daily: days === 30 ? daily : daily.slice(-7),
  departments: [
    { department: "IT", people: 3, activeInPeriod: 2, activeToday: 1, signIns: 8, ordersRaised: 3, approvalDecisions: 6, leaveRequests: 2, inventoryChanges: 4 },
    { department: "waste_management_dep", people: 1, activeInPeriod: 0, activeToday: 0, signIns: 0, ordersRaised: 0, approvalDecisions: 0, leaveRequests: 0, inventoryChanges: 0 },
  ],
  people: [
    person("u-zainab", "Zainab Obi", { role: "global_admin", lastActiveAt: new Date().toISOString(), activeDays: 3, signIns: 3, approvalDecisions: 6 }),
    person("u-bola", "Bola Ade", { lastActiveAt: "2026-12-20T09:00:00.000Z", activeDays: 1, signIns: 5, ordersRaised: 3 }),
    person("u-chidi", "Chidi Eze", { department: "waste_management_dep", lastActiveAt: "2026-10-01T09:00:00.000Z" }),
    person("u-dayo", "Dayo Uche"),
  ],
});

beforeEach(() => {
  jest.clearAllMocks();
  axios.get.mockImplementation((url, cfg) => Promise.resolve({ data: { success: true, data: report(cfg.params.days) } }));
});

const loaded = () => screen.findByRole("table", { name: "Usage by person" });
const peopleTable = () => screen.getByRole("table", { name: "Usage by person" });
const PEOPLE = ["Zainab Obi", "Bola Ade", "Chidi Eze", "Dayo Uche"];
// The people listed, in table order
const names = () =>
  within(peopleTable()).getAllByRole("row").slice(1).map((r) => PEOPLE.find((n) => within(r).queryByText(n)));

describe("App usage page", () => {
  it("is for global admins only (Director excluded)", () => {
    expect(ROUTE_ROLES.usage).toEqual(["global_admin"]);
  });

  it("loads the last 30 days and shows the summary", async () => {
    render(<UsagePage />);
    await loaded();

    expect(axios.get).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v2\/usage$/),
      expect.objectContaining({ params: { days: 30 }, withCredentials: true })
    );
    expect(screen.getByRole("group", { name: "Active in the last 30 days" })).toHaveTextContent("50% of 4 people");
    expect(screen.getByRole("group", { name: "Approval decisions" })).toHaveTextContent("7");
    // Tracking started inside the period, so the page says so
    expect(screen.getByText(/recorded since 10 December 2026/)).toBeInTheDocument();
    expect(screen.getByText(/1 approval decision\(s\) are in these totals but not credited to anyone/)).toBeInTheDocument();
  });

  it("switches period", async () => {
    render(<UsagePage />);
    await loaded();

    fireEvent.click(screen.getByRole("button", { name: "7 days" }));

    expect(await screen.findByText("Active in the last 7 days")).toBeInTheDocument();
    expect(axios.get).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ params: { days: 7 } }));
    expect(screen.getByRole("button", { name: "7 days" })).toHaveAttribute("aria-pressed", "true");
    // Tracking began before this 7-day period: no note
    expect(screen.queryByText(/recorded since/)).not.toBeInTheDocument();
  });

  it("gives the daily figures as a table too", async () => {
    render(<UsagePage />);
    const table = await screen.findByRole("table", { name: "People active each day", hidden: true });

    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(31); // header + 30 days
  });

  it("totals each department with readable names", async () => {
    render(<UsagePage />);
    const table = await screen.findByRole("table", { name: "Usage by department" });

    expect(within(table).getByText("Waste Management")).toBeInTheDocument();
    expect(within(table).getByText("2 of 3")).toBeInTheDocument();
  });

  it("lists people most recently active first, and can filter, search and sort them", async () => {
    render(<UsagePage />);
    await loaded();

    expect(names()).toEqual(["Zainab Obi", "Bola Ade", "Chidi Eze", "Dayo Uche"]);
    expect(within(peopleTable()).getByText("Not yet")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Not active" }));
    expect(names()).toEqual(["Chidi Eze", "Dayo Uche"]);
    fireEvent.click(screen.getByRole("button", { name: "Active" }));
    expect(names()).toEqual(["Zainab Obi", "Bola Ade"]);

    fireEvent.click(screen.getByRole("button", { name: "Everyone" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search people" }), { target: { value: "waste" } });
    expect(names()).toEqual(["Chidi Eze"]);
    expect(screen.getByText("Showing 1 of 4")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search people" }), { target: { value: "" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Sort people" }), { target: { value: "signIns" } });
    expect(names()).toEqual(["Bola Ade", "Zainab Obi", "Chidi Eze", "Dayo Uche"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Sort people" }), { target: { value: "name" } });
    expect(names()).toEqual(["Bola Ade", "Chidi Eze", "Dayo Uche", "Zainab Obi"]);
  });

  it("the 'not active' tile shows who", async () => {
    render(<UsagePage />);
    await loaded();

    fireEvent.click(screen.getByRole("button", { name: /Not active in the last 30 days/ }));

    expect(names()).toEqual(["Chidi Eze", "Dayo Uche"]);
    expect(screen.getByRole("button", { name: "Not active" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the server's message when the report can't be loaded", async () => {
    axios.get.mockRejectedValue({ response: { status: 403, data: { message: "Only global admins can see app usage" } } });

    render(<UsagePage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Only global admins can see app usage");
  });

  it("says when tracking has only just started", async () => {
    axios.get.mockResolvedValue({ data: { success: true, data: { ...report(), trackingSince: null } } });

    render(<UsagePage />);

    expect(await screen.findByText(/tracking has just started/)).toBeInTheDocument();
  });
});

describe("lastActiveLabel", () => {
  const now = new Date(2026, 11, 22, 15, 0);

  it("reads naturally", () => {
    expect(lastActiveLabel(null, now)).toBe("Not yet");
    expect(lastActiveLabel(new Date(2026, 11, 22, 9, 5), now)).toBe("Today, 09:05");
    expect(lastActiveLabel(new Date(2026, 11, 21, 17, 30), now)).toBe("Yesterday, 17:30");
    expect(lastActiveLabel(new Date(2026, 11, 18, 10, 0), now)).toBe("4 days ago");
    expect(lastActiveLabel(new Date(2026, 9, 1, 10, 0), now)).toBe("1 Oct 2026");
  });
});
