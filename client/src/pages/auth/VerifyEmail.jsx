import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, LogIn, Mail, PenLine, ShieldAlert } from 'lucide-react';
import { AuthShell } from './AuthShell.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import { Spinner } from '../../components/ui/Feedback.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { authApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useDocumentTitle } from '../../hooks/index.js';
import { validateEmail } from '../../utils/validation.js';
import styles from './VerifyEmail.module.css';

/** The animated circle-and-check for a verified address. */
function VerifiedMark({ reduced }) {
  return (
    <span className={styles.mark} aria-hidden="true">
      <svg viewBox="0 0 56 56" width="56" height="56">
        <motion.circle
          cx="28"
          cy="28"
          r="25"
          fill="none"
          stroke="var(--sage)"
          strokeWidth="2"
          strokeLinecap="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        />
        <motion.path
          d="M17 29 L24.5 36 L39 20"
          fill="none"
          stroke="var(--sage)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.5, delay: 0.45, ease: 'easeOut' }}
        />
      </svg>
    </span>
  );
}

/** Send a fresh verification link. Never reveals whether the account exists. */
function ResendCard({ email: initialEmail }) {
  const toast = useToast();
  const [email, setEmail] = useState(initialEmail || '');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;

    const invalid = validateEmail(email);
    if (invalid) {
      setError(invalid);
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await authApi.resendVerification(email.trim());
      setSent(true);
      toast.mail('If that address belongs to an account, a fresh link is on its way.');
    } catch (err) {
      const apiErr = toApiError(err);
      setError(apiErr.details?.email || null);
      toast.fromError(err, 'We couldn’t send that just now. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.resend}>
      <h2 className={styles.resendTitle}>Need a fresh link?</h2>
      <p className={styles.resendCopy}>
        Verification links are short-lived for safety. Tell us where to send a new one.
      </p>
      <form className={styles.resendForm} onSubmit={handleSubmit} noValidate>
        <Field label="Email address" required error={error}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error}
              disabled={loading}
            />
          )}
        </Field>
        <Button type="submit" loading={loading} icon={Mail} block>
          Send a new link
        </Button>
      </form>
      {sent ? (
        <p className={styles.resendSent} role="status">
          <CheckCircle2 size={15} aria-hidden="true" />
          A fresh link is on its way — give it a minute, and peek in your spam folder too.
        </p>
      ) : null}
    </div>
  );
}

export default function VerifyEmail() {
  useDocumentTitle('Verify email');
  const [params] = useSearchParams();
  const token = params.get('token');
  const location = useLocation();
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const { user, isAuthenticated, updateUser } = useAuth();
  const toast = useToast();

  const [phase, setPhase] = useState(() => (token ? 'verifying' : 'inbox'));
  const [already, setAlready] = useState(false);
  const prefillEmail = location.state?.email || user?.email || '';

  // StrictMode mounts effects twice. The `cancelled` flag below only stops the
  // first run's *state updates* (its cleanup runs before the response lands) —
  // without a fire-once guard the verify request itself would be sent twice.
  const firedForToken = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setPhase('inbox');
      return undefined;
    }
    if (firedForToken.current === token) return undefined; // already asked the server
    firedForToken.current = token;

    (async () => {
      try {
        const data = await authApi.verifyEmail(token);
        if (!mountedRef.current) return;
        setAlready(Boolean(data?.alreadyVerified));
        setPhase('success');
        if (isAuthenticated) updateUser({ isEmailVerified: true });
        toast.success(
          data?.alreadyVerified
            ? 'This address was already confirmed — you’re all set.'
            : 'Your email is verified. The door is open.',
        );
      } catch (err) {
        if (!mountedRef.current) return;
        const apiErr = toApiError(err);
        setPhase('expired');
        if (apiErr.code === 'TOKEN_EXPIRED' || apiErr.code === 'TOKEN_INVALID') {
          toast.error(apiErr.message);
        } else {
          toast.fromError(err, 'We couldn’t verify that link. You can request a new one below.');
        }
      }
    })();

    return undefined;
    // `toast`/`updateUser` are stable; only the token should re-run verification.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  let title = 'Verifying your email';
  let subtitle = 'One breath — we’re reading your link.';
  if (phase === 'success') {
    title = 'Your email is verified';
    subtitle = already
      ? 'This address was confirmed earlier — nothing else to do here.'
      : 'Your first Spark is waiting.';
  } else if (phase === 'expired') {
    title = 'That link has expired';
    subtitle = 'Links are short-lived on purpose — it keeps your account yours.';
  } else if (phase === 'inbox') {
    title = 'Check your inbox';
    subtitle = 'We sent a verification link — click it and everything unlocks.';
  }

  return (
    <AuthShell
      title={title}
      subtitle={subtitle}
      footer={
        <>
          Remembered your password? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {phase === 'verifying' ? (
        <div className={styles.verifying}>
          <Spinner size={34} label="Verifying your spark" />
          <p className={styles.verifyingText}>Verifying your spark…</p>
          <p className={styles.verifyingSub}>
            We’re holding your link up to the light. This takes only a moment.
          </p>
        </div>
      ) : null}

      {phase === 'success' ? (
        <motion.div
          className={styles.success}
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <VerifiedMark reduced={reduced} />
          <p className={styles.successCopy}>
            {already
              ? 'Everything here is in order — this address was already verified.'
              : 'That’s it — this address is officially yours. Write whenever the moment feels right.'}
          </p>
          <div className={styles.actions}>
            <Button icon={PenLine} onClick={() => navigate('/write')}>
              Start writing
            </Button>
            <Button variant="ghost" onClick={() => navigate('/dashboard')}>
              Go to dashboard
            </Button>
          </div>
        </motion.div>
      ) : null}

      {phase === 'expired' ? (
        <div className={styles.expired}>
          <span className={styles.expiredIcon} aria-hidden="true">
            <ShieldAlert size={26} />
          </span>
          <p className={styles.expiredCopy}>
            Nothing is lost — only the link. Ask for a new one and we’ll send it right over.
          </p>
          <ResendCard email={prefillEmail} />
        </div>
      ) : null}

      {phase === 'inbox' ? (
        <div className={styles.inbox}>
          <span className={styles.inboxIcon} aria-hidden="true">
            <Mail size={28} />
          </span>
          <p className={styles.inboxCopy}>
            {prefillEmail ? (
              <>
                We sent a verification link to <strong>{prefillEmail}</strong>. Click it when it
                arrives and everything unlocks.
              </>
            ) : (
              <>We sent a verification link to your inbox. Click it when it arrives and everything unlocks.</>
            )}
          </p>
          <ResendCard email={prefillEmail} />
          {!isAuthenticated ? (
            <p className={styles.inboxLogin}>
              Already have an account with us? <Link to="/login">Sign in</Link>{' '}
              <LogIn size={13} aria-hidden="true" />
            </p>
          ) : null}
        </div>
      ) : null}
    </AuthShell>
  );
}
