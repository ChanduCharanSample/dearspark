import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Cake,
  Calendar,
  Check,
  Clock,
  Feather,
  Gem,
  Gift,
  Globe,
  Ghost,
  Heart,
  Hourglass,
  Home,
  Mail,
  Moon,
  PenLine,
  Send,
  Sparkles,
  Sprout,
  Star,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { authApi, lettersApi } from '../../api/index.js';
import { toApiError } from '../../api/client.js';
import { useDocumentTitle, useReducedMotionPref } from '../../hooks/index.js';
import { CATEGORIES, RECIPIENT_TYPES, buildDeliveryPresets } from '../../utils/constants.js';
import { formatDateTime, fromLocalInputValue, toLocalInputValue } from '../../utils/dates.js';
import { cx } from '../../utils/cx.js';
import { Button } from '../../components/ui/Button.jsx';
import { StarField } from '../../components/fx/StarField.jsx';
import { SealSequence } from '../../components/fx/SealSequence.jsx';
import { Countdown } from '../../components/letters/Countdown.jsx';
import styles from './WritePage.module.css';

const EASE = [0.22, 1, 0.36, 1];

const STEPS = [
  { key: 'spark', label: 'Choose Spark' },
  { key: 'who', label: 'Recipient' },
  { key: 'write', label: 'Write' },
  { key: 'when', label: 'Delivery' },
  { key: 'preview', label: 'Preview' },
];

const CATEGORY_ICONS = {
  clock: Clock,
  heart: Heart,
  users: Users,
  home: Home,
  cake: Cake,
  award: Award,
  rings: Gem,
  sprout: Sprout,
  feather: Feather,
  gift: Gift,
  star: Star,
  moon: Moon,
  pen: PenLine,
};

