// Currencies a purchase request can be priced in. One currency per request.
// Must match constants/currency.constants.js in the backend.
// Orders created before currencies existed have none stored and are naira.
export const CURRENCIES = [
  { code: 'NGN', symbol: '₦', name: 'Naira' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan' },
];

export const DEFAULT_CURRENCY = 'NGN';

// Symbol for an order's currency; unknown or missing means naira.
export const currencySymbol = (code) =>
  (CURRENCIES.find((c) => c.code === code) || CURRENCIES[0]).symbol;

// e.g. formatMoney(1500, 'USD') → "$1,500"
export const formatMoney = (amount, code) =>
  `${currencySymbol(code)}${Number(amount || 0).toLocaleString()}`;

// An order's total in its own currency: sum of price × quantity (quantity 1 if missing)
export const orderAmount = (order) =>
  (order?.products || []).reduce((s, p) => s + (Number(p.price) || 0) * (Number(p.quantity) || 1), 0);

// Naira per 1 unit of an order's currency, from the rate the order kept on the
// day it was made (the backend never changes it). 1 for naira; null if a
// non-naira order has no rate yet (the backend's daily check fills it in).
export const orderNairaRate = (order) => {
  if (!order?.currency || order.currency === DEFAULT_CURRENCY) return 1;
  return Number.isFinite(order?.nairaRate) ? order.nairaRate : null;
};
