import React from "react";
import { render, screen } from "@testing-library/react";
import UserDetails from "../../../pages/UserDetails";

// Only what the dashboard decides to show is under test, so the data-loading widgets are stubbed
jest.mock("../../../pages/SchedulingComponents/ScheduleList", () => ({
  ScheduleList: () => <div>MD schedule list</div>,
}));
jest.mock("../../../pages/UserDetails/RequestsAnalytics/RequestBarchart", () => () => <div />);
jest.mock("../../../pages/Dash/PerformanceCard", () => () => <div />);
jest.mock("../../../pages/Dash/FollowUpPanels", () => () => <div />);

// What the backend sends as ADMIN_ROLES_GENERAL (Director included since Directors have full access)
const ADMIN_ROLES = ["procurement_officer", "human_resources", "internal_auditor", "global_admin", "Director", "admin"];

const renderFor = (user, extra = {}) =>
  render(
    <UserDetails
      user={{ userId: "u1", name: "Test User", ...user }}
      approvedOrders={[]}
      rejectedOrders={[]}
      pendingOrders={[]}
      completedOrders={[]}
      request_amount={0}
      adminRoles={ADMIN_ROLES}
      protectedUsers={[]}
      {...extra}
    />
  );

test("a Director sees the MD schedule list and the admin stat cards", () => {
  renderFor({ role: "Director" });
  expect(screen.getByText("MD schedule list")).toBeInTheDocument();
  expect(screen.getByText("Approval Rate")).toBeInTheDocument();
  expect(screen.getByText("Avg. Processing")).toBeInTheDocument();
});

test("staff see neither", () => {
  renderFor({ role: "staff" });
  expect(screen.queryByText("MD schedule list")).not.toBeInTheDocument();
  expect(screen.queryByText("Approval Rate")).not.toBeInTheDocument();
});

test("the named users still see the schedule list whatever their role", () => {
  renderFor({ role: "staff", userId: "named-1" }, { protectedUsers: ["named-1"] });
  expect(screen.getByText("MD schedule list")).toBeInTheDocument();
});

test("the profile card shows the employee ID", () => {
  renderFor({ role: "staff", employeeId: "EMP-00042" });
  expect(screen.getByText("Employee ID")).toBeInTheDocument();
  expect(screen.getByTestId("employee-id")).toHaveTextContent("EMP-00042");
});

test("no employee ID row while the account has none yet", () => {
  renderFor({ role: "staff", employeeId: "" });
  expect(screen.queryByText("Employee ID")).not.toBeInTheDocument();
});
