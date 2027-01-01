import {lazy,Suspense,useEffect} from "react";
import {useLocation} from "react-router-dom";
const Workspace = lazy(() => import("./pages/Workspace"));
const Discover = lazy(() => import("./pages/Discover"));
const Outreach = lazy(() => import("./pages/Outreach"));
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";

// Pages — create these on Days 3–6

import Login from "./pages/Login";
import Register from "./pages/Register";
const KanbanPage = lazy(() => import("./pages/KanbanPage"));
const ApplicationsPage = lazy(() => import("./pages/ApplicationsPage"));
const StatsPage = lazy(() => import("./pages/StatsPage"));

function Layout({ children }) {
  const {pathname} = useLocation();
  useEffect(()=>{window.scrollTo(0,0)},[pathname]);
  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-6"><Suspense fallback={<p role="status">Loading workspace…</p>}>{children}</Suspense></main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/home" element={<ProtectedRoute><Layout><Workspace /></Layout></ProtectedRoute>} />
          <Route path="/jobs" element={<ProtectedRoute><Layout><Discover /></Layout></ProtectedRoute>} />
          <Route path="/outreach" element={<ProtectedRoute><Layout><Outreach /></Layout></ProtectedRoute>} />
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected routes (placeholder) — uncomment when pages exist */}
          
          <Route
            path="/board"
            element={
              <ProtectedRoute>
                <Layout><KanbanPage /></Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/applications"
            element={
              <ProtectedRoute>
                <Layout><ApplicationsPage /></Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/stats"
            element={
              <ProtectedRoute>
                <Layout><StatsPage /></Layout>
              </ProtectedRoute>
            }
          />
         

          {/* Default redirect */}
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
