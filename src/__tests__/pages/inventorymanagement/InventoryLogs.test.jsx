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

// Fills in everything the form needs, picking the given item
const fillForm = (itemId, quantity = "3") => {
  fireEvent.change(screen.getByRole("combobox", { name: /^item/i }), { target: { value: itemId } });
  fireEvent.change(screen.getByRole("textbox", { name: /person name/i }), { target: { value: "Cy" } });
  fireEvent.change(screen.getByRole("combobox", { name: /^department/i }), { target: { value: "IT" } });
  fireEvent.change(screen.getByRole("spinbutton", { name: /quantity/i }), { target: { value: quantity } });
};

test("the item is picked from inventory, grouped by its category, with no category field to fill in", async () => {
  render(<InventoryLogs />);
  await screen.findByText("Ada");
  fireEvent.click(screen.getByRole("button", { name: /add log/i }));

  const itemSelect = screen.getByRole("combobox", { name: /^item/i });
  const hse = within(itemSelect).getByRole("group", { name: "HSE materials" });
  expect(within(hse).getByRole("option", { name: /Gloves \(GLO-1\) · 10 in stock/ })).toBeInTheDocument();
  expect(within(itemSelect).getByRole("group", { name: "Office items" })).toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Category" })).not.toBeInTheDocument();

  fillForm("i2");
  fireEvent.click(screen.getByRole("button", { name: "Add Record" }));

  await waitFor(() => expect(axios.post).toHaveBeenCalled());
  const body = axios.post.mock.calls[0][1];
  expect(body).toMatchObject({ item: "i2", inventory_item: "A4 Paper", Department: "IT", quantity: "3" });
  expect(body).not.toHaveProperty("category");
  await waitFor(() => expect(screen.queryByRole("button", { name: "Add Record" })).not.toBeInTheDocument());
});

test("the department must be picked: the browser stops the form until it is", async () => {
  render(<InventoryLogs />);
  await screen.findByText("Ada");
  fireEvent.click(screen.getByRole("button", { name: /add log/i }));
  fillForm("i1");
  const department = screen.getByRole("combobox", { name: /^department/i });
  fireEvent.change(department, { target: { value: "" } });

  // A required, invalid field is what makes the browser stop the form
  // (jsdom doesn't block submitting the way a browser does)
  expect(department).toBeRequired();
  expect(department).toBeInvalid();
});

describe("CSRF token on saves and deletes", () => {
  const csrfRefusal = { response: { status: 403, data: { success: false, error: "Invalid or missing CSRF token" } } };
  const csrfCalls = () => axios.get.mock.calls.filter(([url]) => url.endsWith("/api/csrf-token"));
  const addLog = async () => {
    render(<InventoryLogs />);
    await screen.findByText("Ada");
    fireEvent.click(screen.getByRole("button", { name: /add log/i }));
    fillForm("i1");
    fireEvent.click(screen.getByRole("button", { name: "Add Record" }));
  };
  beforeEach(() => localStorage.setItem("sessionId", "still-signed-in"));
  afterEach(() => localStorage.clear());

  test("saves and deletes ask axios to send the token to the API", async () => {
    await addLog();
    await waitFor(() => expect(axios.post).toHaveBeenCalled());
    expect(axios.post.mock.calls[0][2]).toMatchObject({ withCredentials: true, withXSRFToken: true });

    axios.delete.mockResolvedValue({ data: { success: true } });
    jest.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Delete log" })[0]);
    await waitFor(() => expect(axios.delete).toHaveBeenCalled());
    expect(axios.delete.mock.calls[0][1]).toMatchObject({ withXSRFToken: true });
    window.confirm.mockRestore();
  });

  test("a refused token is fetched again and the save retried, without signing out", async () => {
    axios.post.mockRejectedValueOnce(csrfRefusal).mockResolvedValueOnce({ data: { success: true } });
    await addLog();

    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(2));
    expect(csrfCalls()).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Add Record" })).not.toBeInTheDocument());
    expect(localStorage.getItem("sessionId")).toBe("still-signed-in");
  });

  test("a refusal that persists is explained on the form, and keeps you signed in", async () => {
    axios.post.mockRejectedValue(csrfRefusal);
    await addLog();

    expect(await screen.findByRole("alert")).toHaveTextContent("refused this for security reasons");
    expect(axios.post).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem("sessionId")).toBe("still-signed-in");
    expect(screen.getByRole("button", { name: "Add Record" })).toBeInTheDocument();
  });

  test("any other 403 is shown as its message, not as a sign-out", async () => {
    axios.post.mockRejectedValue({ response: { status: 403, data: { message: "You can't log items for this department" } } });
    await addLog();

    expect(await screen.findByRole("alert")).toHaveTextContent("You can't log items for this department");
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("sessionId")).toBe("still-signed-in");
  });
});

test("Enter in Find item searches, it does not save the form", async () => {
  render(<InventoryLogs />);
  await screen.findByText("Ada");
  fireEvent.click(screen.getByRole("button", { name: /add log/i }));
  fillForm("i1");
  const find = screen.getByRole("searchbox", { name: "Find item" });

  // fireEvent returns false when the key's default action (submitting) was cancelled
  expect(fireEvent.keyDown(find, { key: "Enter" })).toBe(false);
  expect(axios.post).not.toHaveBeenCalled();
});

