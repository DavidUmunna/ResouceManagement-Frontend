import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { submitPurchaseOrder, newIdempotencyKey } from "../services/OrderService";
import { fetch_RBAC_maintenance } from "../services/rbac_service";
import { FileText, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useUser } from "../components/usercontext";
import FollowUpCreatePanel from "./FollowUpCreatePanel";
import { FiInfo } from "react-icons/fi";
import { CURRENCIES, DEFAULT_CURRENCY, currencySymbol } from "../constants/currency";
import FileName from "../components/FileName";

const containerVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } },
};

const inputVariants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.3 } },
};

const buttonVariants = {
  hover: { scale: 1.05, transition: { yoyo: Infinity } },
};

// Progress text per submission stage — a silent wait is what led users to
// resubmit (and create duplicate orders) in the first place.
const STAGE_TEXT = {
  checking: "Checking for duplicate requests…",
  uploading: "Uploading attachment…",
  creating: "Creating order…",
};

const timeAgo = (iso) => {
  if (!iso) return "";
  const secs = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (secs < 60) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.round(mins / 60);
  return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
};

const ORDERS_PAGE = "/admin/requestlist";

const CreateOrder = () => {
  const { user } = useUser();
  const navigate = useNavigate();
  const [targetDepartment,setTargetDepartment]=useState("")
  const [supplier, setSupplier] = useState("Halden");
  const [products, setProducts] = useState([{ name: "", quantity: 1, price: 0 }]);
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY); // one currency for every price in the request
  const [urgency, setUrgency] = useState("");
  const [files, setFiles] = useState([]);
  const [remarks, setRemarks] = useState("");
  const [email, setEmail] = useState("");
  const [filenames, setfilenames] = useState([]);
  const [Title, settitle] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const[Error,setError]=useState("")
  const [staff,setStaff]=useState("")
  const [role,setrole]=useState("")
  const [IsTarget,setIsTarget]=useState(false)
  const [showInfo, setShowInfo] = useState(false);
  const [isMaintenance, setIsMaintenance] = useState(false);
  const [assetSubCategory, setAssetSubCategory] = useState("");
  const [assetSubCategories, setAssetSubCategories] = useState([]);
  const [maintenanceAccess, setMaintenanceAccess] = useState({ departments: [], categoryByDepartment: {} });
  const [mode, setMode] = useState("new"); // "new" request vs "followup" on an existing one
  // One Idempotency-Key per submission attempt: a retry of unchanged content
  // reuses it; any edit (or a successful create) gets a new one.
  const [idempotencyKey, setIdempotencyKey] = useState(() => newIdempotencyKey());
  const [stage, setStage] = useState(null); // "checking" | "uploading" | "creating"
  const [duplicate, setDuplicate] = useState(null); // 409 details + the submission to resend
  const [success, setSuccess] = useState("");
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setIdempotencyKey(newIdempotencyKey());
  }, [Title, supplier, products, currency, urgency, files, remarks, IsTarget, targetDepartment, isMaintenance, assetSubCategory]);

  // Backend (RBAC) is the source of truth for which departments may raise
  // maintenance requests and the asset category each maps to.
  const canRaiseMaintenance = maintenanceAccess.departments.includes(user?.Department);
  const assetCategory = maintenanceAccess.categoryByDepartment[user?.Department];

  useEffect(() => {
    if (user) {

      setEmail(user.email);
      setStaff(user.userId)
    }
  }, [user]);

  // Fetch the maintenance access rules from RBAC
  useEffect(() => {
    const loadAccess = async () => {
      const res = await fetch_RBAC_maintenance();
      const access = res?.data?.data?.MAINTENANCE_ASSET_ACCESS;
      if (access) setMaintenanceAccess(access);
    };
    loadAccess();
  }, []);

  // Load the asset sub-categories so a maintenance request can be tied to the
  // asset type it applies to.
  useEffect(() => {
    if (!canRaiseMaintenance || !isMaintenance || !assetCategory) return;
    const fetchSubCategories = async () => {
      try {
        const API_URL = `${process.env.REACT_APP_API_URL}/api`;
        const res = await axios.get(`${API_URL}/assets/subcategories`, {
          params: { category: assetCategory },
          headers: { "ngrok-skip-browser-warning": "true" },
          withCredentials: true,
        });
        setAssetSubCategories(res.data?.data?.subCategories || []);
      } catch {
        setAssetSubCategories([]);
      }
    };
    fetchSubCategories();
  }, [canRaiseMaintenance, isMaintenance, assetCategory]);

  const handleFileChange = (event) => {
    const uploadedFiles = event.target.files ? Array.from(event.target.files) : [];
    setFiles(uploadedFiles);
    if (uploadedFiles.length > 0) {
      setfilenames(uploadedFiles.map(file => file.name));
    }
  };
  
  const handleInputChange=(e)=>{
    const checked=e.target.checked
    setIsTarget(checked)
    if(!checked){
      setTargetDepartment("")
    }
  }

  const resetForm = () => {
    setSupplier("Halden");
    setProducts([{ name: "", quantity: 1, price: 0 }]);
    setCurrency(DEFAULT_CURRENCY);
    setUrgency("");
    setFiles([]);
    setfilenames([]);
    setRemarks("");
    settitle("");
    setError("");
    setrole("");
    setIsTarget(false);
    setTargetDepartment("");
    setIsMaintenance(false);
    setAssetSubCategory("");
  };

  /**
   * Run one submission attempt. `key` is the attempt's Idempotency-Key; a
   * "Create anyway" resend uses the same key and payload with confirmDuplicate.
   */
  const runSubmission = async ({ payload, files: attachments, key, confirmDuplicate = false, retriedKey = false }) => {
    setIsSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const result = await submitPurchaseOrder({
        orderData: payload,
        files: attachments,
        idempotencyKey: key,
        confirmDuplicate,
        onStage: setStage,
      });

      if (result.status === "created") {
        // 201 and a 200 replay of this attempt are both a success.
        resetForm();
        setIdempotencyKey(newIdempotencyKey());
        setSuccess(
          result.order?.orderNumber
            ? `Request ${result.order.orderNumber} submitted successfully.`
            : "Request submitted successfully."
        );
      } else if (result.status === "duplicate") {
        setDuplicate({ ...result, submission: { payload, files: attachments, key } });
      } else if (result.status === "key_reused" && !retriedKey) {
        // The key was already used for different content: retry once with a new one.
        const freshKey = newIdempotencyKey();
        setIdempotencyKey(freshKey);
        return runSubmission({ payload, files: attachments, key: freshKey, confirmDuplicate, retriedKey: true });
      } else if (result.status === "no_approvers") {
        // Nothing was created; the form is kept so it can be resubmitted once an approver is available.
        setIdempotencyKey(newIdempotencyKey());
        setError(result.message || "No one is available to approve this request. Please contact an administrator.");
      } else {
        setError("The request could not be submitted. Please try again.");
      }
    } catch (error) {
      console.error("Error creating order:", error);
      setError("It seems there was an error processing your Request. Check My Requests before trying again.");
      if (error.response?.status === 401 || error.response?.status === 403) {
        setError("Session expired. Please log in again.");
        window.location.href = "/adminlogin";
      }
    } finally {
      setIsSubmitting(false);
      setStage(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return; // never double-submit

    const payload = {
      supplier,
      email,
      filenames,
      urgency,
      remarks,
      products,
      currency,
      Title,
      staff,
      role,
    };
    if (IsTarget) {
      payload.targetDepartment = targetDepartment;
    }

    if (canRaiseMaintenance && isMaintenance) {
      if (!assetSubCategory) {
        setError("Please select the asset sub-category for this maintenance request.");
        return;
      }
      payload.isMaintenance = true;
      payload.assetCategory = assetCategory;
      payload.assetSubCategory = assetSubCategory;
    }

    await runSubmission({ payload, files, key: idempotencyKey });
  };

  const createDuplicateAnyway = () => {
    const { submission } = duplicate;
    setDuplicate(null);
    runSubmission({ ...submission, confirmDuplicate: true });
  };

  const viewExistingOrder = () => {
    const id = duplicate?.existingOrder?.id;
    setDuplicate(null);
    navigate(id ? `${ORDERS_PAGE}#order-${id}` : ORDERS_PAGE);
  };

   

  const handleProductChange = (index, field, value) => {
    const updatedProducts = [...products];
    updatedProducts[index][field] = value;
    setProducts(updatedProducts);
  };

  const addProduct = () => {
     setProducts([...products, { name: "", quantity: 1, price: 0 }]);
  
  };

  const removeProduct = (index) => {
    if(products.length>1 ){

      const updatedProducts = products.filter((_, i) => i !== index);
      setProducts(updatedProducts);
    }
  };
  if(showInfo){
    setTimeout(()=>setShowInfo(false),2500)
  }
  return (
    <div className="relative mt-10 mb-40">
      {/* Loading Modal */}
      <AnimatePresence>
        {isSubmitting && (
          <motion.div
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <motion.div
              className="bg-white p-8 rounded-lg shadow-xl flex flex-col items-center max-w-md w-full mx-4"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 20 }}
            >
              <Loader2 className="animate-spin h-12 w-12 text-blue-500 mb-4" />
              <h3 className="text-xl font-semibold mb-2" role="status" aria-live="polite">
                {STAGE_TEXT[stage] || "Processing Your Request"}
              </h3>
              <p className="text-gray-600 text-center">
                Please keep this page open — your request is being submitted.
                Attachments can take a moment; don't submit it again.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Possible-duplicate confirmation (409 POSSIBLE_DUPLICATE) */}
      {duplicate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="duplicate-po-title"
            className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full"
          >
            <h3 id="duplicate-po-title" className="text-lg font-semibold text-gray-800 mb-3">
              Possible duplicate request
            </h3>
            {duplicate.inProgress ? (
              <>
                <p className="text-gray-700 mb-5">
                  An identical order is being submitted right now. Please wait and check your
                  orders before trying again.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDuplicate(null)}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={viewExistingOrder}
                    className="px-4 py-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600"
                  >
                    Check my orders
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-gray-700 mb-5">
                  You already submitted an identical purchase order
                  {duplicate.existingOrder?.orderNumber && (
                    <> (<strong>{duplicate.existingOrder.orderNumber}</strong>{duplicate.existingOrder.createdAt ? `, ${timeAgo(duplicate.existingOrder.createdAt)}` : ""})</>
                  )}
                  . Create another one anyway?
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={viewExistingOrder}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={createDuplicateAnyway}
                    className="px-4 py-2 rounded-lg bg-red-500 text-white hover:bg-red-600"
                  >
                    Create anyway
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <motion.div
        className="min-h-screen bg-gray-100 flex justify-center items-center p-6"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div
          className="w-full max-w-3xl bg-white shadow-lg rounded-xl p-6"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          <h2 className="text-2xl font-bold text-gray-800 mb-4">Create Purchase Request</h2>

          {/* FR-1: choose to create a new request or follow up on an existing one */}
          <div className="inline-flex bg-gray-100 rounded-lg p-1 mb-6">
            {[["new", "New Request"], ["followup", "Follow Up on Existing Request"]].map(([key, lbl]) => (
              <button key={key} type="button" onClick={() => setMode(key)}
                className={`px-4 py-1.5 text-sm font-medium rounded-lg ${mode === key ? "bg-white shadow text-gray-800" : "text-gray-500"}`}>
                {lbl}
              </button>
            ))}
          </div>

          {mode === "followup" && <FollowUpCreatePanel user={user} />}

          {mode === "new" && (
          <motion.form aria-label="Purchase order" onSubmit={handleSubmit}
          className="space-y-4">

            <motion.div className="mb-4" variants={inputVariants} initial="hidden" animate="visible">
            
              <motion.div className="mb-4" variants={inputVariants} initial="hidden" animate="visible">
                <label htmlFor="order-title" className="block text-gray-700 font-bold mb-2">Title:</label>
                <input
                  id="order-title"
                  type="text"
                  value={Title}
                  onChange={(e) => settitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </motion.div>
              <label htmlFor="order-supplier" className="block text-gray-700 font-bold mb-2">Supplier:</label>
              <input
                id="order-supplier"
                type="text"
                placeholder="Optional"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </motion.div>

            <div className="flex justify-center items-center">
                  <input
                    type="checkbox"
                    name="IsTarget"
                    checked={IsTarget}
                    onChange={handleInputChange}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                  <label className="ml-2 block text-sm text-gray-700">Target Department?
                  </label>
                  <div className="relative ">
                     {showInfo && (
                          <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="absolute left-10 mt-2 w-64 bg-white p-3 rounded-lg shadow-lg border border-gray-200 z-10"
                          >
                            <p className="text-sm text-gray-700">
                              This parameter is for those who want to make a request to 
                              another department from their current (those functioning in two Departments)                             
                            </p>
                          </motion.div>
                        )}
                  <button
                  onClick={(e)=>{
                    
                    e.stopPropagation()
                    e.preventDefault()
                    setShowInfo(!showInfo)}
                  }
                  className="text-gray-500 hover:text-blue-600 transition-colors ml-3 "
                  aria-label="What is Target Department"
                  >
                    <FiInfo size={18}/>
                  </button>
                  </div>
            </div>
            {IsTarget&&(
               <div className="">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                  <select
                    name="targetDepartment"
                    value={targetDepartment}
                    onChange={(e)=>setTargetDepartment(e.target.value)}
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  >
                    <option value="">Select Department</option>
                    <option value="waste_management_dep">Waste Management</option>
                    <option value="PVT">PVT</option>
                    <option value="Environmental_lab_dep">Environmental Lab</option>
                    <option value="accounts_dep">Accounts</option>
                    <option value="Human resources">Human Resources</option>
                    <option value="IT">Information Technology</option>
                    <option value="Administration">Administration</option>
                    <option value="QHSE_dep">QHSE</option>
                    <option value="Procurement_department">Procurement Department</option>
                               
                  </select>
                </div>
            )}
           

            {canRaiseMaintenance && (
              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="isMaintenance"
                    checked={isMaintenance}
                    onChange={(e) => {
                      setIsMaintenance(e.target.checked);
                      if (!e.target.checked) setAssetSubCategory("");
                    }}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                  <label htmlFor="isMaintenance" className="ml-2 block text-sm font-medium text-gray-700">
                    This is a maintenance request for a department asset
                  </label>
                </div>

                {isMaintenance && (
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Asset Sub-Category <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={assetSubCategory}
                      onChange={(e) => setAssetSubCategory(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white"
                      required
                    >
                      <option value="">Select the asset being maintained</option>
                      {assetSubCategories.map((sc) => (
                        <option key={sc} value={sc}>{sc}</option>
                      ))}
                    </select>
                    {assetSubCategories.length === 0 && (
                      <p className="mt-1 text-xs text-gray-500">
                        No asset sub-categories found. Add them in Asset Management first.
                      </p>
                    )}
                    <p className="mt-1 text-xs text-gray-500">
                      Once this request is fully approved, its total is added to this asset's maintenance expenditure.
                    </p>
                  </div>
                )}
              </div>
            )}

            <label className="block mb-2">Urgency</label>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              className="w-full p-2 border rounded mb-4"
              required
            >
              <option value="">Select Urgency</option>
              <option className="text-red-500" value="VeryUrgent">Very Urgent</option>
              <option value="Urgent">Urgent</option>
              <option value="NotUrgent">Not Urgent</option>
            </select>

            <div className="flex flex-col items-center justify-center w-full">
              <label className="w-64 h-32 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-blue-500 transition p-4">
                <input type="file" multiple className="hidden" onChange={handleFileChange} />
                {files.length === 0 ? (
                  <div className="flex flex-col items-center text-gray-500">
                    <FileText size={40} />
                    <p className="text-sm mt-2">Click or drag files here (not more than 16mb)</p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 mt-2 w-full">
                    {files.map((file, index) => (
                      <FileName
                        key={index}
                        name={file.name}
                        className="max-w-full bg-gray-200 text-gray-800 px-3 py-1 rounded-lg text-sm"
                      />
                    ))}
                  </div>
                )}
              </label>
            </div>

            <label className="block mb-2">Remarks/Message(Include Payment Details of third Party If Applicable)</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full p-2 border rounded mb-4"
              placeholder="(If Third party Involved, Include Payment Details)Describe your request..."
              required
            ></textarea>

            {targetDepartment!=="Procurement_department"&&
            (<div>

            <h3 className="text-xl font-semibold text-gray-800 mb-2">Item Entry(At Least One Required)</h3>
            <div className="mb-4 max-w-xs">
              <label htmlFor="order-currency" className="block">Currency</label>
              <select
                id="order-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.symbol} {c.name} ({c.code})
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">All prices in this request are in this currency.</p>
            </div>
            <AnimatePresence>
              {products.map((item, index) => (
                <motion.div
                  key={index}
                  className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4 mb-4"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                >
                  <div>

                  <label>Item Name(Request Name)</label>
                  <input
                    type="text"
                    placeholder="Requested Item"
                    value={item.name}
                    onChange={(e) => handleProductChange(index, "name", e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                 { /*<div>
                  <label>Quantity</label>
                  <input
                    type="number"
                    placeholder="Quantity"
                    value={item.quantity}
                    onChange={(e) => handleProductChange(index, "quantity", e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>*/}
                  <div>
                  <label htmlFor={`item-price-${index}`}>Unit Price(Or Total) in {currency}</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500 pointer-events-none" aria-hidden="true">
                      {currencySymbol(currency)}
                    </span>
                    <input
                      id={`item-price-${index}`}
                      type="number"
                      placeholder="Price"
                      value={item.price}
                      onChange={(e) => handleProductChange(index, "price", e.target.value)}
                      required
                      className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                  </div>
                  </div>
                  <motion.button
                    type="button"
                    onClick={() => removeProduct(index)}
                    className="px-2 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition"
                    whileHover={{ scale: 1.1 }}
                    >
                    Remove
                  </motion.button>
                </motion.div>
              ))}
            </AnimatePresence>
            <motion.button
              type="button"
              onClick={addProduct}
              className="p-2 y-4 w-full bg-green-500 text-white rounded-lg hover:bg-green-600 transition"
              variants={buttonVariants}
              whileHover="hover"
              >
              Add Product
            </motion.button>
              </div>
            )}
            <motion.button 
              type="submit" 
              className="w-full px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition flex justify-center items-center gap-2 mb-24"
              disabled={isSubmitting}
              whileHover={!isSubmitting ? { scale: 1.02 } : {}}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin h-5 w-5" />
                  <span>{STAGE_TEXT[stage] || "Processing Request..."}</span>
                </>
              ) : (
                "Create Request"
              )}
            </motion.button>
            {success && (
            <div role="status" className="p-4 flex justify-center items-center text-green-700 border-l-4 border-green-500 bg-green-100">
              {success}
            </div>
          )}
            {Error && (
            <div className="p-4 flex  justify-center items-center  text-red-600 border-l-4 border-red-500 bg-red-200">
              {Error}
            </div>
          )}
          </motion.form>
          )}
        </motion.div>
      </motion.div>
    </div>
  );
};

export default CreateOrder;