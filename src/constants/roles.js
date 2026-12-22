// Single source of truth for route-level access control.
// Used by both ProtectedLayout (route guards) and Sidebar (nav visibility).
//
// Role NAME STRINGS must match exactly what the backend sends as user.role
// (fetched via /api/access → usercontext, and enumerated by rbac_service).
// If the backend renames a role, update it here too.

// Full access to the whole app: Directors can do everything global_admin can.
// Mirrors the backend's constants/access.constants.js.
export const SUPER_ADMIN_ROLES = ['global_admin', 'Director'];
export const isSuperAdmin = (user) => SUPER_ADMIN_ROLES.includes(user?.role);

export const PAYMENT_ROLES = ['financial_manager','Accounts'];
export const PAYMENT_DEPTS = ['accounts_dep', 'Accounts'];

export const ROUTE_ROLES = {
  assetsmanagement:    ['procurement_officer', 'human_resources', 'global_admin', 'Accountant', 'Financial_manager','Director'],
  supplierlist:        ['procurement_officer', 'global_admin', 'Director', 'internal_auditor'],
  inventorymanagement: ['procurement_officer', 'admin', 'human_resources', 'global_admin', 'Environmental_lab_manager', 'lab_supervisor', 'QHSE Coordinator','Director'],
  inventorylogs:       ['global_admin', 'Director', 'admin', 'QHSE Coordinator', 'lab_supervisor', 'procurement_officer', 'Environmental_lab_manager'],
  tenders:             ['global_admin', 'Director'],
  filetracking:        ['Contracts_manager', 'global_admin', 'Director'],
  // no entry for 'ai-tools' — every authenticated user can access it
  // Must match the backend's DEPARTMENT_ADMIN_ROLES (constants/department.constants.js).
  // Heads of department also get in via user.isHeadOfDepartment (see ROUTE_ALSO_ALLOWED).
  departmentassignment:['admin', 'global_admin', 'Director', 'human_resources'],
  skipstracking:       ['global_admin', 'Director', 'Waste Management Manager', 'Waste Management Supervisor', 'Logistics Manager'],
  monitoring:          ['global_admin', 'Director'],
  'leave-admin':       ['admin', 'global_admin', 'Director', 'human_resources'],
  'leave-summary':     ['Director', 'global_admin', 'human_resources'],
  'po-analytics':      [ 'global_admin', 'procurement_officer', 'Financial_manager', 'Director', 'Accountant', 'internal_auditor'],
  'performance':       ['admin', 'global_admin', 'Director', 'human_resources'],
  // Global admins only (not Director): mirrors requireGlobalAdmin in the backend's approvalSettings routes
  'approval-settings': ['global_admin'],
  // Global admins only (not Director): mirrors requireGlobalAdmin in the backend's usage routes
  usage:               ['global_admin'],
  // Routes with no entry are visible to every authenticated user
};

// Extra access that a role list can't express. Head of department is a relationship
// (Department.headOfDepartment), not a role, so /api/access sends user.isHeadOfDepartment.
export const ROUTE_ALSO_ALLOWED = {
  departmentassignment: (user) => Boolean(user?.isHeadOfDepartment),
};