test("a server error is shown on the form and keeps it open", async () => {
  axios.post.mockRejectedValue({ response: { status: 400, data: { message: "Pick an item from the inventory list" } } });
  render(<InventoryLogs />);
  await screen.findByText("Ada");
  fireEvent.click(screen.getByRole("button", { name: /add log/i }));
  fillForm("i1", "1");
  fireEvent.click(screen.getByRole("button", { name: "Add Record" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Pick an item from the inventory list");
  expect(screen.getByRole("button", { name: "Add Record" })).toBeInTheDocument();
});

describe("stock and the item picker", () => {
  const itemCalls = () => axios.get.mock.calls.filter(([url]) => url.endsWith("/inventorylogs/items"));
  const openForm = async () => {
    render(<InventoryLogs />);
    await screen.findByText("Ada");
    fireEvent.click(screen.getByRole("button", { name: /add log/i }));
  };
  const itemOptions = () =>
    within(screen.getByRole("combobox", { name: /^item/i })).getAllByRole("option").map((o) => o.textContent);

  test("Find item narrows the list by name or SKU, keeping the picked item", async () => {
    await openForm();
    const find = screen.getByRole("searchbox", { name: "Find item" });

    fireEvent.change(find, { target: { value: "a4p" } });
    expect(itemOptions()).toEqual(["Select an item from inventory", "A4 Paper (A4P-1) · 5 in stock"]);

    fireEvent.change(screen.getByRole("combobox", { name: /^item/i }), { target: { value: "i2" } });
    fireEvent.change(find, { target: { value: "glo" } });
    // A4 Paper doesn't match "glo" but stays, because it is the one picked
    expect(itemOptions()).toEqual([
      "Select an item from inventory", "Gloves (GLO-1) · 10 in stock", "A4 Paper (A4P-1) · 5 in stock",
    ]);
    expect(screen.getByRole("combobox", { name: /^item/i })).toHaveValue("i2");
  });

  test("says when no item matches", async () => {
    await openForm();
    fireEvent.change(screen.getByRole("searchbox", { name: "Find item" }), { target: { value: "helmet" } });
    expect(screen.getByText("No items match “helmet”.")).toBeInTheDocument();
  });

  test("shows the stock of the picked item, and saving reloads it", async () => {
    await openForm();
    fillForm("i1");
    expect(screen.getByRole("spinbutton", { name: /quantity/i }))
      .toHaveAccessibleDescription("10 in stock. Saving takes them off the stock.");
    const before = itemCalls().length;
    fireEvent.click(screen.getByRole("button", { name: "Add Record" }));

    await waitFor(() => expect(itemCalls().length).toBe(before + 1));
  });

  test("editing a log counts what it already holds", async () => {
    const tracked = { ...LOGS[0], stockTaken: 2 };
    axios.get.mockImplementation((url) => {
      if (url.endsWith("/inventorylogs/categories")) return Promise.resolve({ data: { data: { categories: CATEGORIES } } });
      if (url.endsWith("/inventorylogs/items")) return Promise.resolve({ data: { data: ITEMS } });
      return Promise.resolve({ data: { data: [tracked], Pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } } });
    });
    render(<InventoryLogs />);
    await screen.findByText("Ada");
    fireEvent.click(screen.getByRole("button", { name: "Edit log" }));
    const quantity = screen.getByRole("spinbutton", { name: /quantity/i });
    expect(quantity).toHaveAccessibleDescription("10 in stock, plus the 2 this log already has.");

    fireEvent.change(screen.getByRole("combobox", { name: /^status/i }), { target: { value: "returned" } });
    expect(quantity).toHaveAccessibleDescription("Saving puts the 2 back into stock.");
  });

  test("an older log says it won't change the stock", async () => {
    render(<InventoryLogs />);
    await screen.findByText("Ada");
    fireEvent.click(screen.getAllByRole("button", { name: "Edit log" })[0]);
    expect(screen.getByRole("spinbutton", { name: /quantity/i }))
      .toHaveAccessibleDescription(/older than the stock link, so saving it won't change the stock/);
  });

  test("deleting warns that the items go back into stock, then reloads the stock", async () => {
    const tracked = { ...LOGS[0], stockTaken: 2 };
    axios.get.mockImplementation((url) => {
      if (url.endsWith("/inventorylogs/categories")) return Promise.resolve({ data: { data: { categories: CATEGORIES } } });
      if (url.endsWith("/inventorylogs/items")) return Promise.resolve({ data: { data: ITEMS } });
      return Promise.resolve({ data: { data: [tracked], Pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } } });
    });
    axios.delete.mockResolvedValue({ data: { success: true } });
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    render(<InventoryLogs />);
    await screen.findByText("Ada");
    const before = itemCalls().length;

    fireEvent.click(screen.getByRole("button", { name: "Delete log" }));

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("The 2 Gloves it gave out will go back into stock."));
    await waitFor(() => expect(itemCalls().length).toBe(before + 1));
    confirm.mockRestore();
  });
});

test("editing an older typed-by-hand log keeps its name until an item is picked", async () => {
  render(<InventoryLogs />);
  await screen.findByText("Ben");
  fireEvent.click(screen.getAllByRole("button", { name: "Edit log" })[1]);
  const itemSelect = screen.getByRole("combobox", { name: /^item/i });
  expect(itemSelect).not.toBeRequired();
  expect(within(itemSelect).getByRole("option", { name: /Old typed thing \(typed by hand/ })).toBeInTheDocument();
});
