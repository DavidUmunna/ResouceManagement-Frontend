import React from "react";
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import axios from "axios";
import InventoryLogs from "../../../pages/inventorymanagement/inventory_logs";

jest.mock("axios");
jest.mock("../../../components/usercontext", () => ({
  useUser: () => ({ user: { role: "admin", Department: "Administration" } }),
}));
jest.mock("../../../components/env", () => ({ isProd: false }));
jest.mock("../../../pages/inventorymanagement/inventory_logs/Excelexport", () => () => <div>export modal</div>);
jest.mock("../../../pages/inventorymanagement/inventory_logs/PrintReport", () => jest.fn());
const printReport = require("../../../pages/inventorymanagement/inventory_logs/PrintReport");

const CATEGORIES = [
  { _id: 1, name: "procurement_items" }, { _id: 2, name: "lab_items" },
  { _id: 3, name: "HSE_materials" }, { _id: 4, name: "Office_items" },
];
const ITEMS = [
  { _id: "i1", name: "Gloves", sku: "GLO-1", category: "HSE_materials", quantity: 10 },
  { _id: "i2", name: "A4 Paper", sku: "A4P-1", category: "Office_items", quantity: 5 },
];
const LOGS = [
  { _id: "l1", Staff_Name: "Ada", Department: "HSE_dep", inventory_item: "Gloves", item: "i1", quantity: 2,
    purpose: "Site", status: "pending", category: "HSE_materials", createdAt: "2026-12-01T10:00:00.000Z" },
  { _id: "l2", Staff_Name: "Ben", inventory_item: "Old typed thing", quantity: 1,
    status: undefined, category: "Office_items", createdAt: "not a date" },
];

beforeEach(() => {
  jest.clearAllMocks();
  axios.get.mockImplementation((url) => {
    if (url.endsWith("/inventorylogs/categories")) return Promise.resolve({ data: { data: { categories: CATEGORIES } } });
    if (url.endsWith("/inventorylogs/items")) return Promise.resolve({ data: { data: ITEMS } });
    return Promise.resolve({ data: { data: LOGS, Pagination: { page: 1, limit: 10, total: 2, totalPages: 1 } } });
  });
  axios.post.mockResolvedValue({ data: { success: true } });
});

const logCalls = () => axios.get.mock.calls.filter(([url]) => url.includes("/inventorylogs/Administration"));

test("renders logs, survives a missing status and a bad date, and never prints on its own", async () => {
  render(<InventoryLogs />);
  expect(await screen.findByText("Ada")).toBeInTheDocument();
  expect(screen.getByText("Old typed thing")).toBeInTheDocument();
  const table = screen.getByRole("table");
  expect(within(table).getByText("Pending")).toBeInTheDocument();
  expect(within(table).getAllByText("—").length).toBeGreaterThan(0);
  expect(screen.getAllByRole("button", { name: "Edit log" })).toHaveLength(2);
  expect(printReport).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Print Report" }));
  expect(printReport).toHaveBeenCalledWith(LOGS);
});

test("an admin gets every category and an All option", async () => {
  render(<InventoryLogs />);
  const filter = await screen.findByRole("combobox", { name: "Filter by category" });
  const options = within(filter).getAllByRole("option").map((o) => o.value);
  expect(options).toEqual(["All", "procurement_items", "lab_items", "HSE_materials", "Office_items"]);
});

test("filters are sent to the server and restart at page 1", async () => {
  render(<InventoryLogs />);
  await screen.findByText("Ada");
  fireEvent.change(screen.getByRole("combobox", { name: "Filter by status" }), { target: { value: "returned" } });
  await waitFor(() => {
    const [, config] = logCalls().at(-1);
    expect(config.params).toMatchObject({ page: 1, status: "returned" });
  });
});

test("the item is picked from inventory and fills in the category", async () => {
  render(<InventoryLogs />);
  await screen.findByText("Ada");
  fireEvent.click(screen.getByRole("button", { name: /add log/i }));

  const itemSelect = screen.getByRole("combobox", { name: /^item/i });
  expect(within(itemSelect).getByRole("option", { name: /Gloves \(GLO-1\) · 10 in stock/ })).toBeInTheDocument();
  fireEvent.change(itemSelect, { target: { value: "i2" } });
  expect(screen.getByRole("combobox", { name: "Category" })).toHaveValue("Office_items");

  fireEvent.change(screen.getByRole("textbox", { name: /person name/i }), { target: { value: "Cy" } });
  fireEvent.change(screen.getByRole("spinbutton", { name: /quantity/i }), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Add Record" }));

  await waitFor(() => expect(axios.post).toHaveBeenCalled());
  expect(axios.post.mock.calls[0][1]).toMatchObject({ item: "i2", inventory_item: "A4 Paper", category: "Office_items" });
  await waitFor(() => expect(screen.queryByRole("button", { name: "Add Record" })).not.toBeInTheDocument());
});

test("a server error is shown on the form and keeps it open", async () => {
  axios.post.mockRejectedValue({ response: { status: 400, data: { message: "Pick an item from the inventory list" } } });
  render(<InventoryLogs />);
  await screen.findByText("Ada");
  fireEvent.click(screen.getByRole("button", { name: /add log/i }));
  fireEvent.change(screen.getByRole("combobox", { name: /^item/i }), { target: { value: "i1" } });
  fireEvent.change(screen.getByRole("textbox", { name: /person name/i }), { target: { value: "Cy" } });
  fireEvent.change(screen.getByRole("spinbutton", { name: /quantity/i }), { target: { value: "1" } });
  fireEvent.click(screen.getByRole("button", { name: "Add Record" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Pick an item from the inventory list");
  expect(screen.getByRole("button", { name: "Add Record" })).toBeInTheDocument();
});

test("editing an older typed-by-hand log keeps its name until an item is picked", async () => {
  render(<InventoryLogs />);
  await screen.findByText("Ben");
  fireEvent.click(screen.getAllByRole("button", { name: "Edit log" })[1]);
  const itemSelect = screen.getByRole("combobox", { name: /^item/i });
  expect(itemSelect).not.toBeRequired();
  expect(within(itemSelect).getByRole("option", { name: /Old typed thing \(typed by hand/ })).toBeInTheDocument();
});
