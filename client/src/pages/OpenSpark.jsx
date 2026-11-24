import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Clock, Compass, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { lettersApi } from '../api/index.js';
import { toApiError } from '../api/client.js';
import { useDocumentTitle, useReducedMotionPref } from '../hooks/index.js';
import { CATEGORY_MAP, REACTIONS } from '../utils/constants.js';
import { formatDateTime, formatRelative } from '../utils/dates.js';
import { Envelope } from '../components/letters/Envelope.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Spinner } from '../components/ui/Feedback.jsx';
import { StarField } from '../components/fx/StarField.jsx';
import styles from './OpenSpark.module.css';

const EASE = [0.22, 1, 0.36, 1];

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.15 } },
};
const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

/**
 * OpenSpark — the receiving end of DearSpark.
 *
 * The page itself performs the one authorised `POST /open` (one-time link
 * key from the delivery email, or your session), then lets the reader set
 * the pace: envelope → wax breaks → flap → paper → words, one at a time.
 */
export default function OpenSpark() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const k = params.get('k');
  const { user } = useAuth();
  const toast = useToast();
  const reduced = useReducedMotionPref();

  const [phase, setPhase] = useState('loading'); // loading | sealed | opening | open
  const [letter, setLetter] = useState(null);
  const [error, setError] = useState(null);

  const attempted = useRef(false);
  const openingTimer = useRef(null);
  const title = letter?.title || 'A Spark has arrived';
  useDocumentTitle(title);

  /* ── Fetch (once; guarded against StrictMode double-runs) ── */
  const load = useCallback(async () => {
    setPhase('loading');
    setError(null);
    try {
      const data = await lettersApi.open(id, k);
      if (!data.content) {
        // Delivered-but-empty should not happen; treat as "not yet".
        setError({
          code: 'NOT_DELIVERED',
          message: 'This Spark has not arrived yet.',
          scheduledFor: data.scheduledFor || null,
        });
        setPhase('error');
        return;
      }
      setLetter(data);
      setPhase('sealed');
    } catch (err) {
      setError(toApiError(err));
      setPhase('error');
    }
  }, [id, k]);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;
    load();
    return () => clearTimeout(openingTimer.current);
  }, [load]);

  const retry = () => {
    attempted.current = true;
    load();
  };

  /* ── The opening gesture ─────────────────────────────────── */
  const beginOpen = () => {
    if (reduced) {
      setPhase('open');
      return;
    }
    setPhase('opening');
    openingTimer.current = setTimeout(() => setPhase('open'), 1650);
  };
  useEffect(() => () => clearTimeout(openingTimer.current), []);

  /* ── Reactions (public Sparks only — the server rejects the rest) ── */
  const reactions = letter?.isPublic ? letter.reactions : null;
  const onReact = async (type) => {
    if (!user) {
      toast.info('Sign in to leave a reaction.');
      return;
    }
    try {
      const data = await lettersApi.react(letter.id, type);
      setLetter((l) => ({ ...l, reactions: data.reactions }));
    } catch (err) {
      toast.fromError(err);
    }
  };

  const lines = useMemo(() => (letter?.content ? letter.content.split('\n') : []), [letter]);
  const category = letter ? CATEGORY_MAP[letter.category] : null;
  const isOwner = letter?.viewer === 'owner';
  const showScene = phase === 'loading' || phase === 'sealed' || phase === 'opening';

  const errorCopy = () => {
    if (!error) return { title: 'Something went wrong.', body: '' };
    if (error.code === 'NOT_DELIVERED') {
      return {
        title: 'This Spark hasn’t arrived yet.',
        body: error.scheduledFor
          ? `Its moment is ${formatDateTime(error.scheduledFor)}. Until then, let time do its work.`
          : 'Time is still carrying it. Check back when its moment comes.',
      };
    }
    if (error.code === 'NOT_FOUND') {
      return {
        title: 'This Spark doesn’t exist here.',
        body: 'The link may be incomplete, or the Spark was removed. If it came from an email, try opening the whole link.',
      };
    }
    if (error.code === 'NETWORK_ERROR') {
      return { title: 'We couldn’t reach DearSpark.', body: 'Check your connection and try once more.' };
    }
    return { title: 'We couldn’t open that Spark.', body: error.message };
  };

  return (
    <div className={styles.open}>
      <StarField className={styles.stars} density={0.00018} minStars={90} maxStars={240} />
      <div
        className={styles.soften}
        aria-hidden="true"
        data-on={phase === 'open' ? 'true' : 'false'}
      />

      <header className={styles.bar}>
        <Link to={user ? '/dashboard' : '/'} className={styles.backLink}>
          <ArrowLeft size={16} aria-hidden="true" />
          {user ? 'Your desk' : 'DearSpark'}
        </Link>
        <span className={styles.brand}>
          Dear<em>Spark</em>
        </span>
      </header>

      <main className={styles.stage}>
        <AnimatePresence mode="wait">
          {/* ── Envelope scene ── */}
          {showScene ? (
            <motion.div
              key="scene"
              className={styles.scene}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -24, transition: { duration: 0.5, ease: EASE } }}
            >
              <div className={styles.envHolder}>
                <Envelope
                  size={430}
                  flap={phase === 'opening' ? 'open' : 'closed'}
                  seal={phase === 'opening' ? 'broken' : 'intact'}
                  paperOut={phase === 'opening'}
                  data-breathe={phase === 'sealed' && !reduced ? 'true' : 'false'}
                />
              </div>

              <div className={styles.sceneCopy} aria-live="polite">
                {phase === 'loading' ? (
                  <>
                    <Spinner size={22} label="Fetching your Spark" />
                    <p className={styles.waiting}>Finding your Spark…</p>
                  </>
                ) : null}

                {phase === 'sealed' ? (
                  <motion.div
                    className={styles.sealedBox}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, ease: EASE, delay: 0.15 }}
                  >
                    <p className={styles.arrived}>
                      {isOwner ? 'Your Spark has come home.' : 'A Spark has arrived for you.'}
                    </p>
                    <p className={styles.arrivedHint}>
                      {isOwner
                        ? 'The seal is unbroken. Take your time.'
                        : 'Someone thought of you. Break the seal when you’re ready.'}
                    </p>
                    <Button variant="primary" size="lg" pulse onClick={beginOpen}>
                      Open the envelope
                    </Button>
                  </motion.div>
                ) : null}

                {phase === 'opening' ? (
                  <p className={styles.waiting} role="status">
                    Breaking the seal…
                  </p>
                ) : null}
              </div>
            </motion.div>
          ) : null}

          {/* ── Error ── */}
          {phase === 'error' ? (
            <motion.div
              key="error"
              className={styles.errorBox}
              role="alert"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
            >
              <span className={styles.errorMark} aria-hidden="true">
                {error?.code === 'NOT_DELIVERED' ? <Clock size={30} /> : <XCircle size={30} />}
              </span>
              <h1 className={styles.errorTitle}>{errorCopy().title}</h1>
              <p className={styles.errorBody}>{errorCopy().body}</p>
              <div className={styles.errorActions}>
                {error?.code === 'NETWORK_ERROR' ? (
                  <Button variant="primary" icon={RotateCcw} onClick={retry}>
                    Try again
                  </Button>
                ) : null}
                {error?.code === 'NOT_DELIVERED' ? (
                  <Button variant="primary" onClick={() => navigate(user ? '/dashboard' : '/')}>
                    Back to safety
                  </Button>
                ) : (
                  <Button variant={error?.code === 'NETWORK_ERROR' ? 'ghost' : 'primary'} onClick={() => navigate('/')}>
                    Go to DearSpark
                  </Button>
                )}
                <Button variant="ghost" icon={Compass} onClick={() => navigate('/discover')}>
                  Discover Sparks
                </Button>
              </div>
            </motion.div>
          ) : null}

          {/* ── The letter ── */}
          {phase === 'open' && letter ? (
            <motion.article
              key="letter"
              className={styles.letter}
              initial={{ opacity: 0, y: 46, rotateX: reduced ? 0 : 8 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              transition={{ duration: 0.75, ease: EASE }}
            >
              <motion.header className={styles.letterHead} variants={container} initial="hidden" animate="show">
                <motion.span className={styles.letterEyebrow} variants={item}>
                  {category?.label || 'A Spark'}
                  {letter.deliveredAt ? ` · arrived ${formatRelative(letter.deliveredAt)}` : ''}
                </motion.span>
                <motion.h1 className={styles.letterTitle} variants={item}>
                  {letter.title || 'Untitled Spark'}
                </motion.h1>
              </motion.header>

              <motion.div className={styles.letterBody} variants={container} initial="hidden" animate="show">
                {lines.map((line, i) =>
                  line.trim() ? (
                    <motion.p key={i} variants={item}>
                      {line}
                    </motion.p>
                  ) : (
                    <motion.span key={i} className={styles.blank} variants={item} aria-hidden="true" />
                  ),
                )}
              </motion.div>

              <motion.footer className={styles.letterFoot} variants={container} initial="hidden" animate="show">
                <motion.p className={styles.signature} variants={item}>
                  {letter.signature
                    ? `— ${letter.signature}`
                    : letter.fromLabel
                      ? `— ${letter.fromLabel}`
                      : ''}
                </motion.p>
                <motion.div className={styles.letterMeta} variants={item}>
                  {letter.deliveredAt ? <span>Arrived {formatDateTime(letter.deliveredAt)}</span> : null}
                  {letter.isAnonymous ? <span>Anonymous</span> : null}
                </motion.div>
              </motion.footer>

              {/* Reactions — public Sparks only */}
              {reactions ? (
                <motion.div className={styles.reactions} variants={item} initial="hidden" animate="show">
                  <span className={styles.reactionLabel}>Did this land?</span>
                  <div className={styles.reactionRow}>
                    {REACTIONS.map((r) => {
                      const count = reactions.counts?.[r.key] || 0;
                      const mine = reactions.viewerReaction === r.key;
                      return (
                        <button
                          key={r.key}
                          type="button"
                          className={`${styles.reaction}${mine ? ` ${styles.reactionOn}` : ''}`}
                          onClick={() => onReact(r.key)}
                          aria-pressed={mine}
                          title={r.label}
                        >
                          <span aria-hidden="true">{r.emoji}</span>
                          <span>{r.label}</span>
                          {count > 0 ? <strong>{count}</strong> : null}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : null}

              <motion.div className={styles.actions} variants={item} initial="hidden" animate="show">
                {isOwner ? (
                  <Link className={styles.actionLink} to={`/sparks/${letter.id}`}>
                    Manage this Spark
                  </Link>
                ) : user ? (
                  <Link className={styles.actionLink} to="/dashboard/received">
                    Back to what you’ve received
                  </Link>
                ) : (
                  <>
                    <Link className={styles.actionLink} to="/discover">
                      Read more Sparks
                    </Link>
                    <Link className={styles.actionLinkQuiet} to="/login">
                      Sign in
                    </Link>
                  </>
                )}
                <span className={styles.openedNote}>
                  <Sparkles size={14} aria-hidden="true" /> Kept safe on this device from now on.
                </span>
              </motion.div>
            </motion.article>
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}
