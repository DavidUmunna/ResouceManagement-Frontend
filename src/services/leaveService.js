import axios from 'axios';
import * as Sentry from '@sentry/react';
import { isProd } from '../components/env';

const BASE = `${process.env.REACT_APP_API_URL}/api/v2/leave`;

const cfg = {
  withCredentials: true,
  headers: { 'ngrok-skip-browser-warning': 'true' },
};

function capture(msg, err) {
  if (isProd) {
    Sentry.captureMessage(msg);
    Sentry.captureException(err);
  }
}

export const createLeaveRequest = async (data) => {
  try {
    const res = await axios.post(`${BASE}/requests`, data, cfg);
    return res.data;
  } catch (err) {
    capture('Error creating leave request', err);
    throw err;
  }
};

export const getLeaveRequests = async (params = {}) => {
  try {
    const query = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v))
    ).toString();
    const url = query ? `${BASE}/requests?${query}` : `${BASE}/requests`;
    const res = await axios.get(url, cfg);
    return res.data;
  } catch (err) {
    capture('Error fetching leave requests', err);
    throw err;
  }
};

// Requests waiting for the current user's signature (supervisor, HOD, MD or HR step)
export const getAwaitingApproval = async () => {
  try {
    const res = await axios.get(`${BASE}/requests?scope=awaiting&limit=100`, cfg);
    return res.data;
  } catch (err) {
    capture('Error fetching requests awaiting approval', err);
    throw err;
  }
};

export const getLeaveRequest = async (id) => {
  try {
    const res = await axios.get(`${BASE}/requests/${id}`, cfg);
    return res.data;
  } catch (err) {
    capture('Error fetching leave request', err);
    throw err;
  }
};

// Names for the supervisor / reliever pickers on the form
export const getColleagues = async () => {
  try {
    const res = await axios.get(`${BASE}/colleagues`, cfg);
    return res.data;
  } catch (err) {
    capture('Error fetching colleagues', err);
    throw err;
  }
};

export const approveLeaveRequest = async (id, adminComment = '') => {
  try {
    const res = await axios.put(`${BASE}/requests/${id}/approve`, { adminComment }, cfg);
    return res.data;
  } catch (err) {
    capture('Error approving leave request', err);
    throw err;
  }
};

export const rejectLeaveRequest = async (id, adminComment = '') => {
  try {
    const res = await axios.put(`${BASE}/requests/${id}/reject`, { adminComment }, cfg);
    return res.data;
  } catch (err) {
    capture('Error rejecting leave request', err);
    throw err;
  }
};

export const cancelLeaveRequest = async (id) => {
  try {
    const res = await axios.delete(`${BASE}/requests/${id}`, cfg);
    return res.data;
  } catch (err) {
    capture('Error cancelling leave request', err);
    throw err;
  }
};

export const deleteLeaveRequest = async (id) => {
  try {
    const res = await axios.delete(`${BASE}/requests/${id}/hard`, cfg);
    return res.data;
  } catch (err) {
    capture('Error deleting leave request', err);
    throw err;
  }
};

export const getMyBalance = async () => {
  try {
    const res = await axios.get(`${BASE}/balance`, cfg);
    return res.data;
  } catch (err) {
    capture('Error fetching leave balance', err);
    throw err;
  }
};

export const getUserBalance = async (userId) => {
  try {
    const res = await axios.get(`${BASE}/balance/${userId}`, cfg);
    return res.data;
  } catch (err) {
    capture('Error fetching user leave balance', err);
    throw err;
  }
};

export const updateEntitlement = async (userId, leaveType, entitlement) => {
  try {
    const res = await axios.put(`${BASE}/balance/${userId}`, { leaveType, entitlement }, cfg);
    return res.data;
  } catch (err) {
    capture('Error updating entitlement', err);
    throw err;
  }
};

// Drops an admin override so the type goes back to the user's category/policy value
export const resetEntitlement = async (userId, leaveType) => {
  try {
    const res = await axios.put(`${BASE}/balance/${userId}`, { leaveType, reset: true }, cfg);
    return res.data;
  } catch (err) {
    capture('Error resetting entitlement', err);
    throw err;
  }
};

// HR: "accrued days from previous leave year"
export const setCarriedOver = async (userId, leaveType, carriedOver) => {
  try {
    const res = await axios.put(`${BASE}/balance/${userId}`, { leaveType, carriedOver }, cfg);
    return res.data;
  } catch (err) {
    capture('Error setting carried-over days', err);
    throw err;
  }
};

// HR: staff ID, date of joining, position (printed on form LF 01)
export const updateEmployeeDetails = async (userId, details) => {
  try {
    const res = await axios.put(`${BASE}/employee/${userId}`, details, cfg);
    return res.data;
  } catch (err) {
    capture('Error updating employee details', err);
    throw err;
  }
};

// ── Leave allowance (Finance section of LF 01) ───────────────────────────────
// HR: "Leave Allowance Due" in naira; null clears an amount that isn't paid yet
export const setAllowanceDue = async (requestId, amount) => {
  try {
    const res = await axios.put(`${BASE}/requests/${requestId}/allowance`, { amount }, cfg);
    return res.data;
  } catch (err) {
    capture('Error setting leave allowance', err);
    throw err;
  }
};

// Finance: "Leave Allowance Paid", with an optional voucher / transfer reference
export const markAllowancePaid = async (requestId, reference = '') => {
  try {
    const res = await axios.put(`${BASE}/requests/${requestId}/allowance/paid`, { reference }, cfg);
    return res.data;
  } catch (err) {
    capture('Error recording leave allowance payment', err);
    throw err;
  }
};

// status: 'due' | 'paid' | '' (both)
export const getAllowances = async (params = {}) => {
  try {
    const res = await axios.get(`${BASE}/allowances`, { ...cfg, params });
    return res.data;
  } catch (err) {
    capture('Error loading leave allowances', err);
    throw err;
  }
};

// category: 'MANAGER' | 'ASSISTANT_MANAGER' | 'SENIOR' | 'JUNIOR' | null (clear)
export const setLeaveCategory = async (userId, category) => {
  try {
    const res = await axios.put(`${BASE}/category/${userId}`, { category }, cfg);
    return res.data;
  } catch (err) {
    capture('Error setting leave category', err);
    throw err;
  }
};

export const exportLeaveRequests = async (params = {}) => {
  const query = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v))
  ).toString();
  const url = query ? `${BASE}/requests/export?${query}` : `${BASE}/requests/export`;
  const res = await axios.get(url, { ...cfg, responseType: 'blob' });
  const filename = `leave_requests_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([res.data]));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
};

export const getPolicy = async () => {
  try {
    const res = await axios.get(`${BASE}/policy`, cfg);
    return res.data;
  } catch (err) {
    capture('Error fetching leave policy', err);
    throw err;
  }
};

export const updatePolicy = async (values) => {
  try {
    const res = await axios.put(`${BASE}/policy`, values, cfg);
    return res.data;
  } catch (err) {
    capture('Error updating leave policy', err);
    throw err;
  }
};
