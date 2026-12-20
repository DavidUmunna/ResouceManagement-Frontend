//import { Link } from "react-router-dom";
//import {Shield,Clipboard,MessageCircle} from "lucide-react"
function Footer({ hideOnMobile = false }) {
  const currentYear = new Date().getFullYear();

  return (
    // Desktop: pinned to the bottom of the window on every page (h-10; AppLayout pads the
    // content by the same amount so nothing hides behind it).
    // Mobile with the bottom navigation bar (hideOnMobile): not shown, like a native app; the
    // copyright line is at the bottom of the account menu in navBar.jsx instead.
    // Mobile without it: at the end of the page, clear of the home indicator (pb-safe).
    <footer
      className={`bg-gray-800 text-white h-10 box-content pb-safe md:fixed md:bottom-0 md:inset-x-0 md:z-10 ${
        hideOnMobile ? "hidden md:block" : ""
      }`}
    >
      <div className="mx-auto max-w-full h-full px-4 sm:px-6 lg:px-8">
        <div className="flex h-full justify-center items-center">
          {/* Logo and copyright */}
          <div className="flex items-center">
      
            <span className="text-sm">
              © {currentYear} Halden Nigeria Ltd. All rights reserved.
            </span>
          </div>
          
         {/*

            
          <div className="flex gap-6">
            <Link to="/privacy" className="text-gray-300 hover:text-white text-sm">
              <Shield/>
            </Link>
            <Link to="/terms" className="text-gray-300 hover:text-white text-sm">
              <Clipboard/>
            </Link>
            <Link to="/contact" className="text-gray-300 hover:text-white text-sm">
              <MessageCircle/>
            </Link>
          </div>*/
        } 
        </div>
      </div>
    </footer>
  );
}

export default Footer;