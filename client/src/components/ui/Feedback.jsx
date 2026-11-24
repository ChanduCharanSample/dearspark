import { cx } from '../../utils/cx.js';
import { Sparkles } from 'lucide-react';
import styles from './Feedback.module.css';

/** Indeterminate spinner — used inside buttons and small waits. */
export function Spinner({ size = 20, className = '', label }) {
  return (
    <span className={cx(styles.spinnerWrap, className)} role="status" aria-label={label || 'Loading'}>
      <svg width={size} height={size} viewBox="0 0 50 50" aria-hidden="true" className={styles.spinner}>
        <circle cx="25" cy="25" r="20" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="4" />
        <circle
          cx="25"
          cy="25"
          r="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="80"
          strokeDashoffset="56"
        />
      </svg>
      {label ? <span className={styles.spinnerLabel}>{label}</span> : null}
    </span>
  );
}

/** Skeleton block — shimmering placeholders that match the final layout. */
export function Skeleton({ width = '100%', height = 16, radius = 8, className = '', style }) {
  return (
    <span
      className={cx(styles.skeleton, className)}
      style={{ width, height, borderRadius: radius, ...style }}
      aria-hidden="true"
    />
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className={styles.skeletonCard} aria-hidden="true">
      <Skeleton width="42%" height={12} />
      <Skeleton width="85%" height={20} />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} width={`${92 - i * 11}%`} height={12} />
      ))}
    </div>
  );
}

/**
 * Empty & error states — DearSpark never leaves a blank screen.
 * tone: 'empty' | 'error'
 */
export function EmptyState({
  icon: Icon = Sparkles,
  title,
  message,
  action = null,
  secondaryAction = null,
  tone = 'empty',
  className = '',
}) {
  return (
    <div className={cx(styles.empty, tone === 'error' && styles.emptyError, className)}>
      <span className={cx(styles.emptyIcon, tone === 'error' && styles.emptyIconError)}>
        <Icon size={26} aria-hidden="true" />
      </span>
      <h3 className={styles.emptyTitle}>{title}</h3>
      {message ? <p className={styles.emptyMessage}>{message}</p> : null}
      {action || secondaryAction ? (
        <div className={styles.emptyActions}>
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}

/** Full-screen branded loading veil (route transitions, boot). */
export function LoadingVeil({ label = 'Gathering sparks…' }) {
  return (
    <div className={styles.veil} role="status" aria-live="polite">
      <span className={styles.veilMark} aria-hidden="true">
        <Sparkles size={30} />
      </span>
      <p className={styles.veilLabel}>{label}</p>
    </div>
  );
}

export default Spinner;
