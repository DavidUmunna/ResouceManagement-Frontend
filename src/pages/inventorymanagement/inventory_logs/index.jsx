/*eslint-disable react-hooks/exhaustive-deps */
import * as Sentry from '@sentry/react';
import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import axios from "axios"
import { Pencil, Trash2 } from 'lucide-react';
import { useUser } from '../../../components/usercontext';
import PaginationControls from '../../../components/Paginationcontrols';
import IconAction from '../../../components/IconAction';
import { FiPlus } from 'react-icons/fi';
import printReport from './PrintReport';
import CategorySelect from '../Category_select';
import { categoriesFor } from '../categoryAccess';
import ExcelExport from './Excelexport';
import { isProd } from '../../../components/env';

const API_URL = `${process.env.REACT_APP_API_URL}/api`;
// withXSRFToken: the server checks a CSRF token on log saves and deletes,
// and axios only sends it (the XSRF-TOKEN cookie, as the X-XSRF-TOKEN
// header) to another origin when told to. The API runs on another origin.
const REQUEST = { withCredentials: true, withXSRFToken: true, headers: { "ngrok-skip-browser-warning": "true" } };

// The server refused a save or delete because the CSRF token was missing or stale.
const isCsrfRefusal = (err) => err.response?.status === 403 && /csrf/i.test(err.response?.data?.error || '');

const CSRF_MESSAGE = 'The server refused this for security reasons. Reload the page and try again.';

// What went wrong, in words the person can act on.
const errorMessage = (err, fallback) =>
  isCsrfRefusal(err) ? CSRF_MESSAGE : err.response?.data?.message || err.response?.data?.error || fallback;

// Sends a save or delete; if the CSRF token was refused, fetches a fresh
// one and tries once more.
const withCsrfRetry = async (send) => {
  try {
    return await send();
  } catch (err) {
    if (!isCsrfRefusal(err)) throw err;
    await axios.get(`${API_URL}/csrf-token`, REQUEST);
    return send();
  }
};

// No category: a log takes it from the item picked (the server copies it).
const EMPTY_FORM = {
  Staff_Name: '',
  item: '',
  inventory_item: '',
  quantity: '',
  purpose: '',
  status: 'pending',
  Department: '',
};

// "HSE_materials" -> "HSE materials", for the item list's group headings
const categoryLabel = (name) => (name || 'Other').replace(/_/g, ' ');

// Values must match the Department enum in the backend's inventory_logs model.
const DEPARTMENTS = [
  ['waste_management_dep', 'Waste Management'],
  ['PVT', 'PVT'],
  ['Environmental_lab_dep', 'Environmental Lab'],
  ['accounts_dep', 'Accounts'],
  ['Human resources', 'Human Resources'],
  ['IT', 'Information Technology'],
  ['Administration', 'Administration'],
  ['Procurement_department', 'Procurement Department'],
  ['HSE_dep', 'QHSE Department'],
  ['Contracts_Department', 'Contracts Department'],
  ['BD_Department', 'Business Development Department'],
  ['Engineering_Department', 'Engineering Department'],
];

const STATUS_CLASS = {
  pending: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  returned: 'bg-blue-100 text-blue-800',
};

const INPUT = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500';
const LABEL = 'block text-sm font-medium text-gray-700 mb-1';
const COLUMNS = ['Date/Time', 'Person', 'Department', 'Item', 'Quantity', 'Purpose', 'Status', 'Category', 'Actions'];

const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '—');

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : format(date, 'MMM dd, yyyy HH:mm');
};

