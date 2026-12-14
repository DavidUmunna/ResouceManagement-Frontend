import React, { Suspense } from "react";
import { Outlet } from "react-router-dom";
import Navbar from "./navBar";
import { motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import NavbarSkeleton from "../skeletons/Navbar_skeleton";
import { useUser } from "./usercontext";
import Footer from "./Footer/footer";
import PageLoader from "./PageLoader";
import RouteTransitionLoader from "./RouteTransitionLoader";

function AppLayout({ isLoading = false }) {
  const location = useLocation();
  const user=useUser();

  return (
    <div className="flex min-h-screen flex-col">
      {/* Persistent Navbar */}
      {isLoading ? <NavbarSkeleton /> : 
      user &&(

        <Navbar />
      )
      }
      
      {/* Animated content area */}
      {/* md:pb-10 = the fixed footer's height (h-10), so the end of every page stays visible */}
      <main className="flex-1 relative md:pb-10">
        {/* The one loading screen for every page change; see RouteTransitionLoader */}
        <RouteTransitionLoader />
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ 
            duration: 0.25,
            ease: "easeInOut",
            type: "tween" 
          }}
          className="relative "
        >
          {/* Lazy pages: same loading screen while their code downloads, navbar stays */}
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </motion.div>
      </main>
      {/* Always rendered: hiding it while the page loads made it jump in and out */}
      <Footer />
    </div>
  );
}

export default AppLayout;