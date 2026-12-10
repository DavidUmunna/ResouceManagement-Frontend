//import { Link } from "react-router-dom";
//import {Shield,Clipboard,MessageCircle} from "lucide-react"
function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    // Desktop: pinned to the bottom of the window on every page (FOOTER_HEIGHT; AppLayout
    // pads the content by the same amount so nothing hides behind it).
    // Mobile: stays at the end of the page, lifted above the fixed bottom navigation bar.
    <footer className="bg-gray-800 text-white h-10 mb-14 md:mb-0 md:fixed md:bottom-0 md:inset-x-0 md:z-10">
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