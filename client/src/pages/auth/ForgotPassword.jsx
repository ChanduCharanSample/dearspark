import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, RotateCcw } from 'lucide-react';
import { AuthShell } from './AuthShell.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { authApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useDocumentTitle } from '../../hooks/index.js';
import { validateEmail } from '../../utils/validation.js';
import styles from './ForgotPassword.module.css';

export default function ForgotPassword() {
  useDocumentTitle('Forgot password');
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState(null);
  const [resending, setResending] = useState(false);

  const send = async (target) => {
    try {
      await authApi.forgotPassword(target);
      setSentTo(target);
      toast.mail('If that account exists, a secure reset link is on its way.');
      return true;
    } catch (err) {
      const apiErr = toApiError(err);
      // Only a genuine network failure keeps us on the form — any server
      // answer (even "unknown email") leads to the same calm success screen.
      if (apiErr.code === 'NETWORK_ERROR') {
        setFormError(apiErr.message);
        toast.fromError(err, 'We couldn’t reach DearSpark. Try again in a moment.');
        return false;
      }
      setSentTo(target);
      toast.mail('If that account exists, a secure reset link is on its way.');
      return true;
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;

    const invalid = validateEmail(email);
    if (invalid) {
      setError(invalid);
      return;
    }

    setError(null);
    setFormError(null);
    setLoading(true);
    await send(email.trim());
    setLoading(false);
  };

  const handleResend = async () => {
    if (!sentTo || resending) return;
    setResending(true);
    await send(sentTo);
    setResending(false);
  };

  return (
    <AuthShell
      title={sentTo ? 'On its way' : 'Forgot your password?'}
      subtitle={
        sentTo
          ? null
          : 'It happens to the best of us. Give us the email you signed up with and we’ll do the rest.'
      }
      footer={
        sentTo ? null : (
          <>
            Remembered it after all? <Link to="/login">Sign in</Link>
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
            <Mail size={28} />
          </span>
          <p className={styles.sentLead}>
            If that account exists, a secure reset link is on its way.
          </p>
          <p className={styles.sentHint}>
            It expires in 60 minutes — a small courtesy to your security. Nothing yet? Some inboxes
            are cautious — peek in your spam folder.
          </p>
          <div className={styles.sentActions}>
            <Button icon={ArrowLeft} onClick={() => navigate('/login')}>
              Back to sign in
            </Button>
            <Button variant="ghost" loading={resending} icon={RotateCcw} onClick={handleResend}>
              Resend the link
            </Button>
          </div>
          <button type="button" className={styles.changeEmail} onClick={() => setSentTo(null)}>
            Try a different email
          </button>
        </motion.div>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          {formError ? (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          ) : null}

          <Field
            label="Email address"
            required
            error={error}
            hint="The address you used when you created your account."
          >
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

          <Button type="submit" size="lg" block loading={loading} icon={Mail}>
            Email me a reset link
          </Button>

          <p className={styles.note}>
            For your safety we don’t say whether an address is registered — the same calm screen
            appears either way.
          </p>
        </form>
      )}
    </AuthShell>
  );
}
