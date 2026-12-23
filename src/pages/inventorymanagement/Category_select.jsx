import { canSeeAllCategories, categoriesFor } from './categoryAccess';



function CategorySelect({ user, categories,selectedCategory, setSearchTerm, searchTerm,setSelectedCategory, className = 'mb-4', placeholder = 'Search items...' }) {
  const filteredCategories = categoriesFor(user, categories);

  return (
     <div className={`${className} flex flex-col md:flex-row gap-4`}>
              <input
                type="search"
                aria-label="Search"
                placeholder={placeholder}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="p-2 border rounded flex-grow"
              />
              <select
                aria-label="Filter by category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="p-2 border rounded"
              >
                {(canSeeAllCategories(user) || filteredCategories.length > 1) && <option value="All">All Categories</option>}
                {(Array.isArray(categories) && categories.length > 0) ? (
                filteredCategories?.map((category,index) => (
                    <option key={category?._id || index} value={category?.name || ""}>
                {category?.name || "Unnamed Category"}
              </option>
            ))
          ) : (
            <option disabled>No categories available</option>
          )}
              </select>
            </div>
  );
}

export default CategorySelect;
