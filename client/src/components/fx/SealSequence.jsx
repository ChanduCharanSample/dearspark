import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, PenLine, Sparkles, XCircle } from 'lucide-react';
import { toApiError } from '../../api/client.js';
import { useReducedMotionPref } from '../../hooks/index.js';
import { formatDateTime } from '../../utils/dates.js';
import { Countdown } from '../letters/Countdown.jsx';
import { Envelope } from '../letters/Envelope.jsx';
import { Button } from '../ui/Button.jsx';
import { StarField } from '../fx/StarField.jsx';
import styles from './SealSequence.module.css';

const EASE = [0.22, 1, 0.36, 1];

const STAGE_MS = {
  rise: 1900,
  fold: 1550,
  flight: 1750,
};

const CAPTIONS = {
  rise: 'Gathering your words…',
  fold: 'Folding them one last time…',
  seal: 'Sealing your Spark…',
  flight: 'Letting time carry it…',
  wait: 'Sealing your Spark…',
};

/**
 * The cinematic sealing sequence.
 *
 * Owns a five-stage timeline — rise → fold → seal → flight → rest — while
 * the actual `seal()` API call runs in parallel. The animation only reaches
 * the flight stage once the server has confirmed (or it surfaces an error
 * stage with a retry), so the user never watches a lie.
 *
 * Props:
 *   seal()        → Promise, performs POST /letters/:id/seal, resolves to the sealed letter
 *   scheduledFor  → ISO string | null (null = instant delivery)
 *   title         → the Spark's title, shown on the paper as it rises
 *   excerpt       → first lines of the letter, visible until it folds away
 *   onClose()     → back to the preview step (errors / manual close)
 *   onDone(action)→ 'dashboard' | 'again' once the words are safe
 */
