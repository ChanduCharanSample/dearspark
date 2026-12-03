import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, Mail, Sparkles } from 'lucide-react';
import { AuthShell } from './AuthShell.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import { PasswordStrength } from '../../components/auth/PasswordStrength.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { toApiError } from '../../api/client.js';
import { useDocumentTitle } from '../../hooks/index.js';
import { validateEmail, validateName, validatePassword } from '../../utils/validation.js';
import styles from './Register.module.css';

const FIELD_KEYS = ['name', 'email', 'password', 'confirmPassword'];
const CONTINUE_DELAY = 3600;

/** A password input with a show/hide toggle pinned inside the control. */
function PasswordField({ label, id, describedBy, value, onChange, reveal, onToggleReveal, error, disabled }) {
  return (
    <div className={styles.pwWrap}>
      <Input
        id={id}
        aria-describedby={describedBy}
        type={reveal ? 'text' : 'password'}
        name={label.toLowerCase().replace(/\s+/g, '-')}
        autoComplete="new-password"
        placeholder={label}
        value={value}
        onChange={onChange}
        error={error}
        disabled={disabled}
      />
      <button
        type="button"
        className={styles.reveal}
        onClick={onToggleReveal}
        aria-label={reveal ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        aria-pressed={reveal}
      >
        {reveal ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}

export default function Register() {
  useDocumentTitle('Create account');
  const { register, setVerificationNotice } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [privacyRead, setPrivacyRead] = useState(false);
  const [termsRead, setTermsRead] = useState(false);
  const [revealNew, setRevealNew] = useState(false);
  const [revealConfirm, setRevealConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [loading, setLoading] = useState(false);

  const [sentTo, setSentTo] = useState(null);
  const [sentMessage, setSentMessage] = useState('');

  // After a moment on the success card, glide to the verification page.
  useEffect(() => {
    if (!sentTo) return undefined;
    const timer = setTimeout(() => {
      navigate('/verify-email', { state: { email: sentTo }, replace: true });
    }, CONTINUE_DELAY);
    return () => clearTimeout(timer);
  }, [sentTo, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;

    const next = {
      name: validateName(name),
      email: validateEmail(email),
      password: validatePassword(password),
      confirmPassword:
        password === confirm ? null : 'Both passwords need to match — almost there.',
      terms: acceptedTerms ? null : 'Please read and accept the Terms and Privacy Policy to continue.',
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
      const data = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword: confirm,
      });
      const cleanEmail = email.trim();
      setVerificationNotice?.({ email: cleanEmail });
      setSentMessage(
        data?.message ||
          'Check your inbox for your verification link. It opens the door to everything else.',
      );
      setSentTo(cleanEmail);
      toast.mail('Your verification link is on its way. Check your inbox.');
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
      toast.fromError(err, 'We couldn’t create your account just now. One more try?');
    } finally {
      setLoading(false);
    }
  };

  const emailTaken = errors.email && /already exists/i.test(errors.email);

  return (
    <AuthShell
      title={sentTo ? 'Check your inbox' : 'Begin your first Spark'}
      subtitle={
        sentTo
          ? null
          : 'An account takes a minute. The words you’ll keep — those are the ones that matter.'
      }
      footer={
        sentTo ? null : (
          <>
            Already have an account? <Link to="/login">Sign in</Link>
          </>
        )
      }
    >
      {sentTo ? (
        <motion.div
          className={styles.sent}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className={styles.sentIcon} aria-hidden="true">
            <Mail size={30} />
          </span>
          <p className={styles.sentMessage}>{sentMessage}</p>
          <p className={styles.sentHint}>
            The link confirms it’s really you and wakes your account. If it expires before you get
            there, we’ll gladly send another.
          </p>
          <Button
            iconRight={ArrowRight}
            onClick={() => navigate('/verify-email', { state: { email: sentTo }, replace: true })}
          >
            Continue
          </Button>
          <p className={styles.sentAuto} role="status">
            Taking you to the verification page in a moment…
          </p>
        </motion.div>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          {formError ? (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          ) : null}

          <Field label="Your name" required error={errors.name}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="text"
                name="name"
                autoComplete="name"
                placeholder="What should we call you?"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={errors.name}
                disabled={loading}
              />
            )}
          </Field>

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
          {emailTaken ? (
            <p className={styles.takenHint}>
              Already with us? <Link to="/login">Sign in instead</Link>.
            </p>
          ) : null}

          <Field label="Password" required error={errors.password} className={styles.pwField}>
            {({ id, describedBy }) => (
              <PasswordField
                label="Password"
                id={id}
                describedBy={describedBy}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                reveal={revealNew}
                onToggleReveal={() => setRevealNew((v) => !v)}
                error={errors.password}
                disabled={loading}
              />
            )}
          </Field>

          <PasswordStrength password={password} confirmPassword={confirm} />

          <Field
            label="Confirm password"
            required
            error={errors.confirmPassword}
            className={styles.pwField}
          >
            {({ id, describedBy }) => (
              <PasswordField
                label="Confirm password"
                id={id}
                describedBy={describedBy}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                reveal={revealConfirm}
                onToggleReveal={() => setRevealConfirm((v) => !v)}
                error={errors.confirmPassword}
                disabled={loading}
              />
            )}
          </Field>

          <div className={styles.consent}>
            <input
              id="accept-terms"
              type="checkbox"
              name="accept-terms"
              checked={acceptedTerms}
              disabled={!privacyRead || !termsRead || loading}
              onChange={(e) => { setAcceptedTerms(e.target.checked); }}
              aria-describedby={!privacyRead || !termsRead ? 'consent-hint' : undefined}
              required
            />
            <label htmlFor="accept-terms">
              I have read and agree to the{' '}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPrivacyRead(true)}
              >
                Privacy Policy
              </a>{' '}
              and{' '}
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setTermsRead(true)}
              >
                Terms
              </a>
              .
            </label>
          </div>
          {!privacyRead || !termsRead ? (
            <p id="consent-hint" className={styles.consentHint}>
              Open the Privacy Policy and Terms to read them first — then you can accept.
            </p>
          ) : null}
          {errors.terms ? <p className={styles.formError} role="alert">{errors.terms}</p> : null}

          <Button type="submit" variant="primary" size="lg" block loading={loading} icon={Sparkles} disabled={!acceptedTerms}>
            Create my account
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
