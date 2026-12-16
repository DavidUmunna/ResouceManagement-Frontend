import { canSeeAllCategories, categoriesFor } from '../../../pages/inventorymanagement/categoryAccess';

const categories = [
  { _id: 1, name: 'procurement_items' },
  { _id: 2, name: 'lab_items' },
  { _id: 3, name: 'HSE_materials' },
  { _id: 4, name: 'Office_items' },
];
const names = (list) => list.map((c) => c.name);

describe('inventory category access', () => {
  test.each(['admin', 'global_admin', 'Director', 'procurement_officer', 'human_resources'])(
    '%s sees every category and the "All" filter', (role) => {
      expect(canSeeAllCategories({ role })).toBe(true);
      expect(names(categoriesFor({ role }, categories))).toEqual(names(categories));
    });

  test.each([
    ['QHSE_coordinator', ['HSE_materials']],
    ['Environmental_lab_manager', ['lab_items']],
    ['lab_supervisor', ['lab_items']],
  ])('%s is limited to its category', (role, expected) => {
    expect(canSeeAllCategories({ role })).toBe(false);
    expect(names(categoriesFor({ role }, categories))).toEqual(expected);
  });

  test('handles a missing user or category list', () => {
    expect(canSeeAllCategories(null)).toBe(false);
    expect(categoriesFor(undefined, undefined)).toEqual([]);
  });
});