const RECIPIENT_ICONS = {
  SELF: Hourglass,
  PERSON: Mail,
  ANONYMOUS: Ghost,
  PUBLIC: Globe,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const makeInitialForm = () => ({
  category: '',
  recipientType: 'SELF',
  recipientName: '',
  recipientEmail: '',
  isAnonymous: false,
  deliveryMode: 'IN_APP',
  title: '',
  content: '',
  signature: '',
  presetKey: null,
  customAt: '',
});

/**
 * WritePage — the five-step vessel: Choose Spark → Recipient → Write →
 * Delivery → Preview, ending in the sealing ceremony.
 *
 * Draft lifecycle: nothing touches the server until the recipient step is
 * confirmed (recipientType can only be set at creation). Afterwards the
 * letter autosaves on a debounce, and the wizard flushes before any step
 * change and before sealing, so no word is ever lost.
 */
export default function WritePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isVerified } = useAuth();
  const reduced = useReducedMotionPref();
  useDocumentTitle('Write a Spark');

  const [form, setForm] = useState(makeInitialForm);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [stepError, setStepError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [textPreview, setTextPreview] = useState(false);
  const [sealing, setSealing] = useState(false);
  const [resending, setResending] = useState(false);

  const draftRef = useRef(null); // last known server draft (ownerView)
  const chainRef = useRef(Promise.resolve());
  const pendingTimer = useRef(null);
  const firstContentRun = useRef(true);
  const bodyRef = useRef(null);

  const presets = useMemo(() => buildDeliveryPresets(new Date()), []);
  const patch = (changes) => setForm((f) => ({ ...f, ...changes }));

  /* ── Derived delivery moment ─────────────────────────────── */
  const resolvedDate = useCallback(() => {
    if (form.presetKey === 'INSTANT') return null;
    if (form.presetKey === 'CUSTOM') return fromLocalInputValue(form.customAt);
    const preset = presets.find((p) => p.key === form.presetKey);
    return preset?.date ?? null;
  }, [form.presetKey, form.customAt, presets]);

  const instant = form.presetKey === 'INSTANT';
  const arrivalDate = instant ? null : resolvedDate();

  /* ── Payloads ────────────────────────────────────────────── */
  const editablePayload = useCallback(
    (f) => ({
      title: f.title.trim(),
      content: f.content,
      signature: f.signature.trim(),
      category: f.category || 'CUSTOM',
      recipientName: f.recipientName.trim(),
      recipientEmail: f.recipientType === 'PERSON' ? f.recipientEmail.trim() || null : null,
      isAnonymous: Boolean(f.isAnonymous),
      deliveryMode: f.deliveryMode || 'IN_APP',
    }),
    [],
  );

  /* ── Serialised autosave (last write wins) ───────────────── */
  const patchDraft = useCallback((payload) => {
    if (!draftRef.current) return Promise.resolve(null);
    const id = draftRef.current.id;
    chainRef.current = chainRef.current
      .catch(() => {})
      .then(() => lettersApi.update(id, payload))
      .then((letter) => {
        draftRef.current = letter;
        setSaveState('saved');
        return letter;
      })
      .catch(() => {
        setSaveState('error');
        return null;
      });
    return chainRef.current;
  }, []);

  const flush = useCallback(() => {
    clearTimeout(pendingTimer.current);
    if (!draftRef.current) return Promise.resolve(null);
    setSaveState('saving');
    return patchDraft(editablePayload(form));
  }, [form, editablePayload, patchDraft]);

  /* Debounced autosave of the writing fields */
  useEffect(() => {
    if (firstContentRun.current) {
      firstContentRun.current = false;
      return undefined;
    }
    if (!draftRef.current) return undefined;
    setSaveState('saving');
    clearTimeout(pendingTimer.current);
    pendingTimer.current = setTimeout(() => {
      patchDraft({ title: form.title, content: form.content, signature: form.signature });
    }, 900);
    return () => clearTimeout(pendingTimer.current);
  }, [form.title, form.content, form.signature, patchDraft]);

  useEffect(() => () => clearTimeout(pendingTimer.current), []);

  /* Auto-grow the body textarea */
  const autoGrow = useCallback(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(280, el.scrollHeight)}px`;
  }, []);
  useEffect(() => {
    autoGrow();
  }, [form.content, step, textPreview, autoGrow]);

  /* ── Validation ──────────────────────────────────────────── */
  const validateStep = useCallback(
    (idx) => {
      const f = form;
      if (idx === 0) {
        return f.category ? '' : 'Choose what kind of Spark you’re writing.';
      }
      if (idx === 1) {
        if (f.recipientType === 'PERSON') {
          const email = f.recipientEmail.trim();
          if (!EMAIL_RE.test(email)) return 'Enter a valid email address for your recipient.';
          if (user?.email && email.toLowerCase() === user.email.toLowerCase()) {
            return 'That’s your own email — choose “Future Me” instead.';
          }
        }
        return '';
      }
      if (idx === 2) {
        if (!f.title.trim()) return 'Give your Spark a title.';
        if (f.content.trim().length < 10) return 'Write a few words before sealing your Spark.';
        return '';
      }
      if (idx === 3) {
        if (!f.presetKey) return 'Choose when your Spark should arrive.';
        if (f.presetKey !== 'INSTANT') {
          const when = resolvedDate();
          if (!when) return 'Pick a date and time.';
          if (when.getTime() <= Date.now() + 30_000) {
            return 'Time only moves forward — choose a moment in the future.';
          }
        }
        return '';
      }
      return '';
    },
    [form, resolvedDate, user?.email],
  );

  /* ── Draft creation / refresh ────────────────────────────── */
  const ensureDraft = useCallback(async () => {
    const payload = { ...editablePayload(form), category: form.category || 'CUSTOM', recipientType: form.recipientType };
    const current = draftRef.current;

    if (current && current.recipientType === form.recipientType) {
      const letter = await lettersApi.update(current.id, payload);
      draftRef.current = letter;
      setSaveState('saved');
      return letter;
    }

    // recipientType is immutable — retire the old draft and start a new one.
    if (current) {
      try {
        await lettersApi.remove(current.id);
      } catch {
        /* the stale draft is not worth blocking the writer for */
      }
    }
    const letter = await lettersApi.create(payload);
    draftRef.current = letter;
    setSaveState('saved');
    return letter;
  }, [form, editablePayload]);

  /* ── Navigation ──────────────────────────────────────────── */
  const goNext = async () => {
    const error = validateStep(step);
    setStepError(error);
    if (error) return;

    if (step === 1) {
      setBusy(true);
      try {
        await ensureDraft();
      } catch (err) {
        const api = toApiError(err);
        if (api.code === 'PUBLIC_DISABLED' || api.code === 'PUBLIC_DISABLED_FOR_USER') {
          toast.error(api.message);
          setStep(1);
        } else {
          toast.fromError(err);
        }
        setBusy(false);
        return;
      }
      setBusy(false);
    } else if (draftRef.current) {
      flush();
    }

    setDir(1);
    setStepError('');
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const goBack = () => {
    if (draftRef.current) flush();
    setDir(-1);
    setStepError('');
    setStep((s) => Math.max(s - 1, 0));
  };

  const jumpTo = (idx) => {
    if (idx >= step) return;
    if (draftRef.current) flush();
    setDir(-1);
    setStepError('');
    setStep(idx);
  };

  /* ── Sealing ─────────────────────────────────────────────── */
  const doSeal = useCallback(async () => {
    const payload = { deliveryType: instant ? 'INSTANT' : 'SCHEDULED' };
    if (!instant) {
      const when = resolvedDate();
      if (!when) throw new Error('No delivery date chosen.');
      payload.scheduledFor = when.toISOString();
    }
    try {
      return await lettersApi.seal(draftRef.current.id, payload);
    } catch (err) {
      // A stray duplicate (double-click, replayed request) can lose the
      // server's atomic claim. The Spark IS sealed in that case — resolve
      // the ceremony as a success instead of crying failure.
      if (toApiError(err).code === 'ALREADY_SEALED') {
        return lettersApi.get(draftRef.current.id);
      }
      throw err;
    }
  }, [instant, resolvedDate]);

  const onSealClick = async () => {
    for (let i = 0; i < STEPS.length - 1; i += 1) {
      const error = validateStep(i);
      if (error) {
        setDir(-1);
        setStep(i);
        setStepError(error);
        return;
      }
    }
    await flush();
    setStepError('');
    setSealing(true);
  };

  const onSealDone = (action) => {
    setSealing(false);
    if (action === 'again') {
      draftRef.current = null;
      setForm(makeInitialForm());
      setSaveState('idle');
      setStep(0);
      setTextPreview(false);
      setDir(1);
      return;
    }
    navigate('/dashboard');
  };

  const resendVerification = async () => {
    setResending(true);
    try {
      await authApi.resendVerification(user?.email);
      toast.mail('A fresh verification link is on its way. Check your inbox.');
    } catch (err) {
      toast.fromError(err);
    } finally {
      setResending(false);
    }
  };

  /* ── Small helpers ───────────────────────────────────────── */
  const setRecipientType = (key) => {
    patch({
      recipientType: key,
      isAnonymous: key === 'PUBLIC' || key === 'ANONYMOUS',
    });
  };

  const recipientLine = () => {
    switch (form.recipientType) {
      case 'PERSON':
        return `To: ${form.recipientName.trim() || 'Someone special'} <${form.recipientEmail.trim()}>`;
      case 'ANONYMOUS':
        return 'To: no one in particular — kept for you';
      case 'PUBLIC':
        return form.isAnonymous
          ? 'To: the world — published anonymously'
          : `To: the world — signed “${form.signature.trim() || 'with care'}”`;
      default:
        return 'To: you, when the moment is right';
    }
  };

  const contentLines = form.content.split('\n');
  const excerpt = form.content.trim().replace(/\s+/g, ' ').slice(0, 150);
  const customMin = useMemo(() => {
    const d = new Date(Date.now() + 10 * 60_000);
    return toLocalInputValue(d);
  }, []);

  const saveLabel =
    saveState === 'saving'
      ? 'Saving…'
      : saveState === 'saved'
        ? 'All changes saved'
        : saveState === 'error'
          ? 'Couldn’t save'
          : 'Not saved yet';

  /* ── Render ──────────────────────────────────────────────── */
  return (
    <div className={styles.write}>
      <StarField className={styles.stars} density={0.00015} minStars={70} maxStars={200} />
      <div className={styles.glow} aria-hidden="true" />

      <header className={styles.bar}>
        <Link to="/dashboard" className={styles.deskLink}>
          <ArrowLeft size={16} aria-hidden="true" />
          Your desk
        </Link>

        <ol className={styles.steps} aria-label="Writing progress">
          {STEPS.map((s, i) => (
            <li
              key={s.key}
              className={cx(styles.step, i === step && styles.stepActive, i < step && styles.stepDone)}
            >
              <button
                type="button"
                onClick={() => jumpTo(i)}
                disabled={i > step}
                aria-current={i === step ? 'step' : undefined}
              >
                <span className={styles.stepDot} aria-hidden="true">
                  {i < step ? <Check size={12} strokeWidth={3} /> : i + 1}
                </span>
                <span className={styles.stepLabel}>{s.label}</span>
              </button>
            </li>
          ))}
        </ol>

        <span
          className={cx(
            styles.saveChip,
            saveState === 'saving' && styles.saveBusy,
            saveState === 'error' && styles.saveError,
          )}
          role="status"
        >
          {saveLabel}
        </span>
      </header>

      <main className={styles.stage}>
        <div className={styles.panelWrap}>
          <AnimatePresence mode="wait" initial={false} custom={dir}>
            <motion.section
              key={STEPS[step].key}
              className={styles.panel}
              initial={{ opacity: 0, x: reduced ? 0 : dir * 44 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: reduced ? 0 : dir * -32 }}
              transition={{ duration: 0.42, ease: EASE }}
            >
              {/* ── Step 1 · Choose Spark ── */}
              {step === 0 ? (
                <>
                  <h1 className={styles.heading}>What are you writing?</h1>
                  <p className={styles.sub}>
                    Every Spark starts as an impulse. Pick the one that fits — you can always change it.
                  </p>
                  <div className={styles.grid}>
                    {CATEGORIES.map((cat) => {
                      const Icon = CATEGORY_ICONS[cat.icon] || PenLine;
                      const on = form.category === cat.key;
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          className={cx(styles.card, on && styles.cardOn)}
                          onClick={() => {
                            patch({ category: cat.key });
                            setStepError('');
                            if (draftRef.current) patchDraft({ category: cat.key });
                          }}
                          aria-pressed={on}
                        >
                          <span className={styles.cardIcon} aria-hidden="true">
                            <Icon size={19} />
                          </span>
                          <span className={styles.cardBody}>
                            <strong>{cat.label}</strong>
                            <small>{cat.hint}</small>
                          </span>
                          {on ? (
                            <span className={styles.cardCheck} aria-hidden="true">
                              <Check size={13} strokeWidth={3} />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}

              {/* ── Step 2 · Recipient ── */}
              {step === 1 ? (
                <>
                  <h1 className={styles.heading}>Who carries these words?</h1>
                  <p className={styles.sub}>
                    The destination shapes the letter. Nothing is sent until you seal it.
                  </p>
                  <div className={cx(styles.grid, styles.gridFour)}>
                    {RECIPIENT_TYPES.map((r) => {
                      const Icon = RECIPIENT_ICONS[r.key] || Mail;
                      const on = form.recipientType === r.key;
                      return (
                        <button
                          key={r.key}
                          type="button"
                          className={cx(styles.card, on && styles.cardOn)}
                          onClick={() => {
                            setRecipientType(r.key);
                            setStepError('');
                          }}
                          aria-pressed={on}
                        >
                          <span className={styles.cardIcon} aria-hidden="true">
                            <Icon size={19} />
                          </span>
                          <span className={styles.cardBody}>
                            <strong>{r.label}</strong>
                            <small>{r.hint}</small>
                          </span>
                          {on ? (
                            <span className={styles.cardCheck} aria-hidden="true">
                              <Check size={13} strokeWidth={3} />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {/* ── Dual delivery mode ── */}
                  <fieldset className={styles.personFields} style={{ border: 'none', padding: '18px 20px', margin: 0 }}>
                    <legend className={styles.fieldLabel} style={{ padding: 0 }}>How it reaches them</legend>
                    <div className={cx(styles.grid, styles.gridFour)} style={{ marginTop: 8 }}>
                      {[
                        { key: 'IN_APP', label: 'DearSpark Account', hint: 'Send your Spark to someone already on DearSpark.' },
                        { key: 'PRIVATE_LINK', label: 'Private Shareable Link', hint: 'Create a private link and share your Spark anywhere.' },
                        { key: 'BOTH', label: 'Both', hint: 'Send it to their DearSpark inbox and share a private link.' },
                      ].map((m) => {
                        const on = (form.deliveryMode || 'IN_APP') === m.key;
                        return (
                          <button
                            key={m.key}
                            type="button"
                            className={cx(styles.card, on && styles.cardOn)}
                            onClick={() => { patch({ deliveryMode: m.key }); setStepError(''); }}
                            aria-pressed={on}
                          >
                            <span className={styles.cardBody}>
                              <strong>{m.label}</strong>
                              <small>{m.hint}</small>
                            </span>
                            {on ? (
                              <span className={styles.cardCheck} aria-hidden="true">
                                <Check size={13} strokeWidth={3} />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <AnimatePresence mode="wait">
                    {form.recipientType === 'PERSON' ? (
                      <motion.div
                        key="person"
                        className={styles.personFields}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.32, ease: EASE }}
                      >
                        <label className={styles.fieldLabel} htmlFor="rcpt-name">
                          Their name <span className={styles.optional}>optional</span>
                        </label>
                        <input
                          id="rcpt-name"
                          className={styles.textInput}
                          value={form.recipientName}
                          onChange={(e) => patch({ recipientName: e.target.value })}
                          maxLength={80}
                          placeholder="Alex"
                          autoComplete="name"
                        />

                        <label className={styles.fieldLabel} htmlFor="rcpt-email">
                          Their email
                        </label>
                        <input
                          id="rcpt-email"
                          className={styles.textInput}
                          type="email"
                          value={form.recipientEmail}
                          onChange={(e) => {
                            patch({ recipientEmail: e.target.value });
                            setStepError('');
                          }}
                          placeholder="alex@example.com"
                          autoComplete="email"
                          required
                        />
                        <p className={styles.fieldHint}>
                          They’ll receive a quiet email when your Spark arrives — never before.
                        </p>
                      </motion.div>
                    ) : null}

                    {form.recipientType === 'PUBLIC' ? (
                      <motion.div
                        key="public"
                        className={styles.personFields}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.32, ease: EASE }}
                      >
                        <label className={styles.toggleRow} htmlFor="anon-toggle">
                          <input
                            id="anon-toggle"
                            type="checkbox"
                            checked={form.isAnonymous}
                            onChange={(e) => patch({ isAnonymous: e.target.checked })}
                          />
                          <span className={styles.toggleTrack} aria-hidden="true">
                            <span className={styles.toggleKnob} />
                          </span>
                          <span className={styles.toggleText}>
                            <strong>Publish anonymously</strong>
                            <small>
                              Your name never appears. Off means only the signature you write is shown.
                            </small>
                          </span>
                        </label>
                      </motion.div>
                    ) : null}

                    {form.recipientType === 'SELF' ? (
                      <motion.p
                        key="self-note"
                        className={styles.noteCard}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                      >
                        <Hourglass size={16} aria-hidden="true" />
                        This Spark waits quietly and lands in <strong>your own inbox</strong> the moment its
                        time comes.
                      </motion.p>
                    ) : null}

                    {form.recipientType === 'ANONYMOUS' ? (
                      <motion.p
                        key="anon-note"
                        className={styles.noteCard}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                      >
                        <Ghost size={16} aria-hidden="true" />
                        An unaddressed thought — no name, no email. It keeps for you, and arrives in your
                        inbox.
                      </motion.p>
                    ) : null}
                  </AnimatePresence>
                </>
              ) : null}

              {/* ── Step 3 · Write ── */}
              {step === 2 ? (
                <>
                  <div className={styles.writeHead}>
                    <div>
                      <h1 className={styles.heading}>Say what only you can say.</h1>
                      <p className={styles.sub}>
                        It saves as you type. Nothing is delivered until you seal it.
                      </p>
                    </div>
                    <div className={styles.segment} role="group" aria-label="Editor view">
                      <button
                        type="button"
                        className={cx(!textPreview && styles.segmentOn)}
                        aria-pressed={!textPreview}
                        onClick={() => setTextPreview(false)}
                      >
                        <PenLine size={14} aria-hidden="true" />
                        Write
                      </button>
                      <button
                        type="button"
                        className={cx(textPreview && styles.segmentOn)}
                        aria-pressed={textPreview}
                        onClick={() => setTextPreview(true)}
                      >
                        <Send size={14} aria-hidden="true" />
                        Preview
                      </button>
                    </div>
                  </div>

                  {!textPreview ? (
                    <div className={styles.editorPaper}>
                      <label className={styles.paperLabel} htmlFor="spark-title">
                        Title
                      </label>
                      <input
                        id="spark-title"
                        className={styles.titleField}
                        value={form.title}
                        onChange={(e) => {
                          patch({ title: e.target.value });
                          setStepError('');
                        }}
                        maxLength={200}
                        placeholder="A title only you would write…"
                        autoComplete="off"
                      />

                      <label className={styles.paperLabel} htmlFor="spark-body">
                        Your words
                      </label>
                      <textarea
                        id="spark-body"
                        ref={bodyRef}
                        className={styles.bodyField}
                        value={form.content}
                        onChange={(e) => {
                          patch({ content: e.target.value });
                          setStepError('');
                        }}
                        placeholder={'Dear you,\n\nThere’s something I’ve been meaning to say…'}
                        spellCheck
                        aria-describedby="spark-count"
                      />
                      <div className={styles.paperMeta}>
                        <span id="spark-count" className={styles.counter}>
                          {form.content.length.toLocaleString()} / 20,000 characters
                        </span>
                        <label className={styles.paperLabelInline} htmlFor="spark-sign">
                          Signed
                        </label>
                        <input
                          id="spark-sign"
                          className={styles.signField}
                          value={form.signature}
                          onChange={(e) => patch({ signature: e.target.value })}
                          maxLength={80}
                          placeholder="Your name"
                          autoComplete="off"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={styles.editorPaper}>
                      {form.title.trim() || form.content.trim() ? (
                        <>
                          <p className={styles.paperLabel}>Title</p>
                          <h2 className={styles.previewTitle}>{form.title || 'Untitled Spark'}</h2>
                          <div className={styles.previewBody}>
                            {contentLines.map((line, i) =>
                              line.trim() ? (
                                <p key={i}>{line}</p>
                              ) : (
                                <span key={i} className={styles.blank} aria-hidden="true" />
                              ),
                            )}
                          </div>
                          <p className={styles.previewSign}>
                            {form.signature.trim() ? `— ${form.signature.trim()}` : ''}
                          </p>
                        </>
                      ) : (
                        <p className={styles.emptyPreview}>
                          Nothing to preview yet — your words will appear here as you write them.
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : null}

              {/* ── Step 4 · Delivery ── */}
              {step === 3 ? (
                <>
                  <h1 className={styles.heading}>When should it arrive?</h1>
                  <p className={styles.sub}>
                    Choose the moment. Time will do the carrying.
                  </p>

                  <div className={styles.grid}>
                    {presets.map((p) => {
                      const on = form.presetKey === p.key;
                      const Icon = p.key === 'INSTANT' ? Send : p.key === 'CUSTOM' ? Calendar : Clock;
                      return (
                        <button
                          key={p.key}
                          type="button"
                          className={cx(styles.card, on && styles.cardOn)}
                          onClick={() => {
                            if (p.key === 'CUSTOM' && !form.customAt) {
                              patch({ presetKey: p.key, customAt: toLocalInputValue(presets[1]?.date || arrivalDate) });
                            } else {
                              patch({ presetKey: p.key });
                            }
                            setStepError('');
                          }}
                          aria-pressed={on}
                        >
                          <span className={styles.cardIcon} aria-hidden="true">
                            <Icon size={19} />
                          </span>
                          <span className={styles.cardBody}>
                            <strong>{p.label}</strong>
                            <small>
                              {p.key === 'CUSTOM' || p.date
                                ? p.key === 'CUSTOM'
                                  ? p.hint
                                  : `${p.hint} · ${formatDateTime(p.date)}`
                                : p.hint}
                            </small>
                          </span>
                          {on ? (
                            <span className={styles.cardCheck} aria-hidden="true">
                              <Check size={13} strokeWidth={3} />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence mode="wait">
                    {form.presetKey === 'CUSTOM' ? (
                      <motion.div
                        key="custom"
                        className={styles.personFields}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.3, ease: EASE }}
                      >
                        <label className={styles.fieldLabel} htmlFor="custom-when">
                          Exact date &amp; time
                        </label>
                        <input
                          id="custom-when"
                          className={styles.textInput}
                          type="datetime-local"
                          value={form.customAt}
                          min={customMin}
                          onChange={(e) => {
                            patch({ customAt: e.target.value });
                            setStepError('');
                          }}
                        />
                      </motion.div>
                    ) : null}
                  </AnimatePresence>

                  {form.presetKey && !instant && arrivalDate ? (
                    <div className={styles.arrivalBox}>
                      <span className={styles.arrivalLabel}>Arrives on</span>
                      <strong className={styles.arrivalDate}>{formatDateTime(arrivalDate)}</strong>
                      <Countdown target={arrivalDate.toISOString()} label="Until then" />
                    </div>
                  ) : null}

                  {form.presetKey === 'INSTANT' ? (
                    <p className={styles.noteCard}>
                      <Send size={16} aria-hidden="true" />
                      Delivered the moment you seal it — no waiting, no scheduled time.
                    </p>
                  ) : null}
                </>
              ) : null}

              {/* ── Step 5 · Preview ── */}
              {step === 4 ? (
                <>
                  <h1 className={styles.heading}>One last look.</h1>
                  <p className={styles.sub}>
                    This is what arrives. When you’re ready, seal it.
                  </p>

                  {!isVerified ? (
                    <div className={styles.verifyBanner}>
                      <Mail size={18} aria-hidden="true" />
                      <div>
                        <strong>Verify your email to seal your Spark.</strong>
                        <p>Check your inbox for the link — or send yourself a fresh one.</p>
                      </div>
                      <Button variant="outline" size="sm" loading={resending} onClick={resendVerification}>
                        Resend email
                      </Button>
                    </div>
                  ) : null}

                  <article className={styles.previewPaper}>
                    <header className={styles.previewHead}>
                      <span className={styles.previewTo}>{recipientLine()}</span>
                      <span className={styles.previewWhen}>
                        {instant
                          ? 'Delivered the moment you seal it'
                          : `Arrives ${formatDateTime(arrivalDate)}`}
                      </span>
                    </header>
                    <span className={styles.previewEyebrow}>A Spark from you</span>
                    <h2 className={styles.previewTitle}>{form.title || 'Untitled Spark'}</h2>
                    <div className={styles.previewBody}>
                      {contentLines.map((line, i) =>
                        line.trim() ? (
                          <p key={i}>{line}</p>
                        ) : (
                          <span key={i} className={styles.blank} aria-hidden="true" />
                        ),
                      )}
                    </div>
                    <footer className={styles.previewFoot}>
                      <span className={styles.previewSignLine}>
                        {form.signature.trim() ? `— ${form.signature.trim()}` : '— unwritten'}
                      </span>
                    </footer>
                  </article>

                  {!instant && arrivalDate ? (
                    <div className={styles.arrivalBox}>
                      <span className={styles.arrivalLabel}>Waiting for</span>
                      <strong className={styles.arrivalDate}>{formatDateTime(arrivalDate)}</strong>
                    </div>
                  ) : null}
                </>
              ) : null}

              {stepError ? (
                <p className={styles.stepError} role="alert">
                  {stepError}
                </p>
              ) : null}
            </motion.section>
          </AnimatePresence>
        </div>
      </main>

      <footer className={styles.foot}>
        <div className={styles.footInner}>
          <div>
            {step > 0 ? (
              <Button variant="ghost" icon={ArrowLeft} onClick={goBack}>
                Back
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => navigate('/dashboard')}>
                Cancel
              </Button>
            )}
          </div>

          <div className={styles.footRight}>
            {step < STEPS.length - 1 ? (
              <Button variant="primary" size="lg" iconRight={ArrowRight} loading={busy} onClick={goNext}>
                {step === 3 ? 'Looks right' : 'Continue'}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                icon={Sparkles}
                pulse
                disabled={!isVerified}
                onClick={onSealClick}
              >
                Seal My Spark
              </Button>
            )}
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {sealing ? (
          <SealSequence
            key="seal"
            seal={doSeal}
            scheduledFor={!instant && arrivalDate ? arrivalDate.toISOString() : null}
            title={form.title}
            excerpt={excerpt}
            onClose={() => setSealing(false)}
            onDone={onSealDone}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
