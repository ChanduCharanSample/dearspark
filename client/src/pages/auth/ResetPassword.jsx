import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, KeyRound, RotateCcw, TimerOff } from 'lucide-react';
import { AuthShell } from './AuthShell.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import { PasswordStrength } from '../../components/auth/PasswordStrength.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { authApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useDocumentTitle } from '../../hooks/index.js';
import { validatePassword } from '../../utils/validation.js';
import styles from './ResetPassword.module.css';

const REDIRECT_DELAY = 1800;

export default function ResetPassword() {
  useDocumentTitle('Reset password');
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const toast = useToast();

  const [phase, setPhase] = useState(() => (token ? 'form' : 'expired'));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [reveal, setReveal] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [loading, setLoading] = useState(false);

  // A soft, automatic return to sign-in after a successful reset.
  useEffect(() => {
    if (phase !== 'done') return undefined;
    const timer = setTimeout(() => navigate('/login', { replace: true }), REDIRECT_DELAY);
    return () => clearTimeout(timer);
  }, [phase, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;

    const next = {
      password: validatePassword(password),
      confirm: password === confirm ? null : 'Both passwords need to match — almost there.',
    };
    const invalid = Object.fromEntries(Object.entries(next).filter(([, v]) => v));
    if (Object.keys(invalid).length > 0) {
      setErrors(invalid);
      return;
    }

    setErrors({});
    setFormError(null);
    setLoading(true);

    try {
      await authApi.resetPassword({ token, password });
      setPhase('done');
      toast.success('Your password has been updated. Every other session was signed out.');
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.code === 'TOKEN_EXPIRED' || apiErr.code === 'TOKEN_INVALID') {
        setPhase('expired');
        toast.error(apiErr.message);
      } else {
        setFormError(apiErr.message);
        toast.fromError(err, 'We couldn’t update your password. Try again in a moment.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={
        phase === 'done'
          ? 'Your password has been updated'
          : phase === 'expired'
            ? 'This link has quietly expired'
            : 'Choose a new password'
      }
      subtitle={
        phase === 'done'
          ? null
          : phase === 'expired'
            ? 'Reset links are short-lived on purpose — they protect your account while life happens.'
            : 'Take your time. The best passwords are the ones you’ll remember on a hard day.'
      }
      footer={
        phase === 'form' ? (
          <>
            Remembered your old one? <Link to="/login">Sign in</Link>
          </>
        ) : null
      }
    >
      {phase === 'form' ? (
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          {formError ? (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          ) : null}

          <Field label="New password" required error={errors.password} className={styles.pwField}>
            {({ id, describedBy }) => (
              <div className={styles.pwWrap}>
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  type={reveal ? 'text' : 'password'}
                  name="new-password"
                  autoComplete="new-password"
                  placeholder="Your new password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={errors.password}
                  disabled={loading}
                />
                <button
                  type="button"
                  className={styles.reveal}
                  onClick={() => setReveal((v) => !v)}
                  aria-label={reveal ? 'Hide new password' : 'Show new password'}
                  aria-pressed={reveal}
                >
                  {reveal ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
            )}
          </Field>

          <PasswordStrength password={password} confirmPassword={confirm} />

          <Field label="Confirm new password" required error={errors.confirm}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type={reveal ? 'text' : 'password'}
                name="confirm-password"
                autoComplete="new-password"
                placeholder="Once more, for certainty"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                error={errors.confirm}
                disabled={loading}
              />
            )}
          </Field>

          <Button type="submit" size="lg" block loading={loading} icon={KeyRound}>
            Update my password
          </Button>
        </form>
      ) : null}

      {phase === 'expired' ? (
        <motion.div
          className={styles.state}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className={styles.stateIcon} aria-hidden="true">
            <TimerOff size={26} />
          </span>
          <p className={styles.stateCopy}>
            Nothing is lost — the words you came to change are still yours. Ask for a fresh link and
            we’ll send one right over.
          </p>
          <Button icon={RotateCcw} onClick={() => navigate('/forgot-password')}>
            Request a new link
          </Button>
        </motion.div>
      ) : null}

      {phase === 'done' ? (
        <motion.div
          className={styles.state}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className={`${styles.stateIcon} ${styles.stateIconDone}`} aria-hidden="true">
            <KeyRound size={26} />
          </span>
          <p className={styles.stateCopy}>
            All other sessions were signed out — this device keeps the only key.
          </p>
          <Button onClick={() => navigate('/login', { replace: true })}>Go to sign in</Button>
          <p className={styles.stateAuto} role="status">
            Taking you there in a moment…
          </p>
        </motion.div>
      ) : null}
    </AuthShell>
  );
}
