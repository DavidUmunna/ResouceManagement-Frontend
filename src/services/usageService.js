import axios from 'axios';
import * as Sentry from '@sentry/react';
import { isProd } from '../components/env';

// App usage (global admins): sign-ins, last active and key actions per person.
// Backend: routes/v2/usage.routes.js. The response is { success, data }.
const BASE = `${process.env.REACT_APP_API_URL}/api/v2/usage`;

export const USAGE_PERIODS = [7, 30, 90];

/** The message the server gave, or a fallback */
export const errorMessage = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.message || err?.message || fallback;

/** The usage report for the last `days` days (7, 30 or 90) */
export async function getUsageReport(days = 30) {
  try {
    const res = await axios.get(BASE, {
      params: { days },
      withCredentials: true,
      headers: { 'ngrok-skip-browser-warning': 'true' },
    });
    return res.data?.data;
  } catch (err) {
    // 4xx are shown on the page; only report the rest
    if (isProd && !(err.response?.status < 500)) {
      Sentry.captureMessage('Error loading app usage');
      Sentry.captureException(err);
    }
    throw err;
  }
}
