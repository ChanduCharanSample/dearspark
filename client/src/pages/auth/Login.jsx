import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Sparkles } from 'lucide-react';
import { AuthShell } from './AuthShell.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { toApiError } from '../../api/client.js';
import { useDocumentTitle } from '../../hooks/index.js';
import { validateEmail, validateRequired } from '../../utils/validation.js';
import styles from './Login.module.css';

const FIELD_KEYS = ['email', 'password'];

export default function Login() {
  useDocumentTitle('Sign in');
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reveal, setReveal] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;

    const next = {
      email: validateEmail(email),
      password: validateRequired(password, 'Enter your password.'),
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
      const user = await login({
        email: email.trim(),
        password,
        remember,
      });
      const first = user?.name ? `, ${String(user.name).trim().split(/\s+/)[0]}` : '';
      toast.spark(`Welcome back${first}. Your Sparks kept your seat warm.`);
      const from = typeof location.state?.from === 'string' ? location.state.from : '/dashboard';
      navigate(from, { replace: true });
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.details && typeof apiErr.details === 'object') {
        const mapped = {};
        for (const key of FIELD_KEYS) {
          if (apiErr.details[key]) mapped[key] = apiErr.details[key];
        }
        setErrors(mapped);
      }
      setFormError(apiErr.message);
      toast.fromError(err, 'We couldn’t sign you in just now. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in and your Sparks will be exactly where you left them."
      footer={
        <>
          New here? <Link to="/register">Create an account</Link>
        </>
      }
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {formError ? (
          <p className={styles.formError} role="alert">
            {formError}
          </p>
        ) : null}

        <Field label="Email address" required error={errors.email}>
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
              error={errors.email}
              disabled={loading}
            />
          )}
        </Field>

        <Field label="Password" required error={errors.password} className={styles.pwField}>
          {({ id, describedBy }) => (
            <div className={styles.pwWrap}>
              <Input
                id={id}
                aria-describedby={describedBy}
                type={reveal ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                disabled={loading}
              />
              <button
                type="button"
                className={styles.reveal}
                onClick={() => setReveal((v) => !v)}
                aria-label={reveal ? 'Hide password' : 'Show password'}
                aria-pressed={reveal}
              >
                {reveal ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          )}
        </Field>

        <div className={styles.row}>
          <label className={styles.remember} htmlFor="remember-device">
            <input
              id="remember-device"
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <span>Remember this device</span>
          </label>
          <Link to="/forgot-password" className={styles.smallLink}>
            Forgot password?
          </Link>
        </div>

        <Button type="submit" variant="primary" size="lg" block loading={loading} icon={Sparkles}>
          Sign in
        </Button>

        <p className={styles.hint}>
          Your words are waiting — sealed, scheduled, and exactly as you left them.
        </p>
      </form>
    </AuthShell>
  );
}
