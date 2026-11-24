import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Save, Settings, Undo2 } from 'lucide-react';
import { adminApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Input, Textarea } from '../../components/ui/Field.jsx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { Reveal } from '../../components/motion/Motion.jsx';
import { formatDateTime } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import styles from './admin.module.css';

const FIELDS = [
  { key: 'schedulerEnabled', label: 'Delivery scheduler', hint: 'The every-minute sweep that carries due Sparks to their moment. Turning this off freezes all scheduled deliveries.' },
  { key: 'signupEnabled', label: 'New registrations', hint: 'When off, only existing accounts can sign in.' },
  { key: 'publicPublishingEnabled', label: 'Public Sparks', hint: 'Allows writers to publish to the Discover feed. Existing public Sparks stay visible to their authors either way.' },
  { key: 'reactionsEnabled', label: 'Reactions', hint: 'The gentle ❤️ ✨ 🤍 🌱 responses on public Sparks.' },
];

const toForm = (settings) => ({
  siteName: settings.siteName || '',
  tagline: settings.tagline || '',
  announcement: settings.announcement || '',
  schedulerEnabled: Boolean(settings.schedulerEnabled),
  signupEnabled: Boolean(settings.signupEnabled),
  publicPublishingEnabled: Boolean(settings.publicPublishingEnabled),
  reactionsEnabled: Boolean(settings.reactionsEnabled),
  maintenanceMode: Boolean(settings.maintenanceMode),
});

