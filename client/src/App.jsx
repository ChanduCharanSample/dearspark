import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { PublicLayout } from './components/layout/PublicLayout.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { RequireAdmin, RequireAuth, RequireGuest, RequireVerified } from './components/guards/Guards.jsx';
import { LoadingVeil } from './components/ui/Feedback.jsx';

/* ── Public pages ── */
const Landing = lazy(() => import('./pages/Landing.jsx'));
const Discover = lazy(() => import('./pages/Discover.jsx'));
const StaticPage = lazy(() => import('./pages/StaticPage.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

/* ── Auth ── */
const Login = lazy(() => import('./pages/auth/Login.jsx'));
const Register = lazy(() => import('./pages/auth/Register.jsx'));
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail.jsx'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword.jsx'));

/* ── App ── */
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard.jsx'));
const SparksList = lazy(() => import('./pages/dashboard/SparksList.jsx'));
const Received = lazy(() => import('./pages/dashboard/Received.jsx'));
const Write = lazy(() => import('./pages/write/WritePage.jsx'));
const SparkDetail = lazy(() => import('./pages/SparkDetail.jsx'));
const OpenSpark = lazy(() => import('./pages/OpenSpark.jsx'));
const OpenSparkShare = lazy(() => import('./pages/OpenSparkShare.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));

/* ── Admin ── */
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers.jsx'));
const AdminUserDetail = lazy(() => import('./pages/admin/AdminUserDetail.jsx'));
const AdminLetters = lazy(() => import('./pages/admin/AdminLetters.jsx'));
const AdminLetterDetail = lazy(() => import('./pages/admin/AdminLetterDetail.jsx'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports.jsx'));
const AdminAnalytics = lazy(() => import('./pages/admin/AdminAnalytics.jsx'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings.jsx'));

function RouteFallback() {
  return <LoadingVeil label="Gathering sparks…" />;
}

export default function App() {
  const location = useLocation();

  return (
    <Suspense fallback={<RouteFallback />}>
      <AnimatePresence mode="wait" initial={false}>
        <Routes location={location} key={location.pathname}>
          {/* ── Public ── */}
          <Route element={<PublicLayout />}>
            <Route index element={<Landing />} />
            <Route path="discover" element={<Discover />} />
            <Route path="discover/:id" element={<Discover />} />
            <Route path="about" element={<StaticPage page="about" />} />
            <Route path="how-it-works" element={<StaticPage page="how" />} />
            <Route path="privacy" element={<StaticPage page="privacy" />} />
            <Route path="terms" element={<StaticPage page="terms" />} />
            <Route path="contact" element={<StaticPage page="contact" />} />

            {/* Guests only */}
            <Route element={<RequireGuest />}>
              <Route path="login" element={<Login />} />
              <Route path="register" element={<Register />} />
            </Route>

            {/* Verification & reset are reachable signed-in or out */}
            <Route path="verify-email" element={<VerifyEmail />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="reset-password" element={<ResetPassword />} />

            <Route path="*" element={<NotFound />} />
          </Route>

          {/* Opening a delivered Spark works signed-in or out — the one-time
              ?k= link from the delivery email carries the authority. */}
          <Route path="open/:id" element={<OpenSpark />} />

          {/* Private shareable letter link — unauthenticated, unlisted. */}
          <Route path="open-spark/:token" element={<OpenSparkShare />} />

          {/* ── Signed-in app ── */}
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="dashboard/sparks" element={<SparksList />} />
              <Route path="dashboard/received" element={<Received />} />
              <Route path="sparks/:id" element={<SparkDetail />} />
              <Route path="profile" element={<Profile />} />
            </Route>

            {/* Writing gets its own full-bleed canvas */}
            <Route path="write" element={<Write />} />
          </Route>

          {/* ── Admin ── */}
          <Route element={<RequireAdmin />}>
            <Route element={<AppShell variant="admin" />}>
              <Route path="admin" element={<AdminDashboard />} />
              <Route path="admin/users" element={<AdminUsers />} />
              <Route path="admin/users/:id" element={<AdminUserDetail />} />
              <Route path="admin/letters" element={<AdminLetters />} />
              <Route path="admin/letters/:id" element={<AdminLetterDetail />} />
              <Route path="admin/reports" element={<AdminReports />} />
              <Route path="admin/analytics" element={<AdminAnalytics />} />
              <Route path="admin/settings" element={<AdminSettings />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/404" replace />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
  );
}
