import { categoriesFor } from './categoryAccess';



function CategoryForm({ user, categories, formdata, handleInputChange }) {
  const filteredCategories = categoriesFor(user, categories);

  return (
    <div>
      <label htmlFor="category-field" className="block text-sm font-medium mb-1">Category</label>
      <select
        id="category-field"
        name="category"
        value={formdata.category}
        onChange={handleInputChange}
        className="w-full p-2 border rounded"
        required
      >
        <option value="">Select Category</option>
        {filteredCategories.map((category,index) => (
          <option key={category._id || index} value={category.name}>
            {category.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export default CategoryForm;
