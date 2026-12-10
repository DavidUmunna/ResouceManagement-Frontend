// Mirrors the backend's constants/leave.constants.js. Keep the two in step.

// Leave types a request can use, in display order. ('Emergency' was renamed to 'Casual';
// 'Paternity' and 'Sick' were removed because they aren't on HR's staff sheet. Old requests may
// still show them.)
export const LEAVE_TYPES = ['Annual', 'Casual', 'Maternity', 'Exam', 'Compassionate', 'Unpaid'];

// Staff grade; decides annual leave. Stored on the user as the code.
export const LEAVE_CATEGORIES = ['MANAGER', 'ASSISTANT_MANAGER', 'SENIOR', 'JUNIOR'];

export const CATEGORY_LABELS = {
  MANAGER: 'Manager',
  ASSISTANT_MANAGER: 'Assistant Manager',
  SENIOR: 'Senior',
  JUNIOR: 'Junior',
};

// HR staff sheet, in working days (1 week = 5). Used for "Reset to sheet values".
export const DEFAULT_ANNUAL_BY_CATEGORY = { MANAGER: 20, ASSISTANT_MANAGER: 20, SENIOR: 15, JUNIOR: 10 };
export const DEFAULT_FLAT_ENTITLEMENTS = {
  Casual: 3,
  Maternity: 60,
  Exam: 5,
  Compassionate: 5,
  Unpaid: 0,
};

// Every type except Annual is the same for all categories
export const FLAT_LEAVE_TYPES = LEAVE_TYPES.filter((t) => t !== 'Annual');

const humanizeRole = (role) =>
  role ? role.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '';

// Default staff ID: the first 5 digits of the user ID, skipping its letters
// (6a1d7bba657b… -> 61765). Two people can occasionally get the same one; HR sees a warning
// in Leave admin and can type a real staff number instead.
export const defaultStaffId = (userId) => String(userId || '').replace(/\D/g, '').slice(0, 5);

// What form LF 01 prints for a person. HR can enter each value in Leave admin; until they do,
// the staff ID comes from the user ID (above), the position is their role, and the date of
// joining is when their account was created.
export const staffDetails = (u = {}) => ({
  staffId: u.employeeId || defaultStaffId(u._id),
  position: u.position || humanizeRole(u.role),
  joiningDate: u.joiningDate || u.createdAt || null,
});

export const categoryLabel = (code) => CATEGORY_LABELS[code] || 'Not set';

// ── Form LF 01 approval chain ────────────────────────────────────────────────
// Supervisor (chosen by the employee) -> Head of Department -> Managing Director -> HR
export const APPROVAL_STAGES = ['SUPERVISOR', 'HOD', 'MD', 'HR'];
export const STAGE_LABELS = {
  SUPERVISOR: 'Supervisor',
  HOD: 'Head of Department',
  MD: 'Managing Director',
  HR: 'Human Resources',
};
// Requests from before the chain have no stage; HR decides them.
export const stageLabel = (request) =>
  request?.status === 'Pending' ? STAGE_LABELS[request.stage || 'HR'] : null;

// Planned leave should be applied for at least 2 weeks ahead (warned, not blocked)
export const NOTICE_DAYS = 14;
export const NOTICE_LEAVE_TYPES = ['Annual', 'Exam'];

export const DECLARATION =
  'I wish to apply for leave in accordance to Halden Condition of Employment.';

// 'YYYY-MM-DD' -> local Date at midnight (avoids the UTC shift of new Date('YYYY-MM-DD'))
export const parseDay = (s) => {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;

// Mon–Fri days from start to end inclusive — same count as the server
export function workingDaysBetween(start, end) {
  if (!start || !end || end < start) return 0;
  let n = 0;
  const d = new Date(start);
  while (d <= end) {
    if (!isWeekend(d)) n += 1;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

// "Date of resumption": first weekday after the last day of leave
export function nextWorkingDay(date) {
  const d = new Date(date);
  do d.setDate(d.getDate() + 1);
  while (isWeekend(d));
  return d;
}

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
