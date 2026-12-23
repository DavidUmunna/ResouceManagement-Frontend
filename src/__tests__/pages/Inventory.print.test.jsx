import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import InventoryManagement from "../../pages/inventorymanagement/Inventorymanagement";

// Stable object: a new one per render would re-run effects that depend on it
const mockUser = { user: { userId: "u1", name: "Store Keeper", Department: "HSE_dep" } };
jest.mock("../../components/usercontext", () => ({ useUser: () => mockUser }));

const item = (id, name, extra = {}) => ({ _id: id, name, category: "HSE_materials", sku: `SKU-${id}`, quantity: 5, ...extra });

// What the table loads on screen (one page)
const SCREEN_PAGE = [item("s1", "Gloves")];
// What the printout loads: pages of 1000-at-a-time requests
let printPages;

// A stand-in for the browser's print window that records what is written into it
function fakePrintWindow({ logoLoaded = true } = {}) {
  const writes = [];
  const logo = { complete: logoLoaded };
  return {
    writes,
    logo,
    report: () => writes[writes.length - 1],
    document: {
      open: jest.fn(),
      write: jest.fn((html) => writes.push(html)),
      close: jest.fn(),
      getElementById: jest.fn(() => logo),
    },
    addEventListener: jest.fn(),
    focus: jest.fn(),
    print: jest.fn(),
    close: jest.fn(),
  };
}

const printRequests = () =>
  axios.get.mock.calls.filter(([, config]) => config?.params?.limit === 1000).map(([url, config]) => ({ url, ...config }));

async function showInventoryPage() {
  render(<InventoryManagement onInventoryChange={jest.fn()} />);
  await screen.findByText("Gloves");
  return screen.getByRole("button", { name: "Print stock" });
}

beforeEach(() => {
  jest.clearAllMocks();
  printPages = [
    { data: [item("a", "Safety boots", { quantity: 12 }), item("b", "Helmets", { category: "Office_items", quantity: 3 })], Pagination: { page: 1, hasNextPage: true } },
    { data: [item("c", "Ear plugs", { quantity: 200, description: "Box of 50" })], Pagination: { page: 2, hasNextPage: false } },
  ];
  axios.get.mockImplementation((url, config) => {
    if (url.endsWith("/inventory/categories")) return Promise.resolve({ data: { data: { categories: [] } } });
    if (url.endsWith("/inventory/activities")) return Promise.resolve({ data: { data: [] } });
    if (config?.params?.limit === 1000) return Promise.resolve({ data: searchedPage(config.params) });
    return Promise.resolve({ data: { data: SCREEN_PAGE, Pagination: { page: 1, limit: 10, total: 1 } } });
  });
});

// The server applies the search to the printout's pages, as it does for the table
const searchedPage = ({ page, search }) => {
  const result = printPages[page - 1];
  if (!search) return result;
  return { ...result, data: result.data.filter((i) => i.name.toLowerCase().includes(search.toLowerCase())) };
};

afterEach(() => {
  window.open.mockRestore?.();
});

describe("Inventory: Print stock", () => {
  it("prints every item in the department, not just the page on screen, on company letterhead", async () => {
    const win = fakePrintWindow();
    jest.spyOn(window, "open").mockReturnValue(win);
    const button = await showInventoryPage();

    fireEvent.click(button);
    await waitFor(() => expect(win.print).toHaveBeenCalledTimes(1));

    expect(window.open).toHaveBeenCalledTimes(1);
    expect(printRequests()).toEqual([
      expect.objectContaining({ url: expect.stringMatching(/\/inventory\/HSE_dep$/), params: { page: 1, limit: 1000 }, withCredentials: true }),
      expect.objectContaining({ params: { page: 2, limit: 1000 } }),
    ]);

    const html = win.report();
    // The tab shows the Halden mark, on the "Preparing…" page and the report (not the cached React icon)
    const tabIcon = '<link rel="icon" type="image/png" href="http://localhost/test-file-stub" />';
    expect(win.writes[0]).toContain(tabIcon);
    expect(html).toContain(tabIcon);
    expect(html).toContain('<img id="company-logo"');
    expect(html).toContain("Halden Nigeria Limited");
    expect(html).toContain("Inventory Stock Report");
    expect(html).toContain("HSE_dep");
    expect(html).toContain("by Store Keeper");
    // All three items from both pages, sorted by category then name, with a total line
    const order = ["Ear plugs", "Safety boots", "Helmets"].map((name) => html.indexOf(name));
    expect(order.every((i) => i > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain("Box of 50");
    expect(html).toContain("3 items");
    expect(html).toContain(">215<");
    // The item shown on screen is not in the printout's data, so the full list really was loaded
    expect(html).not.toContain("Gloves");
  });

  it("uses the search on screen, and says so on the paper", async () => {
    const win = fakePrintWindow();
    jest.spyOn(window, "open").mockReturnValue(win);
    const button = await showInventoryPage();

    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "boots" } });
    fireEvent.click(button);
    await waitFor(() => expect(win.print).toHaveBeenCalled());

    // Sent straight away, without waiting for the table's search to catch up
    printRequests().forEach((req) => expect(req.params).toMatchObject({ search: "boots" }));
    const html = win.report();
    expect(html).toContain("Safety boots");
    expect(html).not.toContain("Helmets");
    expect(html).not.toContain("Ear plugs");
    expect(html).toContain("1 item<");
    expect(html).toContain("“boots”");
  });

  it("waits for the logo to load before printing", async () => {
    const win = fakePrintWindow({ logoLoaded: false });
    jest.spyOn(window, "open").mockReturnValue(win);
    fireEvent.click(await showInventoryPage());

    await waitFor(() => expect(typeof win.logo.onload).toBe("function"));
    expect(win.print).not.toHaveBeenCalled();

    win.logo.onload();
    await waitFor(() => expect(win.print).toHaveBeenCalledTimes(1));
  });

  it("escapes item names so typed text cannot change the printout", async () => {
    printPages = [{ data: [item("x", '<img src=x onerror="alert(1)">')], Pagination: { page: 1, hasNextPage: false } }];
    const win = fakePrintWindow();
    jest.spyOn(window, "open").mockReturnValue(win);
    fireEvent.click(await showInventoryPage());
    await waitFor(() => expect(win.print).toHaveBeenCalled());

    expect(win.report()).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(win.report()).not.toContain('onerror="alert(1)"');
  });

  it("explains when the browser blocks the print window, without loading anything", async () => {
    jest.spyOn(window, "open").mockReturnValue(null);
    fireEvent.click(await showInventoryPage());

    expect(await screen.findByText(/blocked the print window/i)).toBeInTheDocument();
    expect(printRequests()).toEqual([]);
  });

  it("closes the window and shows an error when the stock cannot be loaded", async () => {
    const win = fakePrintWindow();
    jest.spyOn(window, "open").mockReturnValue(win);
    axios.get.mockImplementation((url, config) => {
      if (config?.params?.limit === 1000) return Promise.reject(new Error("network"));
      if (url.endsWith("/inventory/categories")) return Promise.resolve({ data: { data: { categories: [] } } });
      if (url.endsWith("/inventory/activities")) return Promise.resolve({ data: { data: [] } });
      return Promise.resolve({ data: { data: SCREEN_PAGE, Pagination: { page: 1, limit: 10, total: 1 } } });
    });
    fireEvent.click(await showInventoryPage());

    expect(await screen.findByText(/couldn't prepare the stock report/i)).toBeInTheDocument();
    expect(win.close).toHaveBeenCalled();
    expect(win.print).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Print stock" })).toBeEnabled();
  });
});
