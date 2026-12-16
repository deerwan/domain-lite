import { lazy, Suspense, useEffect, useState } from "react";
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation
} from "react-router-dom";
import { Alert, Button, Spin } from "antd";
import ErrorBoundary from "@/components/ErrorBoundary";
import RequireAuth from "@/components/RequireAuth";
import AppLayout from "@/layout/AppLayout";
import { getSetupStatus } from "@/api/auth";
import { errorMessage } from "@/lib/http";
import { useAuthStore } from "@/store/auth";

const Login = lazy(() => import("@/pages/Login"));
const Setup = lazy(() => import("@/pages/Setup"));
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
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const status = await getSetupStatus();
        if (!active) return;
        setInitialized(status.data.initialized);
        if (!status.data.initialized) {
          logout();
        } else if (token) {
          try {
            await fetchMe();
          } catch {
            logout();
          }
        }
      } catch (error) {
        if (active) setLoadError(errorMessage(error));
      } finally {
        if (active) setReady(true);
      }
    };
    void load();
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

  if (loadError || initialized === null) {
    return (
      <div style={{ maxWidth: 560, margin: "12vh auto", padding: 24 }}>
        <Alert
          type="error"
          showIcon
          message="无法读取初始化状态"
          description={loadError || "请检查服务状态后重试。"}
          action={<Button onClick={() => window.location.reload()}>重试</Button>}
        />
      </div>
    );
  }

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route
          path="/setup"
          element={
            initialized ? (
              <Navigate to={token ? "/" : "/login"} replace />
            ) : (
              <Setup onComplete={() => setInitialized(true)} />
            )
          }
        />
        <Route
          path="/login"
          element={
            !initialized ? <Navigate to="/setup" replace /> : token ? <Navigate to="/" replace /> : <Login />
          }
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
        <Route path="*" element={!initialized ? <Navigate to="/setup" replace /> : <NotFound />} />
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
