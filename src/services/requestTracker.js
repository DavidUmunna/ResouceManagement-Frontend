import axios from 'axios';

/**
 * Keeps track of the axios requests in flight, so the page-transition loader can wait
 * until a newly opened page has its data. Every service uses the shared axios instance,
 * so one pair of interceptors sees all of them.
 */
// Ids only go up, so "started after X" is a plain comparison (no clocks involved)
const inFlight = new Set();
const listeners = new Set();
let nextId = 0;
let installed = false;

const notify = () => listeners.forEach((listener) => listener());

const finish = (config) => {
  const id = config?.__requestTrackerId;
  if (id != null && inFlight.delete(id)) notify();
};

export function installRequestTracker(instance = axios) {
  if (installed) return;
  installed = true;
  instance.interceptors.request.use((config) => {
    const id = ++nextId;
    config.__requestTrackerId = id;
    inFlight.add(id);
    notify();
    return config;
  });
  instance.interceptors.response.use(
    (response) => {
      finish(response.config);
      return response;
    },
    (error) => {
      finish(error?.config);
      return Promise.reject(error);
    }
  );
}

// A marker for "now": requests started after this call have a higher id
export const requestMark = () => nextId;

// How many requests started after `mark` (from requestMark) are still waiting for a reply
export function pendingSince(mark) {
  let count = 0;
  inFlight.forEach((id) => {
    if (id > mark) count += 1;
  });
  return count;
}

// Called whenever a request starts or ends. Returns an unsubscribe function.
export function subscribeToRequests(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Tests only
export function resetRequestTracker() {
  inFlight.clear();
  listeners.clear();
}
