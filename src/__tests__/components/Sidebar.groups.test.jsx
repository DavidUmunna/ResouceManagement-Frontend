/**
 * Sidebar groups: "Tools" (AI Tools, Issues) is for everyone; "Admin" (App Monitoring,
 * Approval Settings, App Usage) is shown to global admins only.
 */
import React from "react";
import { render, screen } from "@testing-library/react";
import Sidebar from "../../components/Sidebar";

let mockUser = { role: "staff" };
jest.mock("../../components/usercontext", () => ({ useUser: () => ({ user: mockUser }) }));

const renderAs = (role) => {
  mockUser = { role };
  return render(<Sidebar isOpen onClose={() => {}} />);
};

describe("Sidebar groups", () => {
  it.each(["staff", "Visitor", "Director", "global_admin"])("shows Tools with AI Tools and Issues to %s", (role) => {
    renderAs(role);
    expect(screen.getByRole("button", { name: "Tools" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "AI Tools" })).toHaveAttribute("href", "/admin/ai-tools");
    expect(screen.getByRole("link", { name: "Issues" })).toHaveAttribute("href", "/admin/feedback");
  });

  it("shows the Admin group and its pages to global admins", () => {
    renderAs("global_admin");
    expect(screen.getByRole("button", { name: "Admin" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "App Monitoring" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Approval Settings" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "App Usage" })).toHaveAttribute("href", "/admin/usage");
  });

  it.each(["staff", "Director", "admin"])("hides the Admin group from %s", (role) => {
    renderAs(role);
    expect(screen.queryByRole("button", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "App Monitoring" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Approval Settings" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "App Usage" })).not.toBeInTheDocument();
  });

  it("no longer has the combined 'Admin & Tools' group", () => {
    renderAs("global_admin");
    expect(screen.queryByRole("button", { name: "Admin & Tools" })).not.toBeInTheDocument();
  });
});
