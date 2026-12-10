import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import axios from "axios";
import InventoryManagement from "../../pages/inventorymanagement/Inventorymanagement";

jest.mock("../../components/usercontext", () => ({
  useUser: () => ({ user: { userId: "u1", name: "Store Keeper", Department: "HSE_dep" } }),
}));

const ITEM = { _id: "item-1", name: "Gloves", category: "HSE_materials", sku: "GLO-1", quantity: 5 };

const deferred = () => {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
};

const putBodies = () => axios.put.mock.calls.map(([, body]) => body.quantity);
const reply = (quantity) => ({ data: { data: { ...ITEM, quantity } } });

async function renderInventory() {
  const onInventoryChange = jest.fn();
  render(<InventoryManagement onInventoryChange={onInventoryChange} />);
  const box = await screen.findByLabelText("Quantity of Gloves");
  return {
    onInventoryChange,
    box,
    plus: screen.getByTitle("Add one"),
    minus: screen.getByTitle("Remove one"),
  };
}

const saveButton = () => screen.queryByRole("button", { name: /^(add|remove) \d+$|saving/i });

beforeEach(() => {
  jest.clearAllMocks();
  axios.get.mockImplementation((url) => {
    if (url.endsWith("/inventory/categories")) return Promise.resolve({ data: { data: { categories: [] } } });
    if (url.endsWith("/inventory/activities")) return Promise.resolve({ data: { data: [] } });
    return Promise.resolve({ data: { data: [ITEM], Pagination: { page: 1, limit: 10, total: 1 } } });
  });
});

describe("Inventory quantity: confirm with an Add/Remove button", () => {
  it("shows no save button while the box matches stock", async () => {
    await renderInventory();
    expect(saveButton()).toBeNull();
  });

  it("typing a higher number shows 'Add 4'; clicking away saves nothing", async () => {
    const { box } = await renderInventory();

    fireEvent.change(box, { target: { value: "9" } });
    fireEvent.blur(box);

    expect(screen.getByRole("button", { name: "Add 4" })).toBeInTheDocument();
    expect(axios.put).not.toHaveBeenCalled();
  });

  it("clicking 'Add 4' sends +4 once, refreshes the log and hides the button", async () => {
    axios.put.mockResolvedValueOnce(reply(9));
    const { box, onInventoryChange } = await renderInventory();

    fireEvent.change(box, { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Add 4" }));

    await waitFor(() => expect(onInventoryChange).toHaveBeenCalledTimes(1));
    expect(putBodies()).toEqual([4]);
    expect(box).toHaveValue(9);
    expect(saveButton()).toBeNull();
  });

  it("typing a lower number shows 'Remove 3' and sends -3", async () => {
    axios.put.mockResolvedValueOnce(reply(2));
    const { box } = await renderInventory();

    fireEvent.change(box, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove 3" }));

    await waitFor(() => expect(box).toHaveValue(2));
    expect(putBodies()).toEqual([-3]);
  });

  it("+ and − only change the box; the button totals them into one change", async () => {
    axios.put.mockResolvedValueOnce(reply(10));
    const { box, plus, minus } = await renderInventory();

    fireEvent.click(plus);
    fireEvent.click(plus);
    expect(box).toHaveValue(7);
    expect(screen.getByRole("button", { name: "Add 2" })).toBeInTheDocument();

    fireEvent.click(minus);
    expect(screen.getByRole("button", { name: "Add 1" })).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "9" } });
    fireEvent.click(plus);
    expect(screen.getByRole("button", { name: "Add 5" })).toBeInTheDocument();
    expect(axios.put).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Add 5" }));
    await waitFor(() => expect(box).toHaveValue(10));
    expect(putBodies()).toEqual([5]);
  });

  it("Enter saves and Esc cancels", async () => {
    axios.put.mockResolvedValueOnce(reply(9));
    const { box } = await renderInventory();

    fireEvent.change(box, { target: { value: "1" } });
    fireEvent.keyDown(box, { key: "Escape" });
    expect(box).toHaveValue(5);
    expect(saveButton()).toBeNull();

    fireEvent.change(box, { target: { value: "9" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(box).toHaveValue(9));
    expect(putBodies()).toEqual([4]);
  });

  it("✕ puts the box back to the stock without saving", async () => {
    const { box } = await renderInventory();

    fireEvent.change(box, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel change to Gloves" }));

    expect(box).toHaveValue(5);
    expect(saveButton()).toBeNull();
    expect(axios.put).not.toHaveBeenCalled();
  });

  it("double-clicking the button, or Enter then click, sends the change once", async () => {
    const pending = deferred();
    axios.put.mockReturnValueOnce(pending.promise);
    const { box } = await renderInventory();

    fireEvent.change(box, { target: { value: "9" } });
    const btn = screen.getByRole("button", { name: "Add 4" });
    fireEvent.keyDown(box, { key: "Enter" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();

    await act(async () => pending.resolve(reply(9)));
    await waitFor(() => expect(box).toHaveValue(9));
    expect(putBodies()).toEqual([4]);
  });

  it("an empty box offers no save and never wipes stock", async () => {
    const { box } = await renderInventory();

    fireEvent.change(box, { target: { value: "" } });
    fireEvent.blur(box);
    fireEvent.keyDown(box, { key: "Enter" });

    expect(saveButton()).toBeNull();
    expect(axios.put).not.toHaveBeenCalled();
  });

  it("− is disabled once the box reaches 0", async () => {
    const { box, minus } = await renderInventory();

    fireEvent.change(box, { target: { value: "0" } });
    expect(minus).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove 5" })).toBeInTheDocument();
  });

  it("a failed save keeps the typed number and shows an error so it can be retried", async () => {
    axios.put.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(reply(9));
    const { box } = await renderInventory();

    fireEvent.change(box, { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Add 4" }));

    expect(await screen.findByText(/couldn't save the quantity for gloves/i)).toBeInTheDocument();
    expect(box).toHaveValue(9);

    fireEvent.click(screen.getByRole("button", { name: "Add 4" }));
    await waitFor(() => expect(screen.queryByText(/couldn't save/i)).toBeNull());
    expect(putBodies()).toEqual([4, 4]);
  });
});
