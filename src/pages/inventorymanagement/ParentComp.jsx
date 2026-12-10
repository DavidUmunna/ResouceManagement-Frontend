// ParentComponent.jsx
import { useState } from 'react';
import InventoryManagement from './Inventorymanagement';
import RecentActivity from './recentactivity';

const ParentComponent = () => {
  // A counter, not a true/false toggle: two quick changes would flip a
  // toggle back to its old value and the activity log would not refresh.
  const [refreshActivities, setRefreshActivities] = useState(0);
  const [loading,setloading]=useState(false)

    if (loading){
      return <div className='flex justify-center  items-center h-screen'>
              <div className='animate-spin rounded-full h-12 w-12 border-4 border-blue-200 border-t-transparent'>
                 
              </div>
           </div>;
    }

  return (
    <div className="container mx-auto p-4 mt-20 ">
      <div className="flex flex-col lg:flex-row gap-6">
        

          <InventoryManagement 
            onInventoryChange={() => setRefreshActivities(prev => prev + 1)} 
            setloading={setloading}
            loading={loading}
            />
        
          <RecentActivity 
            refreshFlag={refreshActivities}
            className="lg:w-1/3 "
          />
      </div>
    </div>
  );
};

export default ParentComponent