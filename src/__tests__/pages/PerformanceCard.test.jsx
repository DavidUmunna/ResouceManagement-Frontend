import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import PerformanceCard from "../../pages/Dash/PerformanceCard";

const day = 24 * 60 * 60 * 1000;
const now = Date.now();
const CURRENT = {
  _id: "cyc-now", name: "Current cycle", status: "open",
  startDate: new Date(now - 30 * day).toISOString(), endDate: new Date(now + 30 * day).toISOString(),
};
const PAST = {
  _id: "cyc-past", name: "Past cycle", status: "closed",
  startDate: new Date(now - 400 * day).toISOString(), endDate: new Date(now - 300 * day).toISOString(),
};
const SUBMITTED = {
  _id: "appr-1", status: "submitted", scores: { task: 88, overall: 88 }, band: "Outstanding",
  notes: "Great work", cycle: { _id: "cyc-now", name: "Current cycle" },
};

beforeEach(() => {
  jest.clearAllMocks();
  axios.patch = jest.fn(() => Promise.resolve({
    data: { data: { ...SUBMITTED, status: "acknowledged", cycle: "cyc-now" } },
  }));
  axios.get.mockImplementation((url) => {
    if (url.endsWith("/performance/cycles")) return Promise.resolve({ data: { data: [CURRENT, PAST] } });
    if (url.includes("/performance/me")) {
      return Promise.resolve({ data: { data: { tasks: 3, taskComponent: 88, scorecard: 88, band: "Outstanding" } } });
    }
    if (url.includes("/appraisals/mine")) return Promise.resolve({ data: { data: [SUBMITTED] } });
    return Promise.resolve({ data: { data: [] } });
  });
});

const meCalls = () => axios.get.mock.calls.map(([url]) => url).filter((u) => u.includes("/performance/me"));

test("defaults to the cycle running today and refetches when the cycle changes", async () => {
  render(<PerformanceCard />);

  const select = await screen.findByLabelText("Review cycle");
  await waitFor(() => expect(select).toHaveValue("cyc-now"));
  await screen.findByText("88");
  // Only one fetch, for the default cycle; never an all-time fetch first
  expect(meCalls()).toEqual([expect.stringMatching(/\/me\?cycle=cyc-now$/)]);

  fireEvent.change(select, { target: { value: "" } });
  await waitFor(() => expect(meCalls().at(-1)).toMatch(/\/me$/));
});

test("employee can acknowledge a submitted appraisal from the details modal", async () => {
  render(<PerformanceCard />);
  await screen.findByText("88");

  fireEvent.click(screen.getByText("View details →"));
  await screen.findByText(/Great work/);
  expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/appraisals\/mine\?cycle=cyc-now$/), expect.anything());

  fireEvent.click(screen.getByRole("button", { name: "Acknowledge" }));

  await screen.findByText("Acknowledged");
  expect(axios.patch).toHaveBeenCalledWith(
    expect.stringMatching(/\/appraisals\/appr-1\/acknowledge$/), {}, expect.anything()
  );
  // The populated cycle name survives the update
  expect(screen.getAllByText("Current cycle").length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Acknowledge" })).not.toBeInTheDocument();
});