const InventoryLogs = () => {
  const { user } = useUser();

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [ShowForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 });
  // Only the first load replaces the page with a spinner; later refreshes
  // keep the table (and any open form) on screen.
  const [initialLoading, setInitialLoading] = useState(true);
  const [Error, setError] = useState("");

  const [categories, setcategories] = useState([]);
  // Items from inventory management that a log can be recorded against.
  const [inventoryItems, setInventoryItems] = useState([]);
  // Narrows the form's item list by name or SKU.
  const [itemSearch, setItemSearch] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [showmodal, setshowmodal] = useState(false);

  // Only a 401 means the session is over. A 403 is a refusal (a CSRF token
  // or a permission), shown as a message; it must not sign the person out.
  const handleRequestError = (err, message) => {
    if (err.response?.status === 401) {
      setError("Session expired. Please log in again.");
      localStorage.removeItem('sessionId');
      window.location.href = '/adminlogin';
      return;
    }
    if (isProd) {
      Sentry.captureMessage(message);
      Sentry.captureException(err);
    }
  };

  // Search, status and category are applied by the server, so they cover
  // every page of logs, not just the one on screen.
  const fetchLogs = async (page = pagination.page, limit = pagination.limit) => {
    if (!user?.Department) return;
    try {
      const res = await axios.get(`${API_URL}/inventorylogs/${user.Department}`, {
        ...REQUEST,
        params: {
          page,
          limit,
          search: debouncedSearch || undefined,
          status: statusFilter === 'all' ? undefined : statusFilter,
          category: selectedCategory === 'All' ? undefined : selectedCategory,
        },
      });
      setLogs(Array.isArray(res.data?.data) ? res.data.data : []);
      setPagination(res.data?.Pagination || { page, limit, total: 0 });
    } catch (err) {
      handleRequestError(err, 'failed to load inventory logs');
    } finally {
      setInitialLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const [categoryRes, itemsRes] = await Promise.all([
        axios.get(`${API_URL}/inventorylogs/categories`, REQUEST),
        axios.get(`${API_URL}/inventorylogs/items`, REQUEST),
      ]);
      setcategories(categoryRes.data?.data?.categories || []);
      setInventoryItems(Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : []);
    } catch (err) {
      handleRequestError(err, 'failed to load inventory items');
    }
  };

  // Saving or deleting a log changes the items' stock, so the picker's
  // "N in stock" is reloaded afterwards.
  const refreshStock = async () => {
    try {
      const res = await axios.get(`${API_URL}/inventorylogs/items`, REQUEST);
      setInventoryItems(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      handleRequestError(err, 'failed to reload inventory items');
    }
  };

  useEffect(() => {
    fetchLookups();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Any filter change goes back to page 1.
  useEffect(() => {
    fetchLogs(1, pagination.limit);
  }, [user?.Department, debouncedSearch, statusFilter, selectedCategory]);

  const closeForm = () => {
    setShowForm(false);
    setEditingItem(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setItemSearch('');
  };

  const openNewForm = () => {
    setEditingItem(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setItemSearch('');
    setShowForm(true);
  };

  const setupEdit = (log) => {
    setEditingItem(log);
    setFormError('');
    setItemSearch('');
    setFormData({
      Staff_Name: log.Staff_Name || '',
      item: log.item || '',
      inventory_item: log.inventory_item || '',
      quantity: log.quantity ?? '',
      purpose: log.purpose || '',
      status: log.status || 'pending',
      Department: log.Department || '',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editingItem) {
        await withCsrfRetry(() => axios.put(`${API_URL}/inventorylogs/${editingItem._id}`, formData, REQUEST));
        await fetchLogs();
      } else {
        await withCsrfRetry(() => axios.post(`${API_URL}/inventorylogs/create`, formData, REQUEST));
        // A new log is the newest, so it shows at the top of page 1.
        await fetchLogs(1, pagination.limit);
      }
      closeForm();
      refreshStock();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not save the record. Please try again.'));
      handleRequestError(err, editingItem ? 'Update Failed' : 'failed to create entry');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (log) => {
    const backInStock = log.stockTaken > 0
      ? ` The ${log.stockTaken} ${log.inventory_item || 'items'} it gave out will go back into stock.`
      : '';
    if (!window.confirm(`Delete the log for ${log.inventory_item || 'this item'} (${log.Staff_Name || 'unknown'})?${backInStock}`)) return;
    try {
      await withCsrfRetry(() => axios.delete(`${API_URL}/inventorylogs/${log._id}`, REQUEST));
      refreshStock();
      if (editingItem?._id === log._id) closeForm();
      // Step back a page when the last row of a page is deleted.
      const page = logs.length === 1 && pagination.page > 1 ? pagination.page - 1 : pagination.page;
      await fetchLogs(page, pagination.limit);
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the log. Please try again.'));
      handleRequestError(err, 'failed to delete entry');
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Picking an item fills in its name from the inventory list.
  const handleItemChange = (e) => {
    const picked = inventoryItems.find((i) => i._id === e.target.value);
    setFormData((prev) => ({
      ...prev,
      item: picked?._id || '',
      inventory_item: picked?.name || '',
    }));
  };

  // Items the user may pick: those in the categories they can see.
  const allowedCategoryNames = categoriesFor(user, categories).map((c) => c.name);
  const allowedItems = inventoryItems.filter((i) => allowedCategoryNames.includes(i.category));
  // The "Find item" box narrows the list; the picked item always stays in it.
  const itemTerm = itemSearch.trim().toLowerCase();
  const pickableItems = itemTerm
    ? allowedItems.filter((i) => i._id === formData.item ||
        `${i.name} ${i.sku || ''}`.toLowerCase().includes(itemTerm))
    : allowedItems;
  // Grouped under their category, in the order the server sorted them.
  const itemGroups = pickableItems.reduce((groups, i) => {
    const last = groups[groups.length - 1];
    if (last && last.category === i.category) last.items.push(i);
    else groups.push({ category: i.category, items: [i] });
    return groups;
  }, []);
  // An older log typed by hand, with no link to the inventory list.
  const isUnlinkedLog = Boolean(editingItem && !editingItem.item);

  // How many of the picked item can go out: the stock, plus what this log
  // already holds when editing it.
  const pickedItem = inventoryItems.find((i) => i._id === formData.item);
  // Logs saved before stock was linked to logs never change it.
  const isOlderLog = Boolean(editingItem && editingItem.stockTaken == null);
  const heldByThisLog = editingItem && editingItem.item === formData.item ? editingItem.stockTaken || 0 : 0;
  const stockHint = !pickedItem ? ''
    : isOlderLog ? `${pickedItem.quantity} in stock. This log is older than the stock link, so saving it won't change the stock.`
    : formData.status === 'returned'
      ? (heldByThisLog > 0 ? `Saving puts the ${heldByThisLog} back into stock.` : 'Returned items are not taken off the stock.')
    : heldByThisLog > 0 ? `${pickedItem.quantity} in stock, plus the ${heldByThisLog} this log already has.`
    : `${pickedItem.quantity} in stock. Saving takes them off the stock.`;

  if (initialLoading) {
    return <div className="p-8 flex justify-center items-center min-h-screen">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
            </div>
  }

  return (
    <div className="min-h-screen mt-16 bg-gray-50 p-4 md:p-8">
      <div className="max-w-6xl mx-auto bg-white rounded-lg shadow-md p-6">
        <h1 className="text-2xl font-bold text-gray-800 mb-6 text-center">Inventory Logs System</h1>

        {ShowForm && (<div className="mb-8 p-4 border border-gray-200 rounded-lg">
          <h2 className="text-xl font-semibold text-gray-700 mb-4">
            {editingItem ? 'Edit Inventory Record' : 'New Inventory Withdrawal'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="log-person" className={LABEL}>
                  Person Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="log-person"
                  type="text"
                  name="Staff_Name"
                  value={formData.Staff_Name}
                  onChange={handleInputChange}
                  className={INPUT}
                  required
                />
              </div>

              <div>
                <label htmlFor="log-department" className={LABEL}>
                  Department <span className="text-red-500">*</span>
                </label>
                <select
                  id="log-department"
                  name="Department"
                  value={formData.Department}
                  onChange={handleInputChange}
                  className={INPUT}
                  required
                >
                  <option value="">Select Department</option>
                  {DEPARTMENTS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="log-item" className={LABEL}>
                  Item <span className="text-red-500">*</span>
                </label>
                <input
                  type="search"
                  aria-label="Find item"
                  placeholder="Find item by name or SKU..."
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  // Enter here only searches; it must not save the half-filled form
                  onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
                  className={`${INPUT} mb-2`}
                />
                <select
                  id="log-item"
                  name="item"
                  value={formData.item}
                  onChange={handleItemChange}
                  className={INPUT}
                  required={!isUnlinkedLog}
                >
                  <option value="">
                    {isUnlinkedLog && formData.inventory_item
                      ? `${formData.inventory_item} (typed by hand, pick to link)`
                      : 'Select an item from inventory'}
                  </option>
                  {itemGroups.map((group) => (
                    <optgroup key={group.category} label={categoryLabel(group.category)}>
                      {group.items.map((i) => (
                        <option key={i._id} value={i._id}>
                          {i.name} ({i.sku}) · {i.quantity} in stock
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {pickableItems.length === 0 && (
                  <p className="mt-1 text-xs text-gray-500">
                    {itemTerm && allowedItems.length > 0
                      ? `No items match “${itemSearch.trim()}”.`
                      : 'No inventory items yet. Add them in Inventory Management first.'}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="log-quantity" className={LABEL}>
                  Quantity <span className="text-red-500">*</span>
                </label>
                <input
                  id="log-quantity"
                  type="number"
                  name="quantity"
                  value={formData.quantity}
                  onChange={handleInputChange}
                  min="1"
                  step="1"
                  className={INPUT}
                  aria-describedby={stockHint ? 'log-quantity-hint' : undefined}
                  required
                />
                {stockHint && (
                  <p id="log-quantity-hint" className="mt-1 text-xs text-gray-500">{stockHint}</p>
                )}
              </div>

              <div>
                <label htmlFor="log-status" className={LABEL}>Status</label>
                <select
                  id="log-status"
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                  className={INPUT}
                >
                  <option value="pending">Pending (given out, coming back)</option>
                  <option value="completed">Completed (given out, not coming back)</option>
                  <option value="returned">Returned (back in stock)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="log-purpose" className={LABEL}>Purpose/Notes</label>
              <input
                id="log-purpose"
                type="text"
                name="purpose"
                value={formData.purpose}
                onChange={handleInputChange}
                className={INPUT}
              />
            </div>

            {formError && (
              <p role="alert" className="text-sm text-red-600">{formError}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeForm}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-gray-400"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
              >
                {saving ? 'Saving…' : editingItem ? 'Update Record' : 'Add Record'}
              </button>
            </div>
          </form>
        </div>)}

        <div className="mb-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-4">
            <h2 className="text-xl font-semibold text-gray-700">Inventory Logs</h2>

            <div className="w-full md:w-auto flex flex-col sm:flex-row flex-wrap gap-3">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-11 w-full sm:w-auto px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="returned">Returned</option>
              </select>

              <div className="w-full sm:w-auto">
                <CategorySelect
                  user={user}
                  categories={categories}
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  selectedCategory={selectedCategory}
                  setSelectedCategory={setSelectedCategory}
                  className=""
                  placeholder="Search person, item, purpose..."
                />
              </div>

              <button
                type="button"
                onClick={() => setshowmodal(true)}
                className="h-11 w-full sm:w-auto px-4 bg-green-600 text-white rounded-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
              >
                Export to Excel
              </button>

              <button
                type="button"
                onClick={() => printReport(logs)}
                disabled={logs.length === 0}
                className="h-11 w-full sm:w-auto px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm disabled:opacity-50"
              >
                Print Report
              </button>

              <button
                type="button"
                onClick={ShowForm ? closeForm : openNewForm}
                className="h-11 w-full sm:w-auto px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center justify-center transition-colors text-sm"
              >
                <FiPlus className="mr-1" />
                <span className="whitespace-nowrap">{ShowForm ? "Close" : "Add log"}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {COLUMNS.map((column) => (
                    <th key={column} className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {logs.length > 0 ? (
                  logs.map((log) => (
                    <tr key={log._id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDate(log.createdAt)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{log.Staff_Name}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{log.Department || '—'}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{log.inventory_item}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{log.quantity}</td>
                      <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate" title={log.purpose}>{log.purpose}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${STATUS_CLASS[log.status] || 'bg-gray-100 text-gray-800'}`}>
                          {capitalize(log.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-700">
                          {log.category || '—'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex gap-2">
                          <IconAction label="Edit log" icon={Pencil} onClick={() => setupEdit(log)} />
                          <IconAction label="Delete log" icon={Trash2} tone="danger" onClick={() => handleDelete(log)} />
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={COLUMNS.length} className="px-6 py-4 text-center text-sm text-gray-500">
                      {debouncedSearch || statusFilter !== 'all' || selectedCategory !== 'All'
                        ? 'No inventory logs match these filters'
                        : 'No inventory logs found'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        {showmodal && (<ExcelExport setopenmodal={setshowmodal} categories={categoriesFor(user, categories)}/>)}
        <div>
          <PaginationControls
            currentPage={pagination?.page}
            totalPages={pagination?.totalPages}
            itemsPerPage={pagination?.limit}
            totalItems={pagination?.total}
            onPageChange={(page) => fetchLogs(page, pagination.limit)}
            onItemsPerPageChange={(limit) => fetchLogs(1, limit)}
            isLoading={false}
          />
        </div>
      </div>
      {Error && (
        <div role="alert" className="max-w-6xl mx-auto mt-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
          {Error}
        </div>
      )}
    </div>
  );
}

export default InventoryLogs;
