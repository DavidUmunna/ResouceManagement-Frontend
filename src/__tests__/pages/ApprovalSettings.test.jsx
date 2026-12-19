/**
 * Approval settings page (global admins): pick who approves each department's requests from people
 * with approval rights, save (which updates open requests and shows what happened), and reassign
 * someone's pending approvals.
 */
import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import axios from "axios";
import { toast } from "react-toastify";
import ApprovalSettingsPage from "../../pages/ApprovalSettings";
import { ROUTE_ROLES } from "../../constants/roles";

jest.mock("axios");
jest.mock("@sentry/react", () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
jest.mock("react-toastify", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const person = (id, name, role, extra = {}) => ({ _id: id, name, role, Department: "waste_management_dep", onLeave: false, canApprove: true, ...extra });
const wm = person("u-wm", "Wm Manager", "Waste Management Manager");
const fm = person("u-fm", "Fac Manager", "Facility Manager");
const other = person("u-other", "Other Approver", "staff", { onLeave: true });
const hr = person("u-hr", "Hr Person", "human_resources");

const settings = {
  departments: [
    {
      department: "waste_management_dep", openRequests: 3, hasRule: false,
      approvers: [wm, fm],
      exceptions: [{ requesterRole: "Waste Management Manager", approverRole: "Facility Manager" }],
      warnings: ["Uses role-based routing (not set here yet)"], history: [],
    },
    { department: "IT", openRequests: 0, hasRule: true, approvers: [], exceptions: [], warnings: ["No approvers: requests go to the company-wide fallback"], history: [] },
  ],
  level2: { hasRule: false, approvers: [hr], exceptions: [], warnings: [], history: [] },
  roles: ["staff", "Waste Management Manager", "Facility Manager", "human_resources"],
};

const ok = (data) => Promise.resolve({ data: { success: true, data } });

beforeEach(() => {
  jest.clearAllMocks();
  axios.get.mockImplementation((url) => {
    if (url.endsWith("/eligible-approvers")) return ok([wm, fm, other, hr]);
    if (url.endsWith("/approvers")) {
      return ok([
        { ...hr, pendingApprovals: 4, departments: [], level2: true },
        { ...wm, pendingApprovals: 0, departments: ["waste_management_dep"], level2: false },
      ]);
    }
    if (url.endsWith("/preview")) return ok({ route: "department", approvers: [{ ...wm, level: 1 }, { ...hr, level: 2 }] });
    return ok(settings);
  });
});

const editor = () => screen.findByRole("region", { name: "Waste Management approvers" });

describe("Approval settings page", () => {
  it("is for global admins only (Director excluded)", () => {
    expect(ROUTE_ROLES["approval-settings"]).toEqual(["global_admin"]);
  });

  it("lists departments with their warnings and opens the first one with today's approvers", async () => {
    render(<ApprovalSettingsPage />);
    const list = await screen.findByRole("list", { name: "Departments" });
    expect(within(list).getByText("Waste Management")).toBeInTheDocument();
    expect(within(list).getAllByText(/1 warning/)).toHaveLength(2);

    const region = await editor();
    const chosen = within(region).getByRole("list", { name: "Chosen approvers" });
    expect(within(chosen).getByText("Wm Manager")).toBeInTheDocument();
    expect(within(chosen).getByText("Fac Manager")).toBeInTheDocument();
    expect(within(region).getByText("Uses role-based routing (not set here yet)")).toBeInTheDocument();
  });

  it("picks from people with approval rights and saves, updating open requests", async () => {
    axios.put.mockImplementation(() => ok({
      change: "added Other Approver",
      openRequests: { updated: 2, unchanged: 0, skipped: [{ orderNumber: "PO-9", reason: "everyone the rules name has already approved it; chain left as is" }], failed: [] },
    }));
    render(<ApprovalSettingsPage />);
    const region = await editor();

    // Already-chosen people are not offered again
    const matches = await within(region).findByRole("list", { name: "Matching approvers" });
    await waitFor(() => expect(within(matches).getByText("Other Approver")).toBeInTheDocument());
    expect(within(matches).queryByText("Wm Manager")).not.toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/eligible-approvers$/), expect.objectContaining({ params: { search: "" } }));

    fireEvent.click(within(region).getByRole("button", { name: "Remove Fac Manager" }));
    fireEvent.click(within(matches).getByRole("button", { name: "Add Other Approver" }));
    fireEvent.click(within(region).getByRole("button", { name: "Save" }));

    const confirm = within(region).getByRole("alertdialog", { name: "Confirm change" });
    expect(confirm).toHaveTextContent("the 3 open request(s) in this department");
    fireEvent.click(within(confirm).getByRole("button", { name: "Yes, save" }));

    await waitFor(() => expect(axios.put).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v2\/approval-settings\/departments\/waste_management_dep$/),
      {
        approvers: ["u-wm", "u-other"],
        exceptions: [{ requesterRole: "Waste Management Manager", approverRole: "Facility Manager" }],
        extraSteps: [],
      },
      expect.anything(),
    ));
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("2 updated");
    expect(status).toHaveTextContent("PO-9");
    expect(toast.success).toHaveBeenCalled();
  });

  it("adds extra steps (one approval each), keeps the saved ones, and stops at 6 steps", async () => {
    axios.get.mockImplementation((url) => {
      if (url.endsWith("/eligible-approvers")) return ok([wm, fm, other, hr]);
      return ok({
        ...settings,
        departments: [{
          ...settings.departments[0], hasRule: true, maxExtraSteps: 4,
          extraSteps: [{ level: 3, approvers: [hr] }],
        }],
      });
    });
    axios.put.mockImplementation(() => ok({ openRequests: { updated: 1, unchanged: 2, skipped: [], failed: [] } }));
    render(<ApprovalSettingsPage />);
    const region = await editor();

    const stepList = within(region).getByRole("list", { name: "Extra steps" });
    expect(within(stepList).getByRole("listitem", { name: "Step 3" })).toHaveTextContent("Hr Person");
    expect(within(region).getByRole("button", { name: "Save" })).toBeDisabled(); // nothing changed yet

    // New step 4: empty until someone is added, so it cannot be saved
    fireEvent.click(within(region).getByRole("button", { name: "Add a step" }));
    const step4 = within(stepList).getByRole("listitem", { name: "Step 4" });
    expect(step4).toHaveTextContent("one approval is enough");
    expect(within(region).getByRole("button", { name: "Save" })).toBeDisabled();
    const matches = await within(step4).findByRole("list", { name: "Matching approvers" });
    await waitFor(() => expect(within(matches).getByText("Fac Manager")).toBeInTheDocument());
    fireEvent.click(within(matches).getByRole("button", { name: "Add Fac Manager" }));

    // Steps 5 and 6 reach the limit
    fireEvent.click(within(region).getByRole("button", { name: "Add a step" }));
    fireEvent.click(within(region).getByRole("button", { name: "Add a step" }));
    expect(within(region).queryByRole("button", { name: "Add a step" })).not.toBeInTheDocument();
    expect(within(region).getByText("Maximum of 6 steps reached.")).toBeInTheDocument();
    fireEvent.click(within(region).getByRole("button", { name: "Remove step 6" }));
    fireEvent.click(within(region).getByRole("button", { name: "Remove step 5" }));

    fireEvent.click(within(region).getByRole("button", { name: "Save" }));
    fireEvent.click(within(region).getByRole("button", { name: "Yes, save" }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledWith(
      expect.stringMatching(/departments\/waste_management_dep$/),
      expect.objectContaining({ extraSteps: [{ approvers: ["u-hr"] }, { approvers: ["u-fm"] }] }),
      expect.anything(),
    ));
  });

  it("shows the server's reason when a save is refused", async () => {
    axios.put.mockImplementation(() => Promise.reject({ response: { status: 400, data: { message: "These people do not have approval rights: No Rights" } } }));
    render(<ApprovalSettingsPage />);
    const region = await editor();
    fireEvent.click(within(region).getByRole("button", { name: "Save" }));
    fireEvent.click(within(region).getByRole("button", { name: "Yes, save" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("These people do not have approval rights: No Rights"));
  });

  it("adds an exception and previews who a request goes to", async () => {
    render(<ApprovalSettingsPage />);
    const region = await editor();

    fireEvent.change(within(region).getByLabelText("Requester role"), { target: { value: "staff" } });
    fireEvent.change(within(region).getByLabelText("Approver role"), { target: { value: "human_resources" } });
    fireEvent.click(within(region).getByRole("button", { name: "Add exception" }));
    expect(within(within(region).getByRole("list", { name: "Exceptions" })).getAllByRole("listitem")).toHaveLength(2);

    fireEvent.click(within(region).getByRole("button", { name: "Who would a new request go to?" }));
    const preview = await within(region).findByLabelText("Preview");
    expect(preview).toHaveTextContent("Level 1: Wm Manager");
    expect(preview).toHaveTextContent("Level 2: Hr Person");
  });

  it("saves the company-wide Level 2 list", async () => {
    axios.put.mockImplementation(() => ok({ openRequests: { updated: 5, unchanged: 1, skipped: [], failed: [] } }));
    render(<ApprovalSettingsPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "Level 2" }));
    const region = await screen.findByRole("region", { name: "Level 2 reviewers" });
    expect(within(region).queryByText("Exceptions")).not.toBeInTheDocument();

    fireEvent.click(within(region).getByRole("button", { name: "Save" }));
    expect(within(region).getByRole("alertdialog")).toHaveTextContent("open requests in every department");
    fireEvent.click(within(region).getByRole("button", { name: "Yes, save" }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledWith(expect.stringMatching(/\/level2$/), { approvers: ["u-hr"] }, expect.anything()));
    expect(await screen.findByRole("status")).toHaveTextContent("5 updated");
  });

  it("imports the current setup", async () => {
    axios.post.mockImplementation(() => ok({ created: ["waste_management_dep", "__company_level2__"] }));
    render(<ApprovalSettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Import current setup" }));
    await waitFor(() => expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/import$/), {}, expect.anything()));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Saved current routing for 2 rule(s)"));
  });

  it("reassigns someone's pending approvals to a person with approval rights", async () => {
    axios.post.mockImplementation(() => ok({ reassigned: 3, removedDuplicate: 1, skipped: [] }));
    render(<ApprovalSettingsPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "Approvers" }));

    expect(await screen.findByRole("button", { name: "Reassign Wm Manager's pending approvals" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Reassign Hr Person's pending approvals" }));

    const dialog = screen.getByRole("dialog", { name: "Reassign pending approvals" });
    const matches = within(dialog).getByRole("list", { name: "Matching approvers" });
    await waitFor(() => expect(within(matches).getByText("Fac Manager")).toBeInTheDocument());
    expect(within(matches).queryByText("Hr Person")).not.toBeInTheDocument();
    fireEvent.click(within(matches).getByRole("button", { name: "Add Fac Manager" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Reassign" }));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/approvers\/u-hr\/reassign$/), { toUserId: "u-fm" }, expect.anything(),
    ));
    expect(await screen.findByRole("status")).toHaveTextContent("3 moved");
  });
});
