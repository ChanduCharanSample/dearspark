import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { StarField } from '../../components/fx/StarField.jsx';
import { useReducedMotionPref } from '../../hooks/index.js';
import { cx } from '../../utils/cx.js';
import styles from './AuthShell.module.css';

/**
 * The emotional lines that drift across the visual panel.
 * One of them is always the brand's own promise.
 */
const LINES = [
  'Some words are too important for today.',
  'Write it today — choose when it should be heard.',
  'A letter sealed in time, opened when it matters.',
  'What you feel now deserves a future.',
];

function EnvelopeSeal() {
  return (
    <svg viewBox="0 0 220 152" className={styles.envelope} aria-hidden="true">
      <defs>
        <linearGradient id="ds-paper" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f7f1e3" />
          <stop offset="100%" stopColor="#e6dbc4" />
        </linearGradient>
        <linearGradient id="ds-flap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#efe6d3" />
          <stop offset="100%" stopColor="#ddd0b5" />
        </linearGradient>
        <linearGradient id="ds-wax" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e8c07a" />
          <stop offset="100%" stopColor="#c9994f" />
        </linearGradient>
      </defs>

      {/* body */}
      <rect x="10" y="18" width="200" height="122" rx="13" fill="url(#ds-paper)" />
      {/* soft side creases */}
      <path d="M13 136 L88 80 M207 136 L132 80" stroke="#d3c5a6" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* closed flap */}
      <path d="M10 31 Q10 18 23 18 L197 18 Q210 18 210 31 L113 96 Q110 98 107 96 Z" fill="url(#ds-flap)" stroke="#d3c5a6" strokeWidth="1.5" />
      {/* wax seal */}
      <circle cx="110" cy="95" r="24" fill="none" stroke="rgba(232,192,122,0.4)" strokeWidth="1.5" className={styles.sealPulse} />
      <circle cx="110" cy="95" r="17" fill="url(#ds-wax)" />
      <circle cx="110" cy="95" r="17" fill="none" stroke="rgba(90,60,16,0.28)" strokeWidth="1.2" />
      {/* spark glyph pressed into the wax */}
      <path d="M110 86 L112.4 92.6 L119 95 L112.4 97.4 L110 104 L107.6 97.4 L101 95 L107.6 92.6 Z" fill="#3d2d10" opacity="0.85" />
    </svg>
  );
}

/**
 * AuthShell — the quiet night-time ritual shared by every auth screen.
 *
 * Left: an atmospheric panel (stars, a floating sealed envelope, a rotating
 * emotional line). Right: a clean, centred card holding the actual flow.
 * Below 920px the visual side collapses into a compact header band.
 */
export function AuthShell({ title, subtitle, children, footer }) {
  const reduced = useReducedMotionPref();
  const [lineIndex, setLineIndex] = useState(0);

  useEffect(() => {
    if (reduced) return undefined;
    const id = setInterval(() => setLineIndex((i) => (i + 1) % LINES.length), 6400);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <div className={styles.shell}>
      <aside className={styles.visual} aria-hidden="true">
        <StarField className={styles.stars} minStars={50} maxStars={160} opacity={0.9} />

        <Link to="/" className={cx('brand', styles.brandLink)} tabIndex={-1}>
          <span className="brand__mark">
            <Sparkles size={17} />
          </span>
          <span className="brand__word">
            Dear<em>Spark</em>
          </span>
        </Link>

        <div className={styles.envelopeWrap}>
          <EnvelopeSeal />
          <span className={styles.sparkleA} />
          <span className={styles.sparkleB} />
        </div>

        <div className={styles.quote}>
          <AnimatePresence mode="wait">
            <motion.p
              key={lineIndex}
              className={styles.quoteLine}
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            >
              {LINES[lineIndex]}
            </motion.p>
          </AnimatePresence>
          <p className={styles.quoteSub}>
            A spark begins with a thought. A letter preserves it. Time gives it meaning.
          </p>
        </div>
      </aside>

      {/* PublicLayout already provides the <main> landmark — a second one
          here would nest landmarks and confuse assistive tech. */}
      <div className={styles.side}>
        <div className={styles.card}>
          {title ? <h1 className={styles.title}>{title}</h1> : null}
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          <div className={styles.body}>{children}</div>
          {footer ? <div className={styles.footer}>{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}

export default AuthShell;
