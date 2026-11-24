import { memo } from 'react';
import { Sparkles } from 'lucide-react';
import { cx } from '../../utils/cx.js';
import styles from './Envelope.module.css';

/**
 * Envelope — the physical object at the heart of DearSpark.
 *
 * A presentational component driven entirely by data-attributes, so each
 * sequence (sealing, opening) can animate its own timeline while the wax
 * stays visually identical everywhere:
 *
 *   flap:   'open' | 'closed'   — the top flap (CSS 3D flip)
 *   seal:   'none' | 'intact' | 'broken' — the wax seal (drop / shatter)
 *   paperOut: boolean           — the letter slides up out of the pocket
 *
 * All state changes are plain CSS transitions, which makes them cheap and
 * automatically respect `prefers-reduced-motion` via the global rules.
 */
export const Envelope = memo(function Envelope({
  flap = 'open',
  seal = 'none',
  paperOut = false,
  paper = null,
  size = 420,
  className = '',
  labelledBy,
  ...rest
}) {
  const sealIcon = Math.max(14, Math.round(size * 0.055));

  return (
    <div
      className={cx(styles.envelope, className)}
      style={{ '--ew': `${size}px` }}
      data-flap={flap}
      data-seal={seal}
      data-paper={paperOut ? 'out' : 'in'}
      role={labelledBy ? 'img' : undefined}
      aria-label={labelledBy || undefined}
      aria-hidden={labelledBy ? undefined : 'true'}
      {...rest}
    >
      <div className={styles.back} />
      <div className={styles.paper}>
        {paper ?? (
          <div className={styles.blankPaper}>
            <span className={styles.blankTitle} />
            <span className={styles.blankLine} />
            <span className={styles.blankLine} />
            <span className={styles.blankLineShort} />
          </div>
        )}
      </div>
      <div className={styles.sideLeft} />
      <div className={styles.sideRight} />
      <div className={styles.pocket} />
      <div className={styles.flap} />

      <div className={styles.sealBadge}>
        <span className={cx(styles.sealHalf, styles.sealHalfL)} />
        <span className={cx(styles.sealHalf, styles.sealHalfR)} />
        <span className={styles.sealMark}>
          <Sparkles size={sealIcon} strokeWidth={2.1} />
        </span>
      </div>
    </div>
  );
});

export default Envelope;
