/**
 * Regression: clicking "Add item" logged the user out.
 *
 * The backend's check-auth middleware only reads the `sessionId` cookie. The
 * create (POST) and delete (DELETE) requests sent a Bearer header from
 * localStorage instead of the cookie (no `withCredentials`), so they always
 * got a 401, and the global session interceptor redirected to /adminlogin.
 * These tests pin every inventory request to sending the cookie.
 */
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import axios from "axios";
import InventoryManagement from "../../pages/inventorymanagement/Inventorymanagement";

jest.mock("../../components/usercontext", () => ({
  useUser: () => ({ user: { userId: "u1", name: "Store Keeper", Department: "HSE_dep", role: "staff" } }),
}));

const ITEM = { _id: "item-1", name: "Gloves", category: "HSE_materials", sku: "GLO-1", quantity: 5 };
const NEW_ITEM = { _id: "item-2", name: "Boots", category: "HSE_materials", sku: "BOO-1", quantity: 3 };

// The request config is the last argument for every axios method we use.
const configOf = (call) => call[call.length - 1];

function expectCookieAuth(call) {
  const config = configOf(call);
  expect(config).toEqual(expect.objectContaining({ withCredentials: true }));
  // The old, broken requests relied on this header instead of the cookie.
  expect(config.headers?.Authorization).toBeUndefined();
}

async function renderInventory() {
  const onInventoryChange = jest.fn();
  render(<InventoryManagement onInventoryChange={onInventoryChange} />);
  await screen.findByLabelText("Quantity of Gloves");
  return { onInventoryChange };
}

async function fillAndSubmitAddForm() {
  fireEvent.click(screen.getByRole("button", { name: "Add New Item" }));
  const form = screen.getByRole("button", { name: "Add item" }).closest("form");
  fireEvent.change(within(form).getByRole("textbox"), { target: { name: "name", value: "Boots" } });
  fireEvent.change(within(form).getByRole("combobox"), { target: { name: "category", value: "HSE_materials" } });
  fireEvent.change(within(form).getByRole("spinbutton"), { target: { name: "quantity", value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem("sessionId", "stale-local-token");
  axios.get.mockImplementation((url) => {
    if (url.endsWith("/inventory/categories")) {
      return Promise.resolve({ data: { data: { categories: [{ _id: "c1", name: "HSE_materials" }] } } });
    }
    if (url.endsWith("/inventory/activities")) return Promise.resolve({ data: { data: [] } });
    return Promise.resolve({ data: { data: [ITEM], Pagination: { page: 1, limit: 10, total: 1 } } });
  });
});

afterEach(() => localStorage.clear());

describe("Inventory: requests authenticate with the session cookie", () => {
  it("Add item sends the cookie (withCredentials) and no Bearer header", async () => {
    axios.post.mockResolvedValueOnce({ data: { data: NEW_ITEM } });
    await renderInventory();

    await fillAndSubmitAddForm();

    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    const call = axios.post.mock.calls[0];
    expect(call[0]).toMatch(/\/api\/inventory$/);
    expect(call[1]).toEqual(expect.objectContaining({
      name: "Boots", category: "HSE_materials", quantity: 3, AddedBy: "u1",
    }));
    expectCookieAuth(call);
  });

  it("a successful add shows the new item, closes the form and refreshes the log", async () => {
    axios.post.mockResolvedValueOnce({ data: { data: NEW_ITEM } });
    const { onInventoryChange } = await renderInventory();

    await fillAndSubmitAddForm();

    expect(await screen.findByLabelText("Quantity of Boots")).toHaveValue(3);
    expect(screen.queryByRole("button", { name: "Add item" })).toBeNull();
    expect(onInventoryChange).toHaveBeenCalledTimes(1);
  });

  it("a failed add (401) does not crash the page or add a row", async () => {
    axios.post.mockRejectedValueOnce({ response: { status: 401, data: { message: "No session ID found" } } });
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const { onInventoryChange } = await renderInventory();

    await fillAndSubmitAddForm();

    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Quantity of Boots")).toBeNull();
    expect(screen.getByLabelText("Quantity of Gloves")).toBeInTheDocument();
    expect(onInventoryChange).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("Delete sends the cookie (withCredentials) and no Bearer header, then removes the row", async () => {
    axios.delete.mockResolvedValueOnce({ data: { success: true } });
    await renderInventory();

    fireEvent.click(screen.getByTitle("Delete"));

    await waitFor(() => expect(screen.queryByLabelText("Quantity of Gloves")).toBeNull());
    expect(axios.delete).toHaveBeenCalledTimes(1);
    expect(axios.delete.mock.calls[0][0]).toMatch(/\/api\/inventory\/item-1$/);
    expectCookieAuth(axios.delete.mock.calls[0]);
  });

  it("every write the page makes (add, save quantity, delete) sends the cookie", async () => {
    axios.post.mockResolvedValueOnce({ data: { data: NEW_ITEM } });
    axios.put.mockResolvedValueOnce({ data: { data: { ...ITEM, quantity: 9 } } });
    axios.delete.mockResolvedValueOnce({ data: { success: true } });
    await renderInventory();

    await fillAndSubmitAddForm();
    await screen.findByLabelText("Quantity of Boots");

    fireEvent.change(screen.getByLabelText("Quantity of Gloves"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Add 4" }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getAllByTitle("Delete")[0]);
    await waitFor(() => expect(axios.delete).toHaveBeenCalledTimes(1));

    [...axios.post.mock.calls, ...axios.put.mock.calls, ...axios.delete.mock.calls]
      .forEach((call) => expect(configOf(call)).toEqual(expect.objectContaining({ withCredentials: true })));
  });

  it("the page's load requests send the cookie", async () => {
    await renderInventory();

    const inventoryGets = axios.get.mock.calls.filter(([url]) => /\/api\/inventory\//.test(url));
    expect(inventoryGets.length).toBeGreaterThan(0);
    inventoryGets.forEach((call) =>
      expect(configOf(call)).toEqual(expect.objectContaining({ withCredentials: true })));
  });
});
