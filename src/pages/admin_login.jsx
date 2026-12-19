import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useUser } from "../components/usercontext";
import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { FiEye, FiEyeOff, FiClipboard, FiUsers, FiPackage, FiTruck } from "react-icons/fi";
import * as Sentry from "@sentry/react";
import { isProd } from "../components/env";
import AdminImg from "../components/assets/haldenlogo_copy.png";
// Public-domain (CC0) photos from StockSnap: cranes-construction-KOKXBB635S,
// engine-guages-0A130D5CED, building-construction-LWUD4HMYXY
import cranesPhoto from "../components/assets/login/cranes-sunset.jpg";
import gaugesPhoto from "../components/assets/login/plant-gauges.jpg";
import towerPhoto from "../components/assets/login/tower-construction.jpg";

// Layout follows the "Login Page (Community)" Figma design: a light form panel beside a
// full-height image panel. Brand gold replaces the design's red accent.
const PHOTOS = [
  { src: cranesPhoto, position: "60% center" },
  { src: gaugesPhoto, position: "center" },
  { src: towerPhoto, position: "center 30%" },
];
const PHOTO_INTERVAL_MS = 7000;

// Client names shown on the photo panel; change these for another client account
const CLIENT_NAME = "Halden";
const CLIENT_FULL_NAME = "Halden Nigeria Limited";

// What the platform does, shown as cards over the desktop photo
const FEATURES = [
  { icon: FiClipboard, title: "Requests & Procurement", text: "Raise requests, route approvals and track purchase orders." },
  { icon: FiUsers, title: "People & Leave", text: "Leave, staff records, tasks and performance reviews." },
  { icon: FiPackage, title: "Inventory & Assets", text: "Stock, assets and suppliers kept accurate in one place." },
  { icon: FiTruck, title: "Field Operations", text: "RFID skip tracking, schedules and site monitoring." },
];

const OVERLAYS = {
  light: "linear-gradient(to top, rgba(17,24,39,0.85) 0%, rgba(17,24,39,0.25) 55%, rgba(17,24,39,0.1) 100%)",
  // Darker everywhere so the heading and cards stay readable over any of the photos
  strong: "linear-gradient(to top, rgba(17,24,39,0.92) 0%, rgba(17,24,39,0.7) 50%, rgba(17,24,39,0.45) 100%)",
};

const ACCENT = "#E0A800";
const inputStyle = { boxShadow: "0 4px 10px rgba(0, 0, 0, 0.08)" };
const inputClass =
  "block w-full rounded-xl bg-white px-4 py-2.5 text-sm text-gray-900 outline-none border border-gray-300 " +
  "placeholder-gray-400 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-200 transition";

// Cross-fades through the photos; holds the first one when the user prefers reduced motion
function PhotoSlideshow({ className = "", overlay = "light" }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % PHOTOS.length), PHOTO_INTERVAL_MS);
    return () => clearInterval(id);
  }, [reduceMotion]);

  return (
    <div className={`absolute inset-0 overflow-hidden bg-gray-900 ${className}`} aria-hidden="true">
      <AnimatePresence initial={false}>
        <motion.img
          key={index}
          src={PHOTOS[index].src}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: PHOTOS[index].position }}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
        />
      </AnimatePresence>
      <div
        className="absolute inset-0"
        style={{ background: OVERLAYS[overlay] }}
      />
    </div>
  );
}

