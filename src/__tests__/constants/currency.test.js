import { currencySymbol, formatMoney, orderAmount, orderNairaRate } from "../../constants/currency";

describe("currency helpers", () => {
  it("symbols default to naira for old or unknown orders", () => {
    expect(currencySymbol("GBP")).toBe("£");
    expect(currencySymbol(undefined)).toBe("₦");
    expect(currencySymbol("XYZ")).toBe("₦");
    expect(formatMoney(1500, "USD")).toBe("$1,500");
  });

  it("orderAmount sums price × quantity, treating a missing quantity as 1", () => {
    expect(orderAmount({ products: [{ price: 10, quantity: 3 }, { price: "5" }] })).toBe(35);
    expect(orderAmount({})).toBe(0);
  });

  it("orderNairaRate uses the rate the order kept; naira is 1; a foreign order without one is null", () => {
    expect(orderNairaRate({ currency: "NGN", nairaRate: null })).toBe(1);
    expect(orderNairaRate({})).toBe(1); // saved before currencies existed
    expect(orderNairaRate({ currency: "USD", nairaRate: 1398.6 })).toBe(1398.6);
    expect(orderNairaRate({ currency: "USD", nairaRate: null })).toBeNull();
  });
});