export function AdminSettings() {
  const toast = useToast();
  const [loaded, setLoaded] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const settings = await adminApi.settings();
        if (!cancelled) {
          setLoaded(settings);
          setForm(toForm(settings));
        }
      } catch (err) {
        if (!cancelled) setError(toApiError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const dirty = useMemo(() => {
    if (!form || !loaded) return false;
    const base = toForm(loaded);
    return Object.keys(base).some((key) => base[key] !== form[key]);
  }, [form, loaded]);

  const patch = (changes) => setForm((f) => ({ ...f, ...changes }));

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      const res = await adminApi.updateSettings(form);
      setLoaded(res.settings);
      setForm(toForm(res.settings));
      toast.success('Platform settings saved.');
    } catch (err) {
      toast.fromError(err);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    if (!loaded) return;
    setForm(toForm(loaded));
    toast.info('Changes discarded.');
  };

  if (loading && !loaded) {
    return (
      <div className={styles.page}>
        <header className={styles.pageHead}>
          <div className={styles.pageHeadText}>
            <span className="eyebrow">Platform</span>
            <h1 className={styles.pageTitle}>Settings</h1>
          </div>
        </header>
        <div className={styles.stack}>
          <div className={styles.skelPanel} style={{ height: 90 }} />
          <div className={styles.skelPanel} style={{ height: 260 }} />
          <span className="sr-only" role="status">
            Loading settings
          </span>
        </div>
      </div>
    );
  }

  if (error && !loaded) {
    return (
      <div className={styles.page}>
        <EmptyState
          icon={Settings}
          tone="error"
          title={error.status === 403 ? 'Administrators only' : 'We couldn’t load settings'}
          message={error.status === 403 ? 'Your account does not have permission here.' : error.message}
          action={
            <Button icon={RefreshCw} onClick={() => setTick((t) => t + 1)}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.pageHeadText}>
          <span className="eyebrow">Platform</span>
          <h1 className={styles.pageTitle}>Settings</h1>
          <p className={styles.pageDesc}>
            The switches that shape DearSpark for everyone. Changes take effect immediately — the scheduler
            picks up its next sweep within a minute.
          </p>
        </div>
        <div className={styles.headActions}>
          <Button
            variant="outline"
            size="sm"
            icon={RefreshCw}
            loading={loading}
            aria-label="Reload settings"
            onClick={() => setTick((t) => t + 1)}
          >
            Reload
          </Button>
        </div>
      </header>

      {form ? (
        <Reveal className={styles.stack}>
          {/* ── Identity ── */}
          <section className={styles.panel}>
            <div className={styles.sectionHead}>
              <div>
                <h2 className={styles.sectionTitle}>Identity</h2>
                <p className={styles.sectionNote}>How the product names itself across the site.</p>
              </div>
            </div>

            <div className={styles.formGrid}>
              <Field label="Site name" hint="2–60 characters." required>
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    value={form.siteName}
                    maxLength={60}
                    onChange={(e) => patch({ siteName: e.target.value })}
                    disabled={saving}
                  />
                )}
              </Field>

              <Field label="Tagline" hint="One quiet line under the brand.">
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    value={form.tagline}
                    maxLength={140}
                    onChange={(e) => patch({ tagline: e.target.value })}
                    disabled={saving}
                  />
                )}
              </Field>

              <div className={styles.fullWidth}>
                <Field
                  label="Announcement"
                  hint="Optional banner copy — leave empty to show nothing."
                >
                  {({ id, describedBy }) => (
                    <>
                      <Textarea
                        id={id}
                        aria-describedby={describedBy}
                        rows={2}
                        maxLength={300}
                        value={form.announcement}
                        onChange={(e) => patch({ announcement: e.target.value })}
                        placeholder="e.g. Scheduled deliveries are running a few minutes late this evening."
                        disabled={saving}
                      />
                      <p
                        className={cx(styles.counter, form.announcement.length > 300 && styles.over)}
                        aria-live="polite"
                      >
                        {form.announcement.length} / 300
                      </p>
                    </>
                  )}
                </Field>
              </div>
            </div>
          </section>

          {/* ── Toggles ── */}
          <section className={styles.panel}>
            <div className={styles.sectionHead}>
              <div>
                <h2 className={styles.sectionTitle}>What’s possible right now</h2>
                <p className={styles.sectionNote}>
                  Feature gates apply to everyone, moderators included.
                </p>
              </div>
            </div>

            <div className={styles.toggleGroup}>
              {FIELDS.map((f) => (
                <label key={f.key} className={styles.toggleRow} htmlFor={`set-${f.key}`}>
                  <span className={styles.toggleCopy}>
                    <span className={styles.toggleLabel}>{f.label}</span>
                    <span className={styles.toggleHint}>{f.hint}</span>
                  </span>
                  <span className={styles.switch}>
                    <input
                      id={`set-${f.key}`}
                      type="checkbox"
                      className={styles.switchInput}
                      checked={Boolean(form[f.key])}
                      onChange={(e) => patch({ [f.key]: e.target.checked })}
                      disabled={saving}
                    />
                    <span className={styles.switchTrack} aria-hidden="true">
                      <span className={styles.switchThumb} />
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </section>

          {/* ── Danger ── */}
          <section className={styles.panel}>
            <div className={styles.sectionHead}>
              <div>
                <h2 className={styles.sectionTitle}>Danger zone</h2>
                <p className={styles.sectionNote}>Handle with care.</p>
              </div>
            </div>

            <div className={styles.toggleGroup}>
              <label
                className={cx(styles.toggleRow, form.maintenanceMode && 'dangerOn')}
                htmlFor="set-maintenance"
              >
                <span className={styles.toggleCopy}>
                  <span className={styles.toggleLabel}>Maintenance mode</span>
                  <span className={styles.toggleHint}>
                    While on, the public site shows a maintenance notice and new signups pause. Signed-in
                    users keep access to their own Sparks.
                  </span>
                </span>
                <span className={cx(styles.switch, form.maintenanceMode && styles.dangerOn)}>
                  <input
                    id="set-maintenance"
                    type="checkbox"
                    className={styles.switchInput}
                    checked={form.maintenanceMode}
                    onChange={(e) => patch({ maintenanceMode: e.target.checked })}
                    disabled={saving}
                  />
                  <span className={styles.switchTrack} aria-hidden="true">
                    <span className={styles.switchThumb} />
                  </span>
                </span>
              </label>
            </div>

            {form.maintenanceMode ? (
              <div className={styles.warningBox} style={{ marginTop: 12 }}>
                <span>
                  <strong>Maintenance mode is ON.</strong> Visitors to the public site will see a holding
                  message until you switch it off.
                </span>
              </div>
            ) : null}
          </section>

          {/* ── Save bar ── */}
          <div className={styles.saveBar}>
            <span className={styles.saveMeta}>
              {dirty ? (
                <>
                  <span className={styles.dirtyDot} aria-hidden="true" />
                  Unsaved changes
                </>
              ) : (
                <>
                  {loaded?.updatedAt ? `Last saved ${formatDateTime(loaded.updatedAt)}` : 'All changes saved'}
                </>
              )}
            </span>
            <span className={styles.saveActions}>
              <Button variant="ghost" icon={Undo2} onClick={reset} disabled={!dirty || saving}>
                Discard
              </Button>
              <Button variant="primary" icon={Save} loading={saving} disabled={!dirty} onClick={save}>
                Save settings
              </Button>
            </span>
          </div>
        </Reveal>
      ) : null}
    </div>
  );
}

export default AdminSettings;
