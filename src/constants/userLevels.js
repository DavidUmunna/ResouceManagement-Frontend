// A staff member's level, set by hand on the Users page. Empty until someone sets it.
// Must match the backend's constants/userLevel.constants.js (anything else is refused on save).
// Not the same as the leave category, which decides annual leave.
export const USER_LEVELS = [
  { value: 'SENIOR_MANAGER', label: 'Senior Manager' },
  { value: 'MANAGER', label: 'Manager' },
  { value: 'ASSISTANT_MANAGER', label: 'Assistant Manager' },
  { value: 'SENIOR_STAFF', label: 'Senior Staff' },
  { value: 'JUNIOR_STAFF', label: 'Junior Staff' },
];

export const userLevelLabel = (value) => USER_LEVELS.find((l) => l.value === value)?.label || '';
