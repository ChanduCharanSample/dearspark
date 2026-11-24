import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { Avatar } from '../components/ui/Avatar.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Field, Input, Textarea } from '../components/ui/Field.jsx';
import { Skeleton } from '../components/ui/Feedback.jsx';
import { PasswordStrength } from '../components/auth/PasswordStrength.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { profileApi } from '../api/index.js';
import { setAccessToken, toApiError } from '../api/client.js';
import { useDocumentTitle } from '../hooks/index.js';
import { formatDate } from '../utils/dates.js';
import { validateName } from '../utils/validation.js';
import { cx } from '../utils/cx.js';
import styles from './Profile.module.css';

const AVATAR_COLORS = ['gold', 'peach', 'rose', 'sky', 'sage', 'violet'];
const COLOR_VARS = {
  gold: 'var(--gold)',
  peach: 'var(--peach)',
  rose: 'var(--rose)',
  sky: 'var(--sky)',
  sage: 'var(--sage)',
  violet: 'var(--violet)',
};
const BIO_MAX = 160;
const AVATAR_MAX = 400;

/** A real checkbox, wearing a switch. Accessible by construction. */
function Toggle({ id, checked, onChange, label, hint, disabled = false }) {
  return (
    <div className={styles.toggleRow}>
      <div className={styles.toggleText}>
        <label className={styles.toggleLabel} htmlFor={id}>
          {label}
        </label>
        {hint ? <p className={styles.toggleHint}>{hint}</p> : null}
      </div>
      <span className={styles.switch}>
        <input
          id={id}
          type="checkbox"
          className={styles.switchInput}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className={styles.switchTrack} aria-hidden="true">
          <span className={styles.switchThumb} />
        </span>
      </span>
    </div>
  );
}

