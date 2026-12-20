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
  // The Navbar also renders the fixed bottom navigation bar on mobile
  const hasBottomNav = !isLoading && Boolean(user);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Persistent Navbar */}
      {isLoading ? <NavbarSkeleton /> : 
      user &&(

        <Navbar />
      )
      }
      
      {/* Animated content area */}
      {/* Bottom padding so the end of every page stays visible: on mobile the bottom navigation
          bar plus the home indicator (pb-bottom-nav, index.css); from md the fixed footer (h-10) */}
      <main className={`flex-1 relative ${hasBottomNav ? "pb-bottom-nav" : "md:pb-10"}`}>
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
      <Footer hideOnMobile={hasBottomNav} />
    </div>
  );
}

export default AppLayout;