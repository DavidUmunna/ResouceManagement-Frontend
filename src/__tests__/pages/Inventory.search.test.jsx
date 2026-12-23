import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import InventoryManagement from "../../pages/inventorymanagement/Inventorymanagement";

// Stable object: a new one per render would re-run effects that depend on it
const mockUser = { user: { userId: "u1", name: "Store Keeper", role: "admin", Department: "Administration" } };
jest.mock("../../components/usercontext", () => ({ useUser: () => mockUser }));

const CATEGORIES = [{ _id: 1, name: "HSE_materials" }, { _id: 4, name: "Office_items" }];
const GLOVES = { _id: "g", name: "Gloves", category: "HSE_materials", sku: "GLO-1", quantity: 5 };
const PAPER = { _id: "p", name: "A4 Paper", category: "Office_items", sku: "A4P-1", quantity: 9 };

// The list requests the table sends, newest last
const listCalls = () =>
  axios.get.mock.calls.filter(([url]) => /\/inventory\/Administration$/.test(url)).map(([, config]) => config.params);

beforeEach(() => {
  jest.clearAllMocks();
  axios.get.mockImplementation((url, config) => {
    if (url.endsWith("/inventory/categories")) return Promise.resolve({ data: { data: { categories: CATEGORIES } } });
    if (url.endsWith("/inventory/activities")) return Promise.resolve({ data: { data: [] } });
    // A stand-in for the server's search
    const search = config?.params?.search?.toLowerCase();
    const data = search ? [GLOVES, PAPER].filter((i) => i.name.toLowerCase().includes(search)) : [GLOVES, PAPER];
    return Promise.resolve({ data: { data, Pagination: { page: 1, limit: 10, total: data.length } } });
  });
});

test("the search box asks the server, so it finds items on every page, and starts again at page 1", async () => {
  render(<InventoryManagement onInventoryChange={jest.fn()} />);
  await screen.findByText("A4 Paper");
  expect(listCalls()[0]).toEqual({ page: 1, limit: 10 });

  fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: "  glov " } });

  await waitFor(() => expect(listCalls().at(-1)).toEqual({ page: 1, limit: 10, search: "glov" }));
  await waitFor(() => expect(screen.queryByText("A4 Paper")).not.toBeInTheDocument());
  expect(screen.getByText("Gloves")).toBeInTheDocument();
});

test("the category is sent to the server too", async () => {
  render(<InventoryManagement onInventoryChange={jest.fn()} />);
  await screen.findByText("Gloves");

  fireEvent.change(screen.getByRole("combobox", { name: "Filter by category" }), { target: { value: "Office_items" } });

  await waitFor(() => expect(listCalls().at(-1)).toEqual({ page: 1, limit: 10, category: "Office_items" }));
});

test("says when nothing matches the search", async () => {
  render(<InventoryManagement onInventoryChange={jest.fn()} />);
  await screen.findByText("Gloves");

  fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: "helmet" } });

  expect(await screen.findByText("No items match your search")).toBeInTheDocument();
});
