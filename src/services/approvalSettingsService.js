import axios from 'axios';
import * as Sentry from '@sentry/react';
import { isProd } from '../components/env';

// Approval settings (global admins): who approves purchase requests per department.
// Backend: routes/v2/approvalSettings.routes.js. Every response is { success, data }.
const BASE = `${process.env.REACT_APP_API_URL}/api/v2/approval-settings`;

const cfg = {
  withCredentials: true,
  headers: { 'ngrok-skip-browser-warning': 'true' },
};

async function call(label, request) {
  try {
    const res = await request();
    return res.data?.data;
  } catch (err) {
    // 4xx are the admin's to fix (shown on the page); only report the rest
    if (isProd && !(err.response?.status < 500)) {
      Sentry.captureMessage(label);
      Sentry.captureException(err);
    }
    throw err;
  }
}

/** The message the server gave, or a fallback */
export const errorMessage = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.message || err?.message || fallback;

const dept = (department) => `${BASE}/departments/${encodeURIComponent(department)}`;

export const getApprovalSettings = () =>
  call('Error loading approval settings', () => axios.get(BASE, cfg));

export const searchEligibleApprovers = (search = '') =>
  call('Error searching approvers', () => axios.get(`${BASE}/eligible-approvers`, { ...cfg, params: { search } }));

export const previewDepartment = (department) =>
  call('Error previewing approvers', () => axios.get(`${dept(department)}/preview`, cfg));

export const saveDepartmentRule = (department, body) =>
  call('Error saving approval rule', () => axios.put(dept(department), body, cfg));

export const removeDepartmentRule = (department) =>
  call('Error removing approval rule', () => axios.delete(dept(department), cfg));

export const saveLevel2 = (body) =>
  call('Error saving Level 2 reviewers', () => axios.put(`${BASE}/level2`, body, cfg));

export const removeLevel2 = () =>
  call('Error removing Level 2 rule', () => axios.delete(`${BASE}/level2`, cfg));

export const importCurrentSetup = () =>
  call('Error importing approval setup', () => axios.post(`${BASE}/import`, {}, cfg));

export const getApproversOverview = () =>
  call('Error loading approvers', () => axios.get(`${BASE}/approvers`, cfg));

export const reassignPending = (fromUserId, toUserId) =>
  call('Error reassigning approvals', () =>
    axios.post(`${BASE}/approvers/${encodeURIComponent(fromUserId)}/reassign`, { toUserId }, cfg));
