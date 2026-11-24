import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { LoadingVeil } from '../ui/Feedback.jsx';

/**
 * Route guards. These are UX only — the backend re-checks every single
 * request. Never treat client-side gating as security.
 */

/** Must be signed in. */
export function RequireAuth() {
  const { user, booting } = useAuth();
  const location = useLocation();

  if (booting) return <LoadingVeil label="Finding your sparks…" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  return <Outlet />;
}

/** Must be signed in AND an administrator. */
export function RequireAdmin() {
  const { user, booting } = useAuth();
  const location = useLocation();

  if (booting) return <LoadingVeil label="Checking clearance…" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

/** For /login and /register — bounce signed-in people to their desk. */
export function RequireGuest() {
  const { user, booting } = useAuth();
  const location = useLocation();

  if (booting) return <LoadingVeil label="Finding your sparks…" />;
  if (user) {
    const from = location.state?.from;
    return <Navigate to={from && !from.startsWith('/login') && !from.startsWith('/register') ? from : '/dashboard'} replace />;
  }
  return <Outlet />;
}

/** Optional: require a verified email before entering a section. */
export function RequireVerified() {
  const { user, booting } = useAuth();
  if (booting) return <LoadingVeil label="Finding your sparks…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isEmailVerified) return <Navigate to="/verify-email" state={{ email: user.email }} replace />;
  return <Outlet />;
}

export default RequireAuth;