export function SealSequence({ seal, scheduledFor = null, title = '', excerpt = '', onClose, onDone }) {
  const reduced = useReducedMotionPref();
  const [stage, setStage] = useState(() => (reduced ? 'wait' : 'rise'));
  const [sealState, setSealState] = useState({ status: 'pending', letter: null, error: null });
  const [skipped, setSkipped] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const sealRef = useRef(seal);
  sealRef.current = seal;
  const overlayRef = useRef(null);

  // StrictMode mounts effects twice. Firing the seal from an effect without a
  // guard would send TWO POST /seal requests: the server's atomic claim makes
  // only one win, but the loser's ALREADY_SEALED would surface as a visual
  // failure. `firedForAttempt` ensures one request per attempt; `mountedRef`
  // keeps a real unmount from setting state afterwards.
  const firedForAttempt = useRef(-1);
  const mountedRef = useRef(true);

  /* ── Kick off the server-side seal, once per attempt ─────── */
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (firedForAttempt.current === attempt) return; // already fired (StrictMode remount)
    firedForAttempt.current = attempt;
    setSealState({ status: 'pending', letter: null, error: null });

    Promise.resolve()
      .then(() => sealRef.current())
      .then(
        (letter) => mountedRef.current && setSealState({ status: 'done', letter, error: null }),
        (error) => mountedRef.current && setSealState({ status: 'failed', letter: null, error: toApiError(error) }),
      );
  }, [attempt]);

  /* ── Focus the overlay for screen readers ────────────────── */
  useEffect(() => {
    overlayRef.current?.focus();
  }, []);

  /* ── The stage clock ─────────────────────────────────────── */
  useEffect(() => {
    if (reduced) {
      if (stage === 'wait' && sealState.status !== 'pending') {
        setStage(sealState.status === 'done' ? 'rest' : 'error');
      }
      return undefined;
    }

    let timer;
    if (stage === 'rise') {
      timer = setTimeout(() => setStage('fold'), STAGE_MS.rise);
    } else if (stage === 'fold') {
      timer = setTimeout(() => setStage('seal'), STAGE_MS.fold);
    } else if (stage === 'seal' && sealState.status === 'done' && !skipped) {
      // A beat on the finished wax before it flies.
      timer = setTimeout(() => setStage('flight'), 1150);
    } else if (stage === 'flight') {
      timer = setTimeout(() => setStage('rest'), STAGE_MS.flight);
    }

    return () => clearTimeout(timer);
  }, [stage, sealState.status, skipped, reduced]);

  /* ── Resolve waits & failures ───────────────────────────── */
  useEffect(() => {
    if (sealState.status === 'failed' && (stage === 'rise' || stage === 'fold' || stage === 'seal')) {
      setStage('error');
    }
  }, [sealState.status, stage]);

  useEffect(() => {
    if (!skipped) return;
    if (sealState.status === 'done') setStage('rest');
    if (sealState.status === 'failed') setStage('error');
  }, [skipped, sealState.status]);

  const skip = useCallback(() => {
    setSkipped(true);
    if (sealState.status === 'done') setStage('rest');
    else if (sealState.status === 'failed') setStage('error');
  }, [sealState.status]);

  const retry = useCallback(() => {
    setSkipped(false);
    setAttempt((n) => n + 1);
    setStage(reduced ? 'wait' : 'rise');
  }, [reduced]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && (stage === 'rise' || stage === 'fold' || stage === 'seal' || stage === 'wait')) {
        skip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, skip]);

  /* ── Spark burst geometry (computed once) ────────────────── */
  const sparks = useMemo(
    () =>
      Array.from({ length: 20 }, (_, i) => {
        const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.5;
        const dist = 90 + Math.random() * 150;
        return {
          i,
          tx: Math.cos(angle) * dist,
          ty: Math.sin(angle) * dist * 0.85,
          delay: Math.random() * 0.45,
          size: 3 + Math.random() * 3.5,
        };
      }),
    [],
  );

  const caption = stage === 'seal' && sealState.status === 'done' && !skipped ? 'Sealed.' : CAPTIONS[stage];
  const showScene = stage === 'rise' || stage === 'fold' || stage === 'seal' || stage === 'flight';
  const showSkip = stage === 'rise' || stage === 'fold' || stage === 'seal' || stage === 'flight' || stage === 'wait';

  const instant = !scheduledFor;

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="Sealing your Spark"
      tabIndex={-1}
      ref={overlayRef}
    >
      <StarField className={styles.stars} density={0.00022} minStars={90} maxStars={260} />
      <div className={styles.vignette} aria-hidden="true" />

      <div className={styles.content}>
        {/* ── Scene: paper meets envelope ── */}
        <div className={styles.scene} aria-hidden={!showScene}>
          <AnimatePresence>
            {showScene ? (
              <motion.div
                key="scene"
                className={styles.sceneInner}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.5 } }}
              >
                {/* Envelope */}
                <div className={styles.envPos}>
                  <motion.div
                    className={styles.envMotion}
                    data-flying={stage === 'flight' ? 'true' : 'false'}
                    initial={{ opacity: 0, scale: 0.86, y: 30 }}
                    animate={
                      stage === 'rise'
                        ? { opacity: 1, scale: 0.92, y: 36 }
                        : stage === 'flight'
                          ? { opacity: 1, scale: 0.14, x: 180, y: -230, rotate: -13 }
                          : { opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }
                    }
                    transition={
                      stage === 'flight'
                        ? { duration: 1.65, ease: [0.55, 0, 0.7, 0.25] }
                        : { duration: 0.85, ease: EASE }
                    }
                  >
                    <Envelope
                      size={430}
                      flap={stage === 'rise' || stage === 'fold' ? 'open' : 'closed'}
                      seal={stage === 'seal' || stage === 'flight' ? 'intact' : 'none'}
                      data-breathe={stage === 'seal' ? 'true' : 'false'}
                    />
                    {stage === 'flight' ? (
                      <div className={styles.sparks}>
                        {sparks.map((s) => (
                          <span
                            key={s.i}
                            style={{
                              width: s.size,
                              height: s.size,
                              '--tx': `${s.tx}px`,
                              '--ty': `${s.ty}px`,
                              animationDelay: `${s.delay}s`,
                            }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </motion.div>
                </div>

                {/* The letter itself */}
                <AnimatePresence>
                  {stage === 'rise' || stage === 'fold' ? (
                    <motion.div
                      key="paper"
                      className={styles.paperPos}
                      initial={{ opacity: 0, y: 110, rotate: -8, scale: 1 }}
                      animate={
                        stage === 'rise'
                          ? { opacity: 1, y: 0, rotate: -3, scale: 1 }
                          : {
                              opacity: [1, 0.95, 0],
                              y: [0, 150, 265],
                              rotate: [-3, -1, 0],
                              scale: [1, 0.68, 0.44],
                            }
                      }
                      exit={{ opacity: 0, transition: { duration: 0.3 } }}
                      transition={
                        stage === 'rise'
                          ? { duration: 1.15, ease: EASE }
                          : { duration: 1.35, ease: [0.5, 0, 0.75, 0.3], times: [0, 0.45, 1] }
                      }
                    >
                      <div className={styles.paper}>
                        <span className={styles.paperEyebrow}>A Spark, in your words</span>
                        <p className={styles.paperTitle}>{title || 'Untitled Spark'}</p>
                        <p className={styles.paperExcerpt}>{excerpt}</p>
                        <span className={styles.paperFold} aria-hidden="true" />
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* ── Caption ── */}
        <div className={styles.caption} aria-live="polite">
          <AnimatePresence mode="wait">
            {caption && showSkip ? (
              <motion.p
                key={caption}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.4 }}
              >
                {caption}
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>

        {/* ── The promise, kept ── */}
        <AnimatePresence>
          {stage === 'rest' ? (
            <motion.div
              key="final"
              className={styles.final}
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: EASE, delay: 0.1 }}
            >
              <span className={styles.finalMark} aria-hidden="true">
                <Sparkles size={34} />
              </span>
              <h2 className={styles.finalTitle}>Your words are safe now.</h2>
              <p className={styles.finalSub}>
                {instant ? (
                  'They are on their way — right now.'
                ) : (
                  <>
                    They arrive on <strong>{formatDateTime(scheduledFor)}</strong>.
                  </>
                )}
              </p>
              {!instant ? (
                <Countdown
                  target={scheduledFor}
                  label="Waiting quietly for"
                  completeText="The moment has arrived."
                />
              ) : null}
              <p className={styles.finalNote}>Until then, let time do its work.</p>
              <div className={styles.finalActions}>
                <Button variant="primary" size="lg" onClick={() => onDone('dashboard')}>
                  Back to your desk
                </Button>
                <Button variant="ghost" size="lg" icon={PenLine} onClick={() => onDone('again')}>
                  Write another
                </Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* ── Something went wrong ── */}
        {stage === 'error' ? (
          <motion.div
            key="error"
            className={styles.errorPanel}
            role="alert"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <span className={styles.errorMark} aria-hidden="true">
              <XCircle size={32} />
            </span>
            <h2 className={styles.errorTitle}>We couldn’t seal that Spark.</h2>
            <p className={styles.errorMessage}>{sealState.error?.message || 'Something went wrong. Please try again.'}</p>
            <div className={styles.finalActions}>
              <Button variant="primary" onClick={retry}>
                Try again
              </Button>
              <Button variant="ghost" icon={ArrowLeft} onClick={onClose}>
                Go back
              </Button>
            </div>
          </motion.div>
        ) : null}

        {/* ── Skip ── */}
        {showSkip ? (
          <button type="button" className={styles.skip} onClick={skip}>
            {skipped && sealState.status === 'pending' ? 'Finishing seal…' : 'Skip'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default SealSequence;
