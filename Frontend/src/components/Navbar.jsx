
import {useState,useEffect} from "react";
import api from "../api/axios";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const links = [
  { to: "/home", label: "Home", icon: "M3 10L12 3l9 7v11h-6v-7H9v7H3z" },
  { to: "/jobs", label: "Jobs", icon: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M15 15l6 6" },
  { to: "/outreach", label: "Outreach", icon: "M3 5h18v14H3z M3 5l9 8 9-8" },
  { to: "/board",        label: "Board",        icon: "M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5zm0 9a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-1zm8-9a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5zm0 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-5z" },
  { to: "/applications", label: "Applications", icon: "M9 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 7 2 2 4-4" },
  { to: "/stats",        label: "Stats",        icon: "M9 19v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2zm0 0V9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v10m-6 0a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" },
  { to: "/account", label: "Plans", icon: "M3 6h18v13H3z M3 10h18 M7 15h4" },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const [alerts,setAlerts]=useState(0);
  useEffect(()=>{
    const refresh=()=>api.get("/outreach/jobs/alerts").then(r=>setAlerts(r.data.count)).catch(()=>{});
    refresh();
    window.addEventListener("jobsUpdated",refresh);
    return ()=>window.removeEventListener("jobsUpdated",refresh);
  },[]);
  const initials = user?.firstname
    ? user.firstname.slice(0, 1).toUpperCase()
    : "?";

  return (
    <nav className="overflow-x-auto border-b border-white/[0.06] bg-gray-950/80 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-2 md:px-5 h-15 flex items-center justify-between gap-4" style={{ height: "60px" }}>

        {/* ── Logo ── */}
        <div className="flex items-center gap-2.5 flex-shrink-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500 flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
            </svg>
          </div>
          <span className="font-bold text-white text-[15px] tracking-tight">
            Hire<span className="text-emerald-400">Track</span>
          </span>
        </div>

        {/* ── Nav pill ── */}
        <div className="flex items-center gap-0.5 bg-gray-900 border border-white/[0.07] rounded-xl p-1">
          {links.map(({ to, label, icon }) => (
            <NavLink
              aria-label={label} key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-2 md:px-2 py-1.5 rounded-lg text-[13px] font-medium transition-all duration-150 ${
                  isActive
                    ? "bg-white/10 text-white shadow-sm"
                    : "text-gray-500 hover:text-gray-300 hover:bg-white/5"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
                  </svg>
                  <span className="inline">{label}</span>{to==="/jobs"&&alerts>0&&<b title="Unread openings found in the last 24 hours" className="text-emerald-300">{alerts}</b>}
                </>
              )}
            </NavLink>
          ))}
        </div>

        {/* ── User area ── */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0">
              {initials}
            </div>
            {user && (
              <span className="text-[13px] text-gray-400 hidden sm:block">
                {user.firstname}
              </span>
            )}
          </div>
          <div className="w-px h-4 bg-white/10" />
          <button
            aria-label="Sign out" onClick={handleLogout}
            className="text-[13px] text-gray-500 hover:text-gray-200 transition-colors flex items-center gap-1.5"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            <span className="inline">Sign out</span>
          </button>
        </div>

      </div>
    </nav>
  );
}