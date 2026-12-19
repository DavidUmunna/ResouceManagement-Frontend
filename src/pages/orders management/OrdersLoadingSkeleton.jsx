// Loading placeholder for the request list's results area: skeleton cards
// spaced like the real list items
const OrdersLoadingSkeleton = () => (
  <div className="space-y-3 p-2 sm:p-3" data-testid="orders-loading-skeleton">
    {[...Array(4)].map((_, i) => (
      <div key={i} className="bg-white rounded-lg shadow-sm border border-gray-100 p-4">
        <div className="animate-pulse">
          <div className="flex justify-between items-start">
            <div className="space-y-2 w-2/3">
              <div className="h-4 bg-gray-200 rounded w-1/2" />
              <div className="h-3 bg-gray-100 rounded w-1/3" />
            </div>
            <div className="h-6 w-20 bg-gray-100 rounded-full" />
          </div>
          <div className="mt-4 h-3 bg-gray-100 rounded w-full" />
          <div className="mt-2 h-3 bg-gray-100 rounded w-4/5" />
        </div>
      </div>
    ))}
  </div>
);

export default OrdersLoadingSkeleton;
