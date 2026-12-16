import { SUPER_ADMIN_ROLES } from '../../constants/roles';

// Roles that see every inventory category and get an "All Categories" filter.
// Admin roles must match ALL_CATEGORY_ROLES in the backend
// (constants/inventory.constants.js).
export const ALL_CATEGORY_ROLES = [
  'admin',
  ...SUPER_ADMIN_ROLES,
  'procurement_officer',
  'human_resources',
];

// Roles tied to one category.
const ROLE_CATEGORY = {
  QHSE_coordinator: 'HSE_materials',
  Environmental_lab_manager: 'lab_items',
  lab_supervisor: 'lab_items',
};

export const canSeeAllCategories = (user) => ALL_CATEGORY_ROLES.includes(user?.role);

// The categories a user may pick from. Roles not listed above see all.
export function categoriesFor(user, categories) {
  const list = Array.isArray(categories) ? categories : [];
  const only = ROLE_CATEGORY[user?.role];
  return only ? list.filter((cat) => cat.name === only) : list;
}
