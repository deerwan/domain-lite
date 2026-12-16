import { lazy, Suspense, useEffect, useState } from "react";
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation
} from "react-router-dom";
import { Spin } from "antd";
import ErrorBoundary from "@/components/ErrorBoundary";
import RequireAuth from "@/components/RequireAuth";
import AppLayout from "@/layout/AppLayout";
import { useAuthStore } from "@/store/auth";

const Login = lazy(() => import("@/pages/Login"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Domains = lazy(() => import("@/pages/Domains"));
const DnsAccounts = lazy(() => import("@/pages/DnsAccounts"));
const DnsRecords = lazy(() => import("@/pages/DnsRecords"));
const Notify = lazy(() => import("@/pages/Notify"));
const CalendarPage = lazy(() => import("@/pages/Calendar"));
const RecordLogs = lazy(() => import("@/pages/RecordLogs"));
const NotFound = lazy(() => import("@/pages/NotFound"));

function PageLoading() {
  return (
    <div style={{ minHeight: 320, display: "grid", placeItems: "center" }}>
      <Spin size="large" />
    </div>
  );
}

function AppRoutes() {
  const token = useAuthStore(state => state.token);
  const fetchMe = useAuthStore(state => state.fetchMe);
  const logout = useAuthStore(state => state.logout);
  const [ready, setReady] = useState(!token);

  useEffect(() => {
    if (!token) {
      setReady(true);
      return;
    }
    let active = true;
    fetchMe()
      .catch(() => {
        if (active) logout();
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!ready) {
    return (
      <div style={{ height: "100vh", display: "grid", placeItems: "center" }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route
          path="/login"
          element={token ? <Navigate to="/" replace /> : <Login />}
        />
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="domains" element={<Domains />} />
            <Route path="dns-accounts" element={<DnsAccounts />} />
            <Route path="dns-records" element={<DnsRecords />} />
            <Route path="notify" element={<Notify />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="record-logs" element={<RecordLogs />} />
            <Route path="404" element={<NotFound />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function AppShell() {
  const location = useLocation();
  return (
    <ErrorBoundary key={location.pathname}>
      <AppRoutes />
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AppShell />
    </HashRouter>
  );
}
