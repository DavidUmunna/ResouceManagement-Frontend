/*eslint-disable react-hooks/exhaustive-deps */
/*eslint-disable no-unused-vars */
import * as Sentry from '@sentry/react';
import React, { useState, useEffect, useRef } from 'react';
import { useUser } from '../../components/usercontext';
import axios from "axios";
import { Plus, Minus, Trash2, X, Printer } from "lucide-react"
import PaginationControls from '../../components/Paginationcontrols';
import Categoryform from './Category_form';
import CategorySelect from "./Category_select"
import LoadingModal from "./Loading_modal"
import { isProd } from '../../components/env';
import InfoModal from '../../components/InfoModal';
import { openPrintWindow, writeStockReport } from './printStock';

// Items fetched per request for the printout (the backend allows up to 3500)
const PRINT_PAGE_SIZE = 1000;
// Safety stop for the printout's paging loop: 50 x 1000 items
const PRINT_MAX_PAGES = 50;

// The search box and category as request params, applied by the server so
// they cover every page. The table and the printout send the same ones.
const listFilters = (search, category) => ({
  ...(search ? { search } : {}),
  ...(category && category !== 'All' ? { category } : {}),
});

const INVENTORY_INSTRUCTIONS = [
  {
    heading: 'Browsing Inventory',
    items: [
      'Items are listed in the table filtered to your department. Use the search box to find an item by name, SKU or category; it searches every page.',
      'Use the category dropdown to show only items in a specific category.',
      'Click a column header to sort the list by that field.',
      'Expand a row to see full details including SKU and last-updated timestamp.',
    ],
  },
  {
    heading: 'Adding Items',
    items: [
      'Click "Add New Item", fill in the name, category, and quantity, then click "Save".',
      'If your category is not listed, use "Add Category" to create one first.',
    ],
  },
  {
    heading: 'Adjusting Quantities',
    items: [
      'Type the new quantity in the box, or use the + and − buttons to change it.',
      'Nothing is saved yet: a green "Add" or red "Remove" button appears showing the change. Click it, or press Enter, to save.',
      'Press Esc or click ✕ to put the box back to the current stock.',
      'Every saved change is logged in the Activity Log panel on the right.',
      'Items given out in Inventory Logs come off the stock by themselves, and go back when the log is marked Returned or deleted, so there is no need to change them here as well.',
    ],
  },
  {
    heading: 'Printing Stock',
    items: [
      'Click "Print stock" to print every item in your department on paper with the company logo, not just the page on screen.',
      'The printout uses the search and category you have chosen, so filter first to print one category.',
      'In the print dialog you can also choose "Save as PDF".',
      'If nothing opens, allow pop-ups for this site in your browser and try again.',
    ],
  },
  {
    heading: 'Deleting Items',
    items: [
      'Click the delete (trash) icon on a row to remove that item from inventory.',
      'Deletions are permanent — confirm carefully before proceeding.',
    ],
  },
];
const InventoryManagement = ({ setAuth , onInventoryChange,  }) => {
 
  const { user } = useUser();
  const [isSubmitting, setIsSubmitting]=useState(false)
  const [data, setData] = useState({
    activities: [],
    pagination: {
      page: 1,
      limit: 10,
      total: 0
    }
  });
 

  const [categories, setCategories] = useState([]);
  const [formdata, setformdata] = useState({
    name: '',
    category: '',
    quantity: 1,
  });
  const [inventoryItems, setInventoryItems] = useState([]);
  const [Activities, setActivities] = useState([]);
  const [Error, setError] = useState("");
  const [loading, setloading] = useState(true);
  
  const [showForm, setShowForm] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'lastUpdated', direction: 'desc' });
  const [expandedItem, setExpandedItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  // The search sent to the server, a moment after typing stops.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [editingQuantities, setEditingQuantities] = useState({});
  const [savingIds, setSavingIds] = useState({});
  const [printing, setPrinting] = useState(false);
  // Latest values, readable inside event handlers without waiting for a render.
  const serverQty = useRef({});  // last quantity the server confirmed, per item
  const typedQty = useRef({});   // what is in each quantity box right now
  const savingRef = useRef({});  // items with a save in flight
  const latestFetch = useRef(0);  // only the newest list request may fill the table

  const fetchData = async (page=data.pagination?.page,limit=data.pagination?.limit) => {
    const fetchId = ++latestFetch.current;
    try {

      const token = localStorage.getItem('sessionId');
      const API_URL = `${process.env.REACT_APP_API_URL}/api`;
      const [inventoryRes, categoriesRes] = await Promise.all([
        
        axios.get(`${API_URL}/inventory/${user.Department}`, { params: { page, limit, ...listFilters(debouncedSearch, selectedCategory) },
            headers: {
              Authorization: `Bearer ${token}`,
              "ngrok-skip-browser-warning": "true",
            },
            withCredentials: true,
          }),
          axios.get(`${API_URL}/inventory/categories`, {
            headers: {
              Authorization: `Bearer ${token}`,
              "ngrok-skip-browser-warning": "true",
            },
            withCredentials: true,
          }),
        ]);
        // A newer search was sent while this one was on its way
        if (fetchId !== latestFetch.current) return;
        setData({
          orders: inventoryRes.data.data,
          pagination: inventoryRes.data.Pagination
        });
        
        setInventoryItems(inventoryRes.data.data);
        setCategories(categoriesRes.data.data.categories || []);
        
        //console.log(categoriesRes.data.data.categories)
      
        // Initialize editing quantities
        const initialEditingQuantities = {};
        inventoryRes.data.data.forEach(item => {
          initialEditingQuantities[item._id] = item.quantity;
          serverQty.current[item._id] = item.quantity;
          typedQty.current[item._id] = item.quantity;
        });
        setEditingQuantities(initialEditingQuantities);
        
        // Fetch recent activities
        const activitiesRes = await axios.get(`${API_URL}/inventory/activities`, {params: {
          page: 2,
          limit: 15
        },
        headers: {
            Authorization: `Bearer ${token}`,
            "ngrok-skip-browser-warning": "true",
          },
          withCredentials: true,
        })
        setActivities(activitiesRes.data.data || []);
        
      } catch (err) {
        /*if (err.response?.status === 401 || err.response?.status === 403) {
          setError("Session expired. Please log in again.");
          localStorage.removeItem('sessionId');
          
          window.location.href = '/adminlogin'; 
        } else {
          Sentry.captureException( err);
        }*/
        console.error('Create failed:', err.response?.data || err.message);
   
      } finally {
        setloading(false);
      }
    };
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // First load, and back to page 1 whenever the search or category changes.
  useEffect(() => {
    fetchData(1, data.pagination?.limit);
  }, [debouncedSearch, selectedCategory]);

  const resetForm = () => {
    setformdata({
      name: '',
      category: '',
      quantity: 1,
    });
  };

  const handleQuantityInputChange = (itemId, value) => {
    const parsed = parseInt(value, 10);
    typedQty.current[itemId] = parsed;
    setEditingQuantities(prev => ({ ...prev, [itemId]: parsed }));
  };

  // Quantities are only saved when the user confirms with the Add/Remove
  // button (or Enter). Typing, clicking away, "+" and "−" just change the
  // number in the box.
  const setTyped = (itemId, value) => {
    typedQty.current[itemId] = value;
    setEditingQuantities(prev => ({ ...prev, [itemId]: value }));
  };

  // The unsaved change for a row: +N, -N, or 0 when the box matches stock
  // (or is empty/invalid, which never offers a save).
  const pendingChange = (itemId, stock) => {
    const typed = editingQuantities[itemId];
    return Number.isInteger(typed) && typed >= 0 ? typed - stock : 0;
  };

  // "+" / "−": move the number in the box by one; nothing is sent yet.
  const nudgeQuantity = (itemId, step) => {
    const typed = typedQty.current[itemId];
    const base = Number.isInteger(typed) && typed >= 0 ? typed : serverQty.current[itemId] ?? 0;
    setTyped(itemId, Math.max(0, base + step));
  };

  const cancelQuantity = (itemId) => setTyped(itemId, serverQty.current[itemId] ?? 0);

  // Saves the difference between the box and the stock as one change.
  // The ref blocks a second save for the same item while one is in flight
  // (double-click, or Enter then click), so a change is never sent twice.
  const saveQuantity = async (itemId) => {
    if (savingRef.current[itemId]) return;
    const typed = typedQty.current[itemId];
    const current = serverQty.current[itemId] ?? 0;
    if (!Number.isInteger(typed) || typed < 0 || typed === current) return;

    savingRef.current[itemId] = true;
    setSavingIds(prev => ({ ...prev, [itemId]: true }));
    setError("");
    try {
      const API_URL = `${process.env.REACT_APP_API_URL}/api`;
      const res = await axios.put(`${API_URL}/inventory/${itemId}`, { quantity: typed - current }, { withCredentials: true });
      const quantity = res.data.data.quantity;
      serverQty.current[itemId] = quantity;
      setInventoryItems(prev => prev.map(item => (item._id === itemId ? { ...item, quantity } : item)));
      setTyped(itemId, quantity);
      onInventoryChange?.();
    } catch (err) {
      if (isProd) Sentry.captureException(err);
      // Keep the typed number so the user can try again.
      const name = inventoryItems.find(item => item._id === itemId)?.name || "this item";
      setError(`Couldn't save the quantity for ${name}. Please try again.`);
    } finally {
      savingRef.current[itemId] = false;
      setSavingIds(prev => ({ ...prev, [itemId]: false }));
    }
  };
  const formatCategory = (category) => {
    const formatted = category
      .replace(/_/g, ' ') // Replace underscores with spaces
      .replace(/(^|\s)\S/g, l => l.toUpperCase()); // Capitalize first letters
    
    // Special case for "PVT" to keep it uppercase
    return category === 'PVT' ? 'PVT' : formatted;
  };
  const DeleteItem=async(itemId)=>{
    try{
      setloading(true)
      const API_URL = `${process.env.REACT_APP_API_URL}/api`;
      const response=await axios.delete(`${API_URL}/inventory/${itemId}`,{
        withCredentials: true
      })

      setInventoryItems(prevItems => 
        prevItems.filter(item => item._id!==itemId
          
        )
      );



    }catch(error){
      if(isProd)Sentry.captureException(error)
     
      setEditingQuantities(prev => ({
        ...prev,
        [itemId]: inventoryItems.find(item => item._id === itemId)?.quantity || 0
      }));

    }finally{
      setloading(false)
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setformdata({
      ...formdata,
      [name]: name === 'quantity' ? parseInt(value)  : value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setIsSubmitting(true)
      const API_URL = `${process.env.REACT_APP_API_URL}/api`;
      // The backend's check-auth reads the sessionId cookie only, so the
      // cookie must be sent (cross-origin) or the request 401s and the global
      // session interceptor logs the user out.
      const res = await axios.post(`${API_URL}/inventory`, {
        ...formdata,
        AddedBy: user?.userId
      }, { withCredentials: true });
      
      setInventoryItems([res.data.data, ...inventoryItems]);
      serverQty.current[res.data.data._id] = res.data.data.quantity;
      typedQty.current[res.data.data._id] = res.data.data.quantity;
      setEditingQuantities({
        ...editingQuantities,
        [res.data.data._id]: res.data.data.quantity
      });
      
      // Add to activities
      setActivities([{
        action: 'Added',
        name: formdata.name,
        quantity: formdata.quantity,
       
        timestamp: new Date().toISOString(),
        AddedBy: user?.name || 'Unknown'
      }, ...Activities]);
      
      resetForm();
      setShowForm(false);
      onInventoryChange()
    } catch (err) {
      /*if (err.response?.status === 401 || err.response?.status === 403) {
        setError("Session expired. Please log in again.");
        localStorage.removeItem('sessionId');
        setAuth(false);
          window.location.href = '/adminlogin'; 
      } else {
        console.error('Create failed:', err.response?.data || err.message);
      }*/
      console.error('Create failed:', err.response?.data || err.message);
   
    }finally{
      setIsSubmitting(false)
    }
  };

  // Every item in the department matching the filters: the table only holds the current page
  const loadAllStock = async (filters) => {
    const API_URL = `${process.env.REACT_APP_API_URL}/api`;
    const all = [];
    for (let page = 1; page <= PRINT_MAX_PAGES; page += 1) {
      const res = await axios.get(`${API_URL}/inventory/${user.Department}`, {
        params: { page, limit: PRINT_PAGE_SIZE, ...filters },
        withCredentials: true,
      });
      const batch = res.data?.data || [];
      all.push(...batch);
      if (!res.data?.Pagination?.hasNextPage || batch.length === 0) break;
    }
    return all;
  };

  // Prints the stock (with the current search and category) on company letterhead
  const handlePrint = async () => {
    if (printing) return;
    // Open the window now, before any await: browsers block pop-ups opened after the click
    const win = openPrintWindow();
    if (!win) {
      setError("Your browser blocked the print window. Allow pop-ups for this site and try again.");
      return;
    }
    setPrinting(true);
    setError("");
    try {
      // What is in the search box now, even if the table hasn't caught up yet
      const search = (searchTerm || '').trim();
      const items = await loadAllStock(listFilters(search, selectedCategory));
      await writeStockReport(win, {
        items,
        department: user?.Department,
        category: selectedCategory,
        search,
        printedBy: user?.name,
      });
    } catch (err) {
      win.close();
      if (isProd) Sentry.captureException(err);
      setError("Couldn't prepare the stock report. Please try again.");
    } finally {
      setPrinting(false);
    }
  };

  // The server has already applied the search and category.
  const filteredItems = [...inventoryItems]
    .sort((a, b) => {
      const aVal = a?.[sortConfig.key];
      const bVal = b?.[sortConfig.key];

      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });

    const handlePageChange = (newPage) => {
      fetchData(newPage, data.pagination?.limit);
    };
  
    const handleItemsPerPageChange = (newLimit) => {
      fetchData(1, newLimit); // Reset to page 1 when changing limit
    };
 

  return (
    
     
       
        <div className="lg:w-2/3">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold">Inventory Management</h1>
                <button
                  onClick={() => setShowInfo(true)}
                  className="flex-shrink-0 w-8 h-8 rounded-full border-2 border-blue-300 text-blue-500 hover:bg-blue-50 hover:border-blue-400 transition flex items-center justify-center text-sm font-bold"
                  aria-label="How to use this page"
                >
                  i
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={printing}
                  className="inline-flex items-center gap-2 border border-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-50 disabled:opacity-60"
                >
                  <Printer size={18} aria-hidden="true" />
                  {printing ? 'Preparing…' : 'Print stock'}
                </button>
                <button
                  onClick={() => setShowForm(!showForm)}
                  className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
                >
                  {showForm ? 'Cancel' : 'Add New Item'}
                </button>
              </div>
            </div>

            {showInfo && (
              <InfoModal
                title="How to use Inventory Management"
                sections={INVENTORY_INSTRUCTIONS}
                onClose={() => setShowInfo(false)}
              />
            )}

            {showForm && (
              <form aria-label="Add inventory item" onSubmit={handleSubmit} className="mb-6 p-4 border rounded-lg">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Item Name</label>
                    <input
                      type="text"
                      name="name"
                      value={formdata.name}
                      onChange={handleInputChange}
                      className="w-full p-2 border rounded"
                      required
                    />
                  </div>
                  <div>
                    <Categoryform user={user} categories={categories}
                     formdata={formdata} handleInputChange={handleInputChange}
                    />
                  </div>
                </div>
                <div className="mb-4">
                  <label className="block text-sm font-medium mb-1">Initial Quantity</label>
                  <input
                    type="number"
                    name="quantity"
                    min="1"
                    value={formdata.quantity}
                    onChange={handleInputChange}
                    className="w-full p-2 border rounded"
                    required
                  />
                </div>
                <button 

                type="submit" className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700">
                  Add item
                </button>
              </form>
            )}

            <div>
              <CategorySelect user={user} categories={categories} searchTerm={searchTerm}
              setSearchTerm={setSearchTerm} selectedCategory={selectedCategory} setSelectedCategory={setSelectedCategory}
              placeholder="Search by name, SKU or category..."
              />
            </div>

            {loading ? (
              <div className="text-center py-8">Loading inventory...</div>
            ) : filteredItems.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                {debouncedSearch || selectedCategory !== 'All' ? 'No items match your search' : 'No items found'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Item</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Quantity</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredItems.map((item) => (
                      <tr key={item._id}>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="font-medium">{item.name}</div>
                          {item.description && (
                            <div className="text-sm text-gray-500">{item.description}</div>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {item.category}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {(() => {
                            const change = pendingChange(item._id, item.quantity);
                            const saving = !!savingIds[item._id];
                            const typed = editingQuantities[item._id];
                            return (
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  aria-label={`Quantity of ${item.name}`}
                                  value={Number.isInteger(typed) ? typed : typed === undefined ? item.quantity : ''}
                                  disabled={saving}
                                  onChange={(e) => handleQuantityInputChange(item._id, e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') { e.preventDefault(); saveQuantity(item._id); }
                                    if (e.key === 'Escape') cancelQuantity(item._id);
                                  }}
                                  className={`w-20 p-1 border rounded text-center ${change !== 0 ? 'border-amber-400 ring-1 ring-amber-300 bg-amber-50' : ''}`}
                                />
                                {change !== 0 && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => saveQuantity(item._id)}
                                      disabled={saving}
                                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold text-white shadow-sm transition disabled:opacity-60 ${
                                        change > 0 ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                                      }`}
                                    >
                                      {change > 0 ? <Plus size={14} /> : <Minus size={14} />}
                                      {saving ? 'Saving…' : `${change > 0 ? 'Add' : 'Remove'} ${Math.abs(change)}`}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => cancelQuantity(item._id)}
                                      disabled={saving}
                                      className="text-gray-400 hover:text-gray-700 p-1 rounded hover:bg-gray-100"
                                      title="Cancel"
                                      aria-label={`Cancel change to ${item.name}`}
                                    >
                                      <X size={16} />
                                    </button>
                                  </>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex gap-2">
                            <button 
                              type="button"
                              onClick={() => nudgeQuantity(item._id, 1)}
                              disabled={!!savingIds[item._id]}
                              className="text-green-600 hover:text-green-900 p-1 rounded hover:bg-green-100"
                              title="Add one"
                            >
                              <Plus size={18}/>
                            </button>
                            <button 
                              type="button"
                              onClick={() => nudgeQuantity(item._id, -1)}
                              className="text-red-600 hover:text-red-900 p-1 rounded hover:bg-red-100 disabled:opacity-40"
                              disabled={!!savingIds[item._id] || (Number.isInteger(editingQuantities[item._id]) ? editingQuantities[item._id] : item.quantity) <= 0}
                              title="Remove one"
                            >
                              <Minus size={18}/>
                            </button>
                            <button 
                              onClick={() => DeleteItem(item._id)}
                              className="text-red-600 hover:text-red-900 p-1 rounded hover:bg-red-100"
                             
                              title="Delete"
                            >
                              <Trash2 size={18}/>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            </div>
           {Error && (
            <div className="p-4 flex  justify-center items-center  text-red-600 border-l-4 border-red-500 bg-red-200">
              {Error}
            </div>

            )}
            {isSubmitting &&(
              <div>
                <LoadingModal/>
              </div>
            ) 

            }
                  <div>
                        {/* Your data display */}
                        <PaginationControls
                          currentPage={data.pagination?.page}
                          totalPages={data.pagination?.totalPages}
                          itemsPerPage={data.pagination?.limit}
                          totalItems={data.pagination?.total}
                          onPageChange={handlePageChange}
                          onItemsPerPageChange={handleItemsPerPageChange}
                          isLoading={loading}
                        />
                  </div>
  </div>

       
      
    
  );
};

export default InventoryManagement;