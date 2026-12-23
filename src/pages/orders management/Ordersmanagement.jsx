/* eslint-disable react-hooks/exhaustive-deps */
import * as Sentry from "@sentry/react"
import { useUser } from '../../components/usercontext';
import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import OrderList from './OrderList';
import Duplicates from './Duplicates';
import { get_user_orders } from '../../services/OrderService';
import UnresolvedOrdersList from './UnresolvedOrdersList';
import axios from 'axios';
import PaginationControls from "../../components/Paginationcontrols";
import { fetch_RBAC_ordermanagement } from '../../services/rbac_service';
import { isProd } from "../../components/env";
import { subscribeToForegroundMessages } from '../../firebaseConfig';
import { isSuperAdmin } from '../../constants/roles';

const OrdersDashboard = ({setAuth}) => {
  const {user}=useUser()
  const [orders, setOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notificationToast, setNotificationToast] = useState(null);
  const [showAwaitingApproval, setShowAwaitingApproval] = useState(false);
  const [mineOnly, setMineOnly] = useState(false); // approver "my requests only" history filter
  // Another list from /orders/accounts, or null for the usual one:
  //   "partial"  Partially approved (accounts staff, super admins)
  //   "pending"  Pending, nobody has approved yet (global admins)
  const [accountsView, setAccountsView] = useState(null);
  const location = useLocation();
  const handledHashRef = useRef(""); // which #order-<id> we've already scrolled to
  //const [filteredorders,setfilteredorders]=useState([])

  const [Data, setData] = useState({
    orders: [],
    pagination: {
      page: 1,
      limit: 10,
      total: 0
    }
  });
 
  const [ADMIN_ROLES_GENERAL,set_ADMIN_ROLES_GENERAL]=useState([])
  const [accRoles,set_ACC_ROLES]=useState([])
  const [EditingRoles,setEditingRoles]=useState([])
  const [deletionRoles,setDeletionRoles]=useState([])
 

   const rbac_=async()=>{
      try{
          setIsLoading(true)
          const response=await fetch_RBAC_ordermanagement()
  
           const data=response.data.data

           set_ADMIN_ROLES_GENERAL(data.ADMIN_ROLES_GENERAL)
           set_ACC_ROLES(data.APPROVALS_LIST)
           setEditingRoles(data.EDITING_ROLES)
           setDeletionRoles(data.DELETIONROLES)
          return data
      }catch(error){
        if(isProd)Sentry.captureException(error)
      }finally{
        setIsLoading(false)
      }
    }
  // Search box, status and date range. The server applies them across every page of requests.
  const { keyword, status, dateRange } = useSelector((state) => state.search);
  const filtersRef = useRef();
  filtersRef.current = { keyword, status, dateRange };
  const listFilters = () => {
    const { keyword: k, status: st, dateRange: d } = filtersRef.current;
    let dateFrom = d?.start || undefined;
    let dateTo = d?.end || undefined;
    if (dateFrom && dateTo && dateFrom > dateTo) [dateFrom, dateTo] = [dateTo, dateFrom]; // picked backwards
    return { search: (k || "").trim() || undefined, status: st || undefined, dateFrom, dateTo };
  };
  // Only the newest request may update the list (a slow older search must not overwrite it)
  const latestFetchRef = useRef(0);

  const fetchData = async (page=Data.pagination?.page,limit=Data.pagination?.limit,rbacData={},mineFlag=mineOnly,focusId=null,viewFlag=accountsView) => {
    const fetchId = ++latestFetchRef.current;
    const stale = () => fetchId !== latestFetchRef.current;
    setIsLoading(true);
    try {
        const { GENERAL_ACCESS_ORDERS = [], DEPARTMENTAL_ACCESS = [], APPROVALS_LIST=[] } = rbacData;
        let response;


        const API_URL = `${process.env.REACT_APP_API_URL}/api`;
        if (viewFlag) {
          // "partial": at least one approval, still waiting on others. "pending": nobody has approved yet.
          const res = await axios.get(`${API_URL}/v2/orders/accounts`, {
            params: { view: viewFlag, ...listFilters(), page, limit },
            headers: { "ngrok-skip-browser-warning": "true" },
            withCredentials: true,
          });
          if (stale()) return;
          response = res.data.data || [];
          setData({ orders: response, pagination: res.data.Pagination });

        } else if (GENERAL_ACCESS_ORDERS.includes(user?.role)) {
          const res = await axios.get(`${API_URL}/v2/orders`, {
              params: {
                role:user?.role,
                mine: mineFlag ? "true" : undefined,
                focus: focusId || undefined,
                ...listFilters(),
                page, limit },
              headers: {
                
                "ngrok-skip-browser-warning": "true"
              },
              withCredentials: true
            });

            if (stale()) return;
            response=res.data.data||[]
          
        
          setData({
            orders: response,
            pagination: res.data.Pagination
          })

        }else if(DEPARTMENTAL_ACCESS.includes(user?.role)) {
          
            if (!user?.Department) return;

            const API_URL = `${process.env.REACT_APP_API_URL}/api`;
            const department_response = await axios.get(`${API_URL}/v2/orders/department`, {
              params: {
                Department: user.Department,
                ...listFilters(),
                page,
                limit,
              },headers:{
                "ngrok-skip-browser-warning": "true"},
              withCredentials: true, // If you're using cookies/session
            });
    
          
            if (stale()) return;
            response=department_response.data.data||[]
            
            setData({
              orders:response,
              pagination:department_response.data.Pagination
            })
         

        }else if(APPROVALS_LIST.includes(user?.Department)){

            const API_URL = `${process.env.REACT_APP_API_URL}/api`;
            const accounts_response = await axios.get(`${API_URL}/v2/orders/accounts`, {
              params: {
                ...listFilters(),
                
                page,
                limit,
              },headers:{ 
                "ngrok-skip-browser-warning": "true"},
              withCredentials: true, // If you're using cookies/session
            });
    
          
            if (stale()) return;
            response=accounts_response.data.data||[]
            
            setData({
              orders:response,
              pagination:accounts_response.data.Pagination
            })
         


        }
        else {
          const res = await get_user_orders(user?.userId,page,limit,listFilters());
          if (stale()) return;
          response = res.orders.data||[];
          
          setData({
              orders:response,
              pagination:res.orders.Pagination
            })
        }
        
        if (Array.isArray(response)) {
          setOrders(response);
          
          
        } else {
          throw new Error("Invalid data format");
        }
      } catch (err) {
        if (stale()) return; // a newer request has the list now; this one's failure doesn't matter
        // Don't leave the previous list on screen under the newly chosen button
        // (e.g. everyone's requests shown as "Pending")
        setOrders([]);
        setData((prev) => ({ ...prev, orders: [], pagination: { ...prev.pagination, total: 0, totalPages: 0 } }));
        // Only a 401 means the session is over; a 403 is a refusal to show this list
        if (err.response?.status===401){
          setError("Session expired. Please log in again.");


          window.location.href = '/adminlogin';
        }else if (err.response?.status===403){
          setError(err.response?.data?.message || "You don't have access to this list.");
        }else{
          
          if(isProd)Sentry.captureException(err);
          setError("Failed to load orders. Please try again later.");
        }
        
        // Redirect to login page
      } finally {
        if (!stale()) setIsLoading(false); // a newer request is still loading
      }
    };
  
  useEffect(() => {
    const init=async()=>{
      try{

        setIsLoading(true)
        const rbacData=await rbac_();
        if (rbacData && user) {
          // On a deep-link (/admin/requestlist#order-<id>), ask the server for the
          // page that contains that order so it's guaranteed to be on screen.
          const m = /#order-([A-Za-z0-9]+)/.exec(location.hash || "");
          const focusId = m ? m[1] : null;
          await fetchData(Data.pagination?.page, Data.pagination?.limit, rbacData, mineOnly, focusId);
        }
      }catch(error){
        setError("An Error Occurred")
      }finally{
        setIsLoading(false)
      }
    }
    init();
  }, [user,setAuth]);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    const unsubscribe = subscribeToForegroundMessages((payload) => {
      if (payload?.data?.type === "new_request") {
        setNotificationToast({
          title: payload?.notification?.title || "New request submitted",
          body: payload?.notification?.body || "A new request has been created."
        });
        RefreshRequest();
      }
    });

    return unsubscribe;
  }, [Data.pagination?.page, Data.pagination?.limit]);

  // Deep-link support: arriving at /admin/requestlist#order-<id> (e.g. from a
  // follow-up "Open request →") scrolls to that card and briefly highlights it.
  // Runs after the list loads; retries on each load until the card is in the DOM.
  useEffect(() => {
    const m = /#order-([A-Za-z0-9]+)/.exec(location.hash || "");
    if (!m || showAwaitingApproval) return undefined;
    const orderId = m[1];
    if (handledHashRef.current === orderId) return undefined;
    const t = setTimeout(() => {
      const el = document.getElementById(`order-${orderId}`);
      if (!el) return; // not on the loaded page yet — leave unhandled so a later load retries
      handledHashRef.current = orderId;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setSelectedOrderId(orderId);
      el.classList.add("ring-2", "ring-blue-500", "ring-offset-2", "transition");
      setTimeout(() => el.classList.remove("ring-2", "ring-blue-500", "ring-offset-2"), 2600);
    }, 150);
    return () => clearTimeout(t);
  }, [orders, location.hash, location.key, showAwaitingApproval]);

  useEffect(() => {
    if (!notificationToast) {
      return undefined;
    }

    const timer = setTimeout(() => {
      setNotificationToast(null);
    }, 5000);

    return () => clearTimeout(timer);
  }, [notificationToast]);

  //const paginated_orders=orders.slice(startIndex,endIndex)
  //const totalPages = Math.ceil(orders.length / itemsperpage);
  const handleOrderSelect = (orderId) => {
    setSelectedOrderId(orderId);
    // Optional: Scroll to the selected order
    const element = document.getElementById(`order-${orderId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const RefreshRequest=async ()=>{
    try{
      setIsLoading(true)
      const rbacData=await rbac_();
        if (rbacData && user) {
          await fetchData(Data.pagination?.page, Data.pagination?.limit, rbacData);
        }
     
    }catch(error){
      setError("There was an error while updating ")
    }finally{
      setIsLoading(false)
    }

  }
 
  
  
  const handleToggleMine = async () => {
    const next = !mineOnly;
    setMineOnly(next);
    if (next) setAccountsView(null); // a different list; only one at a time
    const rbacData = await rbac_();
    fetchData(1, Data.pagination?.limit, rbacData, next, null, next ? null : accountsView); // reset to page 1 under new filter
  };

  // "Partially approved" and "Pending" each switch their list on, or back off to the usual one
  const handleToggleView = async (view) => {
    const next = accountsView === view ? null : view;
    setAccountsView(next);
    if (next) setMineOnly(false);
    const rbacData = await rbac_();
    fetchData(1, Data.pagination?.limit, rbacData, next ? false : mineOnly, null, next);
  };

  const handlePageChange =async (newPage) => {
    const rbacData=await rbac_();
    fetchData(newPage, Data.pagination?.limit,rbacData);
  };

  const handleItemsPerPageChange = async(newLimit) => {
    const rbacData=await rbac_();
    fetchData(1, newLimit,rbacData); // Reset to page 1 when changing limit
  };

  // Typing in the search box or changing status/dates: ask the server once input pauses, from page 1.
  // Skips the first render; the initial load above already uses the current search.
  const searchMountedRef = useRef(false);
  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return undefined;
    }
    if (!user) return undefined;
    const timer = setTimeout(async () => {
      const rbacData = await rbac_();
      if (rbacData) fetchData(1, Data.pagination?.limit, rbacData);
    }, 400);
    return () => clearTimeout(timer);
  }, [keyword, status, dateRange?.start, dateRange?.end]); // eslint-disable-line react-hooks/exhaustive-deps
  

const shouldShowRightColumn =
  (ADMIN_ROLES_GENERAL?.includes(user?.role) || user?.role === "accounts") &&
  Duplicates;

// Approvers get an "Awaiting my approval" queue folded into the main view
const canSeeApprovalQueue = user?.canApprove;

// General-access users see everyone's requests via /orders, so they get a
// "my requests only" history toggle (server-side filter, correct pagination).
const isGeneralApprover = ADMIN_ROLES_GENERAL?.includes(user?.role);

// Accounts staff and super admins get a "Partially approved" list (requests part-way through
// approval). Mirrors ACCOUNTS_VIEW_ROLES/DEPTS on the backend's /orders/accounts route.
const canSeePartial =
  isSuperAdmin(user) ||
  ["Accountant", "Financial_manager"].includes(user?.role) ||
  ["accounts_dep", "Accounts"].includes(user?.Department);

// Global admins get a "Pending" list: requests nobody has approved yet.
// Mirrors the pending view on the backend's /orders/accounts route.
const canSeePending = user?.role === "global_admin";

return (
  <>
  {notificationToast && (
    <div className="fixed top-20 right-4 z-50 max-w-sm rounded-lg border border-blue-200 bg-white px-4 py-3 shadow-lg">
      <p className="text-sm font-semibold text-blue-900">{notificationToast.title}</p>
      <p className="mt-1 text-sm text-gray-700">{notificationToast.body}</p>
    </div>
  )}
  <div
    className={`flex flex-col lg:flex-row gap-6 p-4 mt-10 h-[calc(100vh-5rem)] mb-9 ${
      !shouldShowRightColumn ? 'justify-center' : ''
    }`}
  >
    <div className="overflow-y-auto w-full lg:w-2/3">
      {(canSeeApprovalQueue || isGeneralApprover || canSeePartial || canSeePending) && (
        <div className="flex flex-wrap gap-2 mb-4 pt-6 items-center">
          {canSeeApprovalQueue && (
            <>
              <button
                onClick={() => setShowAwaitingApproval(false)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                  !showAwaitingApproval ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
                }`}
              >
                All Requests
              </button>
              <button
                onClick={() => setShowAwaitingApproval(true)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                  showAwaitingApproval ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
                }`}
              >
                Awaiting My Approval
              </button>
            </>
          )}
          {isGeneralApprover && !showAwaitingApproval && (
            <button
              onClick={handleToggleMine}
              title="Show only requests you created"
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                mineOnly ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              My requests only
            </button>
          )}
          {canSeePartial && !showAwaitingApproval && (
            <button
              onClick={() => handleToggleView("partial")}
              aria-pressed={accountsView === "partial"}
              title="Requests with at least one approval that are still waiting on other approvers"
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                accountsView === "partial" ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              Partially approved
            </button>
          )}
          {canSeePending && !showAwaitingApproval && (
            <button
              onClick={() => handleToggleView("pending")}
              aria-pressed={accountsView === "pending"}
              title="Requests still pending that nobody has approved yet"
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
                accountsView === "pending" ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              Pending
            </button>
          )}
        </div>
      )}

      {showAwaitingApproval ? (
        <UnresolvedOrdersList />
      ) : (
        <>
          {/* The list stays on screen while results load, so its search bar keeps focus and
              the user can keep typing; only its results area shows the loading skeleton */}
          <OrderList
            orders={orders}
            isListLoading={isLoading}
            selectedOrderId={selectedOrderId}
            setSelectedOrderId={setSelectedOrderId}
            setOrders={setOrders}
            error={error}
            setError={setError}
            RefreshRequest={RefreshRequest}
            accRoles={accRoles}
            EditingRoles={EditingRoles}
            DeletionRoles={deletionRoles}
          />
          {!isLoading && (
            <div>
              <PaginationControls
                currentPage={Data.pagination?.page}
                totalPages={Data.pagination?.totalPages}
                itemsPerPage={Data.pagination?.limit}
                totalItems={Data.pagination?.total}
                onPageChange={handlePageChange}
                onItemsPerPageChange={handleItemsPerPageChange}
                isLoading={isLoading}
              />
            </div>
          )}
        </>
      )}
    </div>

    {shouldShowRightColumn && (
      <div className="hidden lg:flex w-full lg:w-1/3 flex-col justify-center">
        <div className="flex-1">
          <Duplicates onOrderSelect={handleOrderSelect} />
        </div>
      </div>
    )}
  </div>
  </>
);


};

export default OrdersDashboard;