export default function Profile() {
  useDocumentTitle('Profile');
  const { user, updateUser, isVerified, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  /* ── Identity ── */
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || 'gold');
  const [idErrors, setIdErrors] = useState({});
  const [savingIdentity, setSavingIdentity] = useState(false);

  /* ── Preferences ── */
  const [prefs, setPrefs] = useState(() => ({
    emailOnDelivery: user?.preferences?.emailOnDelivery ?? true,
    emailOnOpen: user?.preferences?.emailOnOpen ?? false,
    emailOnReaction: user?.preferences?.emailOnReaction ?? true,
    inAppNotifications: user?.preferences?.inAppNotifications ?? true,
  }));
  const [savingPrefs, setSavingPrefs] = useState(false);

  /* ── Privacy ── */
  const [privacy, setPrivacy] = useState(() => ({
    allowPublicSparks: user?.privacy?.allowPublicSparks ?? false,
    showSignatureByDefault: user?.privacy?.showSignatureByDefault ?? true,
  }));
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  /* ── Security ── */
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwErrors, setPwErrors] = useState({});
  const [pwFormError, setPwFormError] = useState(null);
  const [changingPassword, setChangingPassword] = useState(false);

  /* ── Stats ── */
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [signingOut, setSigningOut] = useState(false);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const [overview, extra] = await Promise.all([profileApi.overview(), profileApi.stats()]);
      setStats({ ...overview, ...extra });
    } catch {
      setStats(null);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  /* ── Save: identity ── */
  const saveIdentity = async (event) => {
    event.preventDefault();
    if (savingIdentity) return;

    const next = { name: validateName(name) };
    if (avatarUrl.trim().length > AVATAR_MAX) {
      next.avatar = `Keep the link under ${AVATAR_MAX} characters — or clear it and enjoy your initials.`;
    }
    const invalid = Object.fromEntries(Object.entries(next).filter(([, v]) => v));
    if (Object.keys(invalid).length > 0) {
      setIdErrors(invalid);
      return;
    }

    setIdErrors({});
    setSavingIdentity(true);
    try {
      const data = await profileApi.update({
        name: name.trim(),
        bio: bio.trim(),
        avatar: avatarUrl.trim(),
        avatarColor,
      });
      updateUser(data?.user || { name: name.trim(), bio: bio.trim(), avatar: avatarUrl.trim(), avatarColor });
      toast.success('Your profile has been updated.');
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.details && typeof apiErr.details === 'object') {
        setIdErrors({ ...apiErr.details });
      }
      toast.fromError(err, 'We couldn’t save those details just now.');
    } finally {
      setSavingIdentity(false);
    }
  };

  /* ── Save: preferences ── */
  const savePreferences = async () => {
    if (savingPrefs) return;
    setSavingPrefs(true);
    try {
      const data = await profileApi.update({ preferences: prefs });
      updateUser(data?.user);
      toast.success('Your notification preferences are saved.');
    } catch (err) {
      toast.fromError(err, 'We couldn’t save your preferences just now.');
    } finally {
      setSavingPrefs(false);
    }
  };

  /* ── Save: privacy ── */
  const savePrivacy = async () => {
    if (savingPrivacy) return;
    setSavingPrivacy(true);
    try {
      const data = await profileApi.update({ privacy });
      updateUser(data?.user);
      toast.success('Your privacy choices are saved.');
    } catch (err) {
      toast.fromError(err, 'We couldn’t save your privacy choices just now.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  /* ── Save: password ── */
  const changePassword = async (event) => {
    event.preventDefault();
    if (changingPassword) return;

    const next = {};
    if (!currentPassword.trim()) next.currentPassword = 'Enter your current password.';
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      next.newPassword = 'Use at least 8 characters, with a letter and a number.';
    } else if (newPassword.length > 128) {
      next.newPassword = 'That’s a little long — 128 characters max.';
    }
    if (newPassword !== confirmPassword) {
      next.confirmPassword = 'Both passwords need to match — almost there.';
    }
    if (Object.keys(next).length > 0) {
      setPwErrors(next);
      return;
    }

    setPwErrors({});
    setPwFormError(null);
    setChangingPassword(true);
    try {
      const data = await profileApi.changePassword({ currentPassword, newPassword });
      if (data?.accessToken) setAccessToken(data.accessToken);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated. Every other session was signed out.');
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.details && typeof apiErr.details === 'object') {
        setPwErrors({ ...apiErr.details });
      }
      setPwFormError(apiErr.message);
      toast.fromError(err, 'We couldn’t change your password just now.');
    } finally {
      setChangingPassword(false);
    }
  };

  /* ── Sign out ── */
  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const memberSince = stats?.memberSince || user?.createdAt;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className="eyebrow">Your account</p>
          <h1 className={styles.title}>Profile</h1>
          <p className={styles.subtitle}>
            How you appear to your future self — and how DearSpark keeps in touch.
          </p>
        </div>
        <div className={styles.identityMini}>
          <Avatar name={name || user?.name} src={avatarUrl} palette={avatarColor} size={46} />
          <div className={styles.identityMiniText}>
            <p className={styles.identityMiniName}>{user?.name}</p>
            <p className={styles.identityMiniEmail}>{user?.email}</p>
          </div>
        </div>
      </header>

      {/* ── Personal stats ── */}
      <section className="panel" aria-labelledby="stats-heading">
        <h2 id="stats-heading" className={styles.sectionTitle}>
          Your year in words
        </h2>
        {statsLoading ? (
          <div className="stat-grid">
            <Skeleton height={92} radius={18} />
            <Skeleton height={92} radius={18} />
            <Skeleton height={92} radius={18} />
            <Skeleton height={92} radius={18} />
          </div>
        ) : stats ? (
          <div className="stat-grid">
            <div className="stat">
              <div className="stat__label">Letters written</div>
              <div className="stat__value">{stats.totalLetters ?? 0}</div>
              <div className="stat__meta">Every word kept safe.</div>
            </div>
            <div className="stat">
              <div className="stat__label">Reactions received</div>
              <div className="stat__value">{stats.reactionsReceived ?? 0}</div>
              <div className="stat__meta">People felt something.</div>
            </div>
            <div className="stat">
              <div className="stat__label">Reactions given</div>
              <div className="stat__value">{stats.reactionsGiven ?? 0}</div>
              <div className="stat__meta">You felt something too.</div>
            </div>
            <div className="stat">
              <div className="stat__label">Member since</div>
              <div className={styles.statDate}>{formatDate(memberSince) || '—'}</div>
              <div className="stat__meta">Still just the beginning.</div>
            </div>
          </div>
        ) : (
          <p className={styles.statsError}>
            We couldn’t gather your numbers just now.{' '}
            <button type="button" className={styles.retry} onClick={loadStats}>
              <RefreshCw size={13} aria-hidden="true" /> Try again
            </button>
          </p>
        )}
      </section>

      {/* ── Identity ── */}
      <section className="panel" aria-labelledby="identity-heading">
        <h2 id="identity-heading" className={styles.sectionTitle}>
          Identity
        </h2>
        <form className={styles.form} onSubmit={saveIdentity} noValidate>
          <div className={styles.avatarRow}>
            <Avatar name={name || user?.name} src={avatarUrl} palette={avatarColor} size={72} />
            <div className={styles.avatarMeta}>
              <p className={styles.avatarName}>{name || user?.name || 'Your name'}</p>
              <p className={styles.avatarHint}>A colour of your own — no photographs required.</p>
            </div>
          </div>

          <fieldset className={styles.swatches}>
            <legend className={styles.swatchLegend}>Accent colour</legend>
            <div className={styles.swatchRow}>
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={cx(styles.swatch, avatarColor === color && styles.swatchActive)}
                  style={{ background: COLOR_VARS[color] }}
                  aria-pressed={avatarColor === color}
                  aria-label={`${color.charAt(0).toUpperCase()}${color.slice(1)} accent`}
                  onClick={() => setAvatarColor(color)}
                >
                  {avatarColor === color ? <Check size={14} aria-hidden="true" /> : null}
                </button>
              ))}
            </div>
          </fieldset>

          <Field
            label="Avatar image URL"
            error={idErrors.avatar}
            hint="Optional — a link to your picture. Without one, we use your initials."
          >
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="url"
                name="avatar"
                autoComplete="url"
                placeholder="https://…"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                error={idErrors.avatar}
                disabled={savingIdentity}
              />
            )}
          </Field>

          <Field label="Name" required error={idErrors.name}>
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
                error={idErrors.name}
                disabled={savingIdentity}
              />
            )}
          </Field>

          <div>
            <Field label="Bio" error={idErrors.bio} hint="A sentence about you — seen only here.">
              {({ id, describedBy }) => (
                <Textarea
                  id={id}
                  aria-describedby={describedBy}
                  name="bio"
                  rows={3}
                  maxLength={BIO_MAX}
                  placeholder="Keeper of unsent words, amateur night-sky watcher…"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  disabled={savingIdentity}
                />
              )}
            </Field>
            <div className={cx(styles.counter, bio.length >= BIO_MAX - 10 && styles.counterWarn)}>
              {bio.length} / {BIO_MAX}
            </div>
          </div>

          <div className={styles.formFooter}>
            <Button type="submit" loading={savingIdentity} icon={Check}>
              Save identity
            </Button>
          </div>
        </form>
      </section>

      {/* ── Preferences ── */}
      <section className="panel" aria-labelledby="prefs-heading">
        <h2 id="prefs-heading" className={styles.sectionTitle}>
          Notifications
        </h2>
        <div className={styles.toggles}>
          <Toggle
            id="pref-emailOnDelivery"
            label="A Spark arrives"
            hint="Email me when a Spark I wrote is delivered."
            checked={prefs.emailOnDelivery}
            onChange={(v) => setPrefs((p) => ({ ...p, emailOnDelivery: v }))}
            disabled={savingPrefs}
          />
          <Toggle
            id="pref-emailOnOpen"
            label="Someone opened my Spark"
            hint="Email me when my words are read for the first time."
            checked={prefs.emailOnOpen}
            onChange={(v) => setPrefs((p) => ({ ...p, emailOnOpen: v }))}
            disabled={savingPrefs}
          />
          <Toggle
            id="pref-emailOnReaction"
            label="My words were felt"
            hint="Email me when someone reacts to a public Spark of mine."
            checked={prefs.emailOnReaction}
            onChange={(v) => setPrefs((p) => ({ ...p, emailOnReaction: v }))}
            disabled={savingPrefs}
          />
          <Toggle
            id="pref-inApp"
            label="Gentle reminders inside DearSpark"
            hint="Show notifications here in the app, not just by email."
            checked={prefs.inAppNotifications}
            onChange={(v) => setPrefs((p) => ({ ...p, inAppNotifications: v }))}
            disabled={savingPrefs}
          />
        </div>
        <div className={styles.formFooter}>
          <Button loading={savingPrefs} onClick={savePreferences}>
            Save preferences
          </Button>
        </div>
      </section>

      {/* ── Privacy ── */}
      <section className="panel" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className={styles.sectionTitle}>
          Privacy
        </h2>
        <div className={styles.toggles}>
          <Toggle
            id="privacy-public"
            label="Allow public Sparks"
            hint="Allow your Sparks to be published to the public Discover feed."
            checked={privacy.allowPublicSparks}
            onChange={(v) => setPrivacy((p) => ({ ...p, allowPublicSparks: v }))}
            disabled={savingPrivacy}
          />
          <Toggle
            id="privacy-signature"
            label="Sign by default"
            hint="Start new Sparks with your signature on — you can remove it per letter."
            checked={privacy.showSignatureByDefault}
            onChange={(v) => setPrivacy((p) => ({ ...p, showSignatureByDefault: v }))}
            disabled={savingPrivacy}
          />
        </div>

        <p className={styles.privacyNote}>
          Your identity is never shown on public Sparks — not even to moderators.
        </p>

        <div className={styles.infoBox}>
          <ShieldCheck size={17} aria-hidden="true" />
          <p>
            For the record: administrators can never see your password or any password-reset token —
            those are one-way hashed, and reset links live only in your inbox. Private Sparks stay
            private, sealed with keys we cannot read.
          </p>
        </div>

        <div className={styles.formFooter}>
          <Button loading={savingPrivacy} onClick={savePrivacy}>
            Save privacy
          </Button>
        </div>
      </section>

      {/* ── Security ── */}
      <section className="panel" aria-labelledby="security-heading">
        <h2 id="security-heading" className={styles.sectionTitle}>
          Security
        </h2>
        <form className={styles.form} onSubmit={changePassword} noValidate>
          {pwFormError ? (
            <p className={styles.formError} role="alert">
              {pwFormError}
            </p>
          ) : null}

          <Field label="Current password" required error={pwErrors.currentPassword}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="password"
                name="current-password"
                autoComplete="current-password"
                placeholder="Your current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                error={pwErrors.currentPassword}
                disabled={changingPassword}
              />
            )}
          </Field>

          <Field label="New password" required error={pwErrors.newPassword}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="password"
                name="new-password"
                autoComplete="new-password"
                placeholder="Your new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                error={pwErrors.newPassword}
                disabled={changingPassword}
              />
            )}
          </Field>

          <PasswordStrength password={newPassword} confirmPassword={confirmPassword} />

          <Field label="Confirm new password" required error={pwErrors.confirmPassword}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="password"
                name="confirm-password"
                autoComplete="new-password"
                placeholder="Once more, for certainty"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={pwErrors.confirmPassword}
                disabled={changingPassword}
              />
            )}
          </Field>

          <div className={styles.formFooter}>
            <Button type="submit" loading={changingPassword}>
              Update password
            </Button>
            <p className={styles.formNote}>
              Updating signs out every other session — your words stay exactly where they are.
            </p>
          </div>
        </form>
      </section>

      {/* ── Sign out ── */}
      <section className={styles.danger} aria-labelledby="signout-heading">
        <div>
          <h2 id="signout-heading" className={styles.dangerTitle}>
            Sign out
          </h2>
          <p className={styles.dangerText}>
            Leave this device — your words stay safe and waiting.{' '}
            <Link to="/forgot-password" className={styles.dangerLink}>
              Forgot your password instead?
            </Link>
          </p>
        </div>
        <Button variant="danger" loading={signingOut} icon={LogOut} onClick={handleSignOut}>
          Sign out
        </Button>
      </section>
    </div>
  );
}