export default function Sign_in({ setAuth }) {
  const navigate = useNavigate();
  const { setUser } = useUser();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const [isVisible, setIsVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");

    setLoading(true);
    try {
      const API_URL = process.env.REACT_APP_API_URL;
      const response = await axios.post(
        `${API_URL}/api/admin-user/login`,
        { username, password },
        { withCredentials: true }
      );

      if (response.data.success === true) {
        setAuth(true);
        setUser(response.data.user);
        navigate("/admin/dashboard");
      } else {
        setError(response.data.message);
      }
    } catch (error) {
      if (error.response) {
        setError(error.response.data.message || "Login failed.");
        if (isProd) Sentry.captureException(error);
      } else if (error.request) {
        setError("Server is unreachable. Please check your connection.");
      } else {
        setError("An error occurred. Please try again.");
      }
    } finally {
      setLoading(false);
      if (!setAuth) {
        setUsername("");
        setPassword("");
      }
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col lg:grid lg:grid-cols-2" style={{ backgroundColor: "#F8F8F8" }} data-testid="pagelogin">
      {/* Mobile / tablet: photo header */}
      <div className="relative lg:hidden" style={{ height: "28vh", minHeight: 180 }}>
        <PhotoSlideshow />
      </div>

      {/* Form panel: a sheet over the photo on mobile, the left half on desktop */}
      <div
        className="relative -mt-6 flex flex-1 flex-col rounded-t-3xl px-6 pt-8 pb-10 lg:mt-0 lg:min-h-screen lg:rounded-none lg:justify-center lg:px-12"
        style={{ backgroundColor: "#F8F8F8" }}
      >
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="mx-auto w-full max-w-sm"
        >
          {/* Logo and company name, centred above the form as before */}
          <img
            src={AdminImg}
            alt="Halden"
            loading="eager"
            fetchpriority="high"
            className="mx-auto h-14 w-14"
          />
          <h2 className="mt-10 text-center text-2xl font-bold tracking-tight text-gray-900">
            Halden Nigeria Limited
          </h2>

          <form onSubmit={handleLogin} method="POST" className="mt-10 space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="username" className="block text-sm font-medium text-gray-900">
                  Username
                </label>
                <Link to="/" className="text-xs font-medium text-gray-500 hover:text-gray-900">
                  Home
                </Link>
              </div>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="Enter your username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={`mt-2 ${inputClass}`}
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-900">
                Password
              </label>
              <div className="relative mt-2">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pr-11`}
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-4 text-gray-500 hover:text-gray-800"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                </button>
              </div>
              <div className="mt-3 flex justify-end">
                <Link to="/forgotpassword" className="text-xs font-medium text-gray-900 hover:underline">
                  Forgot password?
                </Link>
              </div>
            </div>

            <div>
              <motion.button
                type="submit"
                disabled={loading}
                whileTap={{ scale: 0.98 }}
                className="flex w-full justify-center rounded-xl px-3 py-3 text-sm font-semibold text-gray-900 transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-yellow-300 disabled:opacity-70"
                style={{ backgroundColor: ACCENT, boxShadow: "0 4px 10px rgba(224, 168, 0, 0.3)" }}
              >
                {loading ? "Signing in..." : "Sign in"}
              </motion.button>
              <AnimatePresence>
                {error && (
                  <motion.div
                    role="alert"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="mt-4 flex items-center justify-center rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </form>

          <p className="mt-8 text-center text-xs text-gray-500">
            Can't sign in?{" "}
            <button
              type="button"
              onClick={() => setIsVisible(!isVisible)}
              className="font-semibold text-gray-900 hover:underline"
            >
              Contact IT Team
            </button>
          </p>

          {/* IT Contact Card */}
          <AnimatePresence>
            {isVisible && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="mt-6 w-full rounded-2xl border border-gray-200 bg-white p-6 shadow-lg"
              >
                <h2 className="text-lg font-semibold text-gray-900">IT Support</h2>
                <p className="mt-1 text-sm text-gray-600">Need help? Contact our IT team.</p>

                <div className="mt-4">
                  <p className="text-sm font-semibold text-gray-800">Email:</p>
                  <p className="text-sm text-gray-600">c.onu@haldengroup.ng</p>
                </div>

                <div className="mt-2">
                  <p className="text-sm font-semibold text-gray-800">Phone:</p>
                  <p className="text-sm text-gray-600">+2347068911690</p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsVisible(false)}
                  className="mt-5 w-full rounded-xl bg-gray-900 py-2.5 text-sm font-medium text-white transition hover:bg-gray-800"
                >
                  Close
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Desktop: full-height photo panel with what the platform does */}
      <div className="relative hidden lg:block">
        <PhotoSlideshow overlay="strong" />
        <div className="relative flex h-full flex-col justify-center p-12 xl:p-16">
          <h2 className="text-4xl font-extrabold leading-tight text-white xl:text-5xl">
            {CLIENT_NAME} <span style={{ color: ACCENT }}>Resource Management</span>
          </h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-gray-200">
            One platform for procurement, people, inventory and field operations across {CLIENT_FULL_NAME}.
          </p>

          <div className="mt-10 grid grid-cols-1 gap-3 xl:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="flex items-start gap-3 rounded-xl border border-white border-opacity-10 bg-white bg-opacity-10 p-4"
                style={{ backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
              >
                <div
                  className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg"
                  style={{ backgroundColor: "rgba(224, 168, 0, 0.2)", color: ACCENT }}
                >
                  <Icon size={18} aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-gray-300">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